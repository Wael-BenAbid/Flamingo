package com.example.flamingoandroid.presentation.fragments

import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.method.DigitsKeyListener
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.view.ContextThemeWrapper
import androidx.core.view.ViewCompat
import androidx.core.view.isVisible
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.BuildConfig
import com.example.flamingoandroid.R
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.data.models.Position
import com.example.flamingoandroid.databinding.FragmentSettingsBinding
import com.example.flamingoandroid.databinding.ItemPositionSettingsBinding
import com.example.flamingoandroid.presentation.access.StaffAccess
import com.example.flamingoandroid.presentation.activities.FloorPlanActivity
import com.example.flamingoandroid.presentation.activities.HomeActivity
import com.example.flamingoandroid.presentation.theme.Accent
import com.example.flamingoandroid.presentation.theme.Appearance
import com.example.flamingoandroid.presentation.theme.ThemeMode
import com.example.flamingoandroid.util.Money
import com.google.android.material.color.MaterialColors
import com.google.android.material.snackbar.Snackbar
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout

class SettingsFragment : Fragment() {

    private var _binding: FragmentSettingsBinding? = null
    private val binding get() = _binding!!
    private val firebaseService = FirebaseService()

    /** Each area on screen, with its fields. */
    private var rows = listOf<Pair<Position, ItemPositionSettingsBinding>>()

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentSettingsBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        binding.tvSettingsUser.text = firebaseService.getCurrentUser()?.email ?: "Compte du personnel"
        binding.tvSettingsVersion.text = "Version ${BuildConfig.VERSION_NAME}"
        binding.btnSettingsLogout.setOnClickListener { (activity as? HomeActivity)?.logout() }
        binding.btnFloorPlan.setOnClickListener {
            startActivity(Intent(requireContext(), FloorPlanActivity::class.java))
        }
        binding.btnSavePositions.setOnClickListener { savePositions() }
        binding.btnRetryPositions.setOnClickListener { loadPositions() }
        showAppearance()
        loadPositions()
    }

    private fun showAppearance() {
        val buttons = mapOf(
            ThemeMode.Light to R.id.btnModeLight,
            ThemeMode.Dark to R.id.btnModeDark,
            ThemeMode.Auto to R.id.btnModeAuto,
        )
        binding.groupMode.check(buttons.getValue(Appearance.mode(requireContext())))
        binding.groupMode.addOnButtonCheckedListener { _, id, checked ->
            if (checked) Appearance.setMode(requireContext(), buttons.entries.first { it.value == id }.key)
        }
        val chosen = Appearance.accent(requireContext())
        Accent.entries.forEach { binding.accentContainer.addView(accentButton(it, it == chosen)) }
    }

    private fun accentButton(accent: Accent, chosen: Boolean): View {
        val context = requireContext()
        val density = resources.displayMetrics.density
        fun dp(value: Int) = (value * density).toInt()
        // The colours of that accent, whatever the current one is.
        val themed = ContextThemeWrapper(context, accent.overlay)
        val disc = ImageView(context).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(
                    MaterialColors.getColor(themed, R.attr.accentFill, 0),
                    MaterialColors.getColor(themed, R.attr.accentEnd, 0),
                ),
            ).apply { shape = GradientDrawable.OVAL }
            if (chosen) {
                setImageResource(R.drawable.ic_check)
                setColorFilter(android.graphics.Color.WHITE)
                scaleType = ImageView.ScaleType.CENTER
            }
        }
        val label = TextView(context).apply {
            text = accent.label
            textSize = 13f
            gravity = Gravity.CENTER
            maxLines = 1
            setTextColor(MaterialColors.getColor(binding.root, if (chosen) R.attr.accentInk else com.google.android.material.R.attr.colorOnSurface))
        }
        return LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(0, dp(6), 0, dp(6))
            addView(disc, LinearLayout.LayoutParams(dp(44), dp(44)))
            addView(label, LinearLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) })
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            contentDescription = "Couleur ${accent.label}"
            isSelected = chosen
            if (chosen) ViewCompat.setStateDescription(this, "Choisie")
            setOnClickListener { if (!chosen) Appearance.setAccent(requireActivity(), accent) }
        }
    }

    private fun loadPositions() {
        binding.btnRetryPositions.isVisible = false
        binding.tvPositionsNote.text = "Chargement…"
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val role = StaffAccess.normalize(firebaseService.getCurrentUserRole(firebaseService.getCurrentUser()))
                val positions = withTimeout(TIMEOUT) { firebaseService.loadPositions() }
                val admin = role == StaffAccess.ROLE_ADMIN
                binding.cardFloorPlan.isVisible = admin
                binding.btnSavePositions.isVisible = admin && positions.isNotEmpty()
                binding.tvPositionsNote.text = when {
                    positions.isEmpty() -> "Aucune zone. Ajoutez-les depuis le site, dans Paramètres."
                    admin -> "Nombre de places et prix d'entrée, en dinars."
                    else -> "Seul un administrateur peut changer les tarifs."
                }
                showPositions(positions.sortedBy { it.type }, admin)
            } catch (e: TimeoutCancellationException) {
                showLoadFailure()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                showLoadFailure()
            }
        }
    }

    private fun showLoadFailure() {
        binding.settingsPositionsContainer.removeAllViews()
        rows = emptyList()
        binding.btnSavePositions.isVisible = false
        binding.btnRetryPositions.isVisible = true
        binding.tvPositionsNote.text = "Impossible de lire les zones. Vérifiez la connexion."
    }

    private fun showPositions(positions: List<Position>, editable: Boolean) {
        binding.settingsPositionsContainer.removeAllViews()
        rows = positions.map { position ->
            val row = ItemPositionSettingsBinding.inflate(layoutInflater, binding.settingsPositionsContainer, true)
            row.tvPositionType.text = position.type
            row.etPositionCount.setText(position.count.toString())
            row.etPositionPrice.setText(Money.toTyped(position.price))
            row.etPositionChildPrice.setText(Money.toTyped(position.childPrice))
            listOf(row.etPositionPrice, row.etPositionChildPrice).forEach {
                // Some keyboards offer only the comma, others only the point.
                it.keyListener = DigitsKeyListener.getInstance("0123456789.,")
            }
            // The rows share their ids: without this, Android restores the last one everywhere.
            listOf(row.etPositionCount, row.etPositionPrice, row.etPositionChildPrice).forEach {
                it.isSaveEnabled = false
                it.isEnabled = editable
            }
            position to row
        }
    }

    private fun savePositions() {
        var valid = true
        val edited = rows.map { (position, row) ->
            fun <T> read(field: TextView, value: T?): T? {
                field.error = if (value == null) "À corriger" else null
                if (value == null) valid = false
                return value
            }
            val count = read(row.etPositionCount, row.etPositionCount.text.toString().toIntOrNull())
            val price = read(row.etPositionPrice, Money.parseTyped(row.etPositionPrice.text.toString()))
            val child = read(row.etPositionChildPrice, Money.parseTyped(row.etPositionChildPrice.text.toString()))
            position.copy(count = count ?: 0, price = price ?: 0.0, childPrice = child ?: 0.0)
        }
        if (!valid) return say("Corrigez les cases en rouge.")
        val changed = edited.filterIndexed { i, position -> position != rows[i].first }
        if (changed.isEmpty()) return say("Rien à enregistrer.")

        binding.btnSavePositions.isEnabled = false
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                withTimeout(TIMEOUT) { firebaseService.savePositionPrices(changed) }
                rows = rows.mapIndexed { i, (_, row) -> edited[i] to row }
                say("Tarifs enregistrés.")
            } catch (e: TimeoutCancellationException) {
                // Firestore keeps the change and sends it later.
                say("Pas de connexion : l'envoi se fera au retour du réseau.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                say("Tarifs non enregistrés. Vérifiez vos droits et réessayez.")
            } finally {
                _binding?.btnSavePositions?.isEnabled = true
            }
        }
    }

    private fun say(message: String) {
        _binding?.let { Snackbar.make(it.root, message, Snackbar.LENGTH_LONG).show() }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        rows = emptyList()
        _binding = null
    }

    private companion object {
        const val TIMEOUT = 10_000L
    }
}
