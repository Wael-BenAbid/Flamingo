package com.example.flamingoandroid.presentation.fragments

import android.app.DatePickerDialog
import android.content.Context
import android.content.res.ColorStateList
import android.os.Bundle
import android.text.InputType
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.children
import androidx.core.widget.doOnTextChanged
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.R
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.data.models.Worker
import com.example.flamingoandroid.databinding.FragmentWorkersBinding
import com.example.flamingoandroid.presentation.access.StaffAccess
import com.example.flamingoandroid.presentation.util.formatMoney
import com.example.flamingoandroid.presentation.util.initials
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.chip.Chip
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.snackbar.Snackbar
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import com.google.firebase.firestore.FirebaseFirestoreException
import com.example.flamingoandroid.util.Attendance
import com.example.flamingoandroid.util.MonthFinance
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class WorkersFragment : Fragment() {

    // Catégories canoniques — synchronisées avec WORKER_CATEGORIES de shared/constants.ts
    private val workerCategories = listOf(
        "Responsable",
        "Serveur",
        "Cuisinier",
        "Barman"
    )

    private var _binding: FragmentWorkersBinding? = null
    private val binding get() = _binding!!
    private val viewModel = com.example.flamingoandroid.presentation.viewmodels.WorkersViewModel()
    private val firebaseService = FirebaseService()
    private var searchQuery: String = ""
    private var currentWorkers: List<Worker> = emptyList()
    private var currentRole: String = StaffAccess.ROLE_NONE
    private var roleResolved: Boolean = false

    // Month whose salaries are shown; amounts entered here count for it.
    private val salaryMonth: Calendar = Calendar.getInstance().apply { set(Calendar.DAY_OF_MONTH, 1) }
    private val monthKey: String get() = SimpleDateFormat("yyyy-MM", Locale.US).format(salaryMonth.time)
    private val monthLabel: String get() = SimpleDateFormat("MMMM yyyy", Locale.FRENCH).format(salaryMonth.time)
    private var monthFinance: MonthFinance? = null // null while loading, or when the role may not read it
    private var monthDays: Map<String, Map<String, String>> = emptyMap()
    private var financeJob: Job? = null

    /** Attendance of the day; `code` is the value stored in Firestore. */
    private enum class Presence(val code: String, val label: String, val plural: String, val color: Int, val fill: Int, val button: Int) {
        PRESENT("present", "Présent", "Présents", R.color.success, R.color.success_fill, R.id.btnPresent),
        HALF("half", "Demi-journée", "Demi-journées", R.color.warning, R.color.warning_fill, R.id.btnHalf),
        ABSENT("absent", "Absent", "Absents", R.color.error, R.color.error_fill, R.id.btnAbsent),
        OFF("off", "Repos", "Repos", R.color.text_secondary, R.color.neutral_fill, R.id.btnOff),
    }

    private enum class PresenceFilter(val label: String, val presence: Presence?) {
        ALL("Tous", null),
        UNMARKED("Non marqués", null),
        PRESENT(Presence.PRESENT.plural, Presence.PRESENT),
        HALF(Presence.HALF.plural, Presence.HALF),
        ABSENT(Presence.ABSENT.plural, Presence.ABSENT),
        OFF(Presence.OFF.plural, Presence.OFF),
    }

    private var presenceFilter = PresenceFilter.ALL

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentWorkersBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnAddWorker.visibility = View.GONE
        binding.btnAddWorker.setOnClickListener {
            showAddWorkerDialog()
        }

        binding.etWorkersSearch.doOnTextChanged { text, _, _, _ ->
            searchQuery = text?.toString().orEmpty()
            renderWorkers()
        }

        binding.btnPreviousMonth.setOnClickListener { changeMonth(-1) }
        binding.btnNextMonth.setOnClickListener { changeMonth(1) }
        showMonth()
        buildPresenceFilters()

        resolveCurrentRole()
        observeState()
    }

    private fun resolveCurrentRole() {
        roleResolved = false
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val resolvedRole = firebaseService.getCurrentUserRole(firebaseService.getCurrentUser())
                currentRole = StaffAccess.normalize(resolvedRole)
            } catch (_: Exception) {
                currentRole = StaffAccess.ROLE_NONE
            } finally {
                roleResolved = true
                binding.btnAddWorker.visibility = if (canManageWorkers()) View.VISIBLE else View.GONE
                renderWorkers()
                loadMonth()
            }
        }
    }

    private fun changeMonth(offset: Int) {
        salaryMonth.add(Calendar.MONTH, offset)
        monthFinance = null
        monthDays = emptyMap()
        showMonth()
        renderWorkers()
        loadMonth()
    }

    private fun showMonth() {
        binding.tvSalaryMonth.text = monthLabel.replaceFirstChar { it.uppercase(Locale.FRENCH) }
    }

    private fun loadMonth() {
        financeJob?.cancel()
        if (!roleResolved) return
        val month = monthKey
        val workerIds = filterVisibleWorkersByRole(currentWorkers).map { it.id }.filter { it.isNotBlank() }
        if (workerIds.isEmpty()) return
        financeJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                if (seesMonthAmounts()) {
                    val finance = firebaseService.getMonthFinance(workerIds, month)
                    monthFinance = finance
                    monthDays = finance.days
                } else {
                    monthDays = workerIds.associateWith { firebaseService.getMonthDays(it, month) }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                monthFinance = null
                monthDays = emptyMap()
                Snackbar.make(binding.root, "Salaires du mois non chargés", Snackbar.LENGTH_LONG).show()
            }
            renderWorkers()
        }
    }

    /** Only the admin may read the dated amounts; other roles keep the running totals. */
    private fun seesMonthAmounts(): Boolean = currentRole == StaffAccess.ROLE_ADMIN

    private fun daysWorked(worker: Worker): Double? = monthDays[worker.id]?.let { Attendance.daysWorked(it) }

    private fun formatDays(days: Double?): String = when {
        days == null -> "—"
        days % 1.0 == 0.0 -> days.toInt().toString()
        else -> days.toString().replace('.', ',')
    }

    private fun canManageWorkers(): Boolean {
        return currentRole == StaffAccess.ROLE_ADMIN || currentRole == StaffAccess.ROLE_RESPONSABLE
    }

    private fun observeState() {
        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.isLoading.collectLatest { loading ->
                binding.pbWorkersLoading.visibility = if (loading) View.VISIBLE else View.GONE
            }
        }

        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.errorMessage.collectLatest { error ->
                error?.let { binding.tvWorkersStats.text = it }
            }
        }

        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.workers.collectLatest { workers ->
                currentWorkers = workers
                renderWorkers()
                loadMonth()
            }
        }
    }

    private fun buildPresenceFilters() {
        PresenceFilter.entries.forEach { filter ->
            binding.groupPresenceFilters.addView(Chip(requireContext()).apply {
                id = View.generateViewId()
                tag = filter
                isCheckable = true
                isChecked = filter == presenceFilter
                setOnClickListener {
                    presenceFilter = filter
                    renderWorkers()
                }
            })
        }
    }

    private fun showPresenceCounts(workers: List<Worker>) {
        binding.scrollPresenceFilters.visibility = if (canManageWorkers()) View.VISIBLE else View.GONE
        val counts = workers.groupingBy { presenceToday(it) }.eachCount()
        binding.groupPresenceFilters.children.filterIsInstance<Chip>().forEach { chip ->
            val filter = chip.tag as PresenceFilter
            val count = if (filter == PresenceFilter.ALL) workers.size else counts[filter.presence] ?: 0
            chip.text = "${filter.label} · $count"
        }
    }

    private fun renderWorkers() {
        if (!roleResolved) {
            binding.tvWorkersStats.text = "Chargement du profil..."
            binding.tvWorkersEmpty.visibility = View.VISIBLE
            binding.tvWorkersEmpty.text = "Chargement de vos données..."
            binding.workersContainer.removeAllViews()
            binding.btnAddWorker.visibility = View.GONE
            return
        }

        val visibleWorkers = filterVisibleWorkersByRole(currentWorkers)

        showPresenceCounts(visibleWorkers)

        val filtered = visibleWorkers.filter {
            (presenceFilter == PresenceFilter.ALL || presenceToday(it) == presenceFilter.presence) &&
                (it.fullName.contains(searchQuery, ignoreCase = true) ||
                    it.category.contains(searchQuery, ignoreCase = true))
        }

        val paidLabel = if (seesMonthAmounts()) {
            val salaries = filtered.mapNotNull { monthFinance?.salaryOf(it.id, it.dailyWage) }
            if (salaries.size == filtered.size) "${formatMoney(salaries.sumOf { it.paid })} payé ce mois" else "— payé ce mois"
        } else {
            "${formatMoney(filtered.sumOf { it.totalPaid })} déjà payé (cumul)"
        }
        val countLabel = "${filtered.size} ${if (filtered.size > 1) "travailleurs" else "travailleur"}"
        binding.tvWorkersStats.text = "$countLabel\n$paidLabel"
        binding.btnAddWorker.visibility = if (canManageWorkers()) View.VISIBLE else View.GONE

        val emptyMessage = if (!canManageWorkers() && filtered.isEmpty()) {
            "Aucun dossier travailleur n'est lié à ce compte."
        } else if (visibleWorkers.isNotEmpty()) {
            "Aucun travailleur ne correspond à ce filtre."
        } else {
            "Aucun travailleur"
        }
        binding.tvWorkersEmpty.text = emptyMessage
        binding.tvWorkersEmpty.visibility = if (filtered.isEmpty()) View.VISIBLE else View.GONE
        binding.workersContainer.removeAllViews()

        filtered.forEach { worker ->
            val card = layoutInflater.inflate(R.layout.item_worker_admin, binding.workersContainer, false)
            bindWorkerCard(card, worker)
            binding.workersContainer.addView(card)
        }
    }

    private fun filterVisibleWorkersByRole(workers: List<Worker>): List<Worker> {
        if (canManageWorkers()) {
            return workers
        }

        val currentUser = firebaseService.getCurrentUser() ?: return emptyList()
        val currentUid = currentUser.uid
        val currentEmail = currentUser.email?.trim()?.lowercase(Locale.getDefault())
        val currentDisplayName = currentUser.displayName?.trim()?.lowercase(Locale.getDefault())

        val byUid = workers.filter { worker ->
            worker.uid == currentUid || worker.id == currentUid
        }
        if (byUid.isNotEmpty()) {
            return byUid
        }

        val byEmail = workers.filter { worker ->
            currentEmail != null && worker.email.trim().lowercase(Locale.getDefault()) == currentEmail
        }
        if (byEmail.isNotEmpty()) {
            return byEmail
        }

        val byName = workers.filter { worker ->
            currentDisplayName != null && worker.fullName.trim().lowercase(Locale.getDefault()) == currentDisplayName
        }
        if (byName.isNotEmpty()) {
            return byName
        }

        val fallbackUser = currentUser
        return if (fallbackUser != null) {
            listOf(
                Worker(
                    id = fallbackUser.uid,
                    uid = fallbackUser.uid,
                    fullName = fallbackUser.displayName?.takeIf { it.isNotBlank() }
                        ?: fallbackUser.email?.substringBefore("@")
                        ?: "Travailleur",
                    category = StaffAccess.roleLabel(currentRole),
                    role = currentRole,
                    email = fallbackUser.email.orEmpty(),
                    isActive = true,
                )
            )
        } else {
            emptyList()
        }
    }

    private fun bindWorkerCard(root: View, worker: Worker) {
        val canEditWorkers = canManageWorkers()
        root.findViewById<TextView>(R.id.tvWorkerAvatar).text = initials(worker.fullName, "W")
        root.findViewById<TextView>(R.id.tvWorkerName).text = worker.fullName.ifBlank { "Travailleur" }
        root.findViewById<TextView>(R.id.tvWorkerCategory).text =
            "${worker.category.ifBlank { "Sans catégorie" }} · ${formatMoney(worker.dailyWage)}/jour"

        bindPresence(root, worker, canEditWorkers)
        bindMonthFigures(root, worker)

        root.setOnClickListener { showWorkerDetailsDialog(worker) }
        root.findViewById<View>(R.id.btnWorkerMenu).setOnClickListener { anchor ->
            PopupMenu(requireContext(), anchor).apply {
                menu.add("Détails et calendrier").setOnMenuItemClickListener {
                    showWorkerDetailsDialog(worker)
                    true
                }
                if (canEditWorkers) {
                    menu.add("Supprimer").setOnMenuItemClickListener {
                        confirmDelete(worker)
                        true
                    }
                }
            }.show()
        }

        root.findViewById<View>(R.id.rowWorkerActions).visibility = if (canEditWorkers) View.VISIBLE else View.GONE
        root.findViewById<View>(R.id.btnWorkerAdvance).setOnClickListener {
            val month = monthKey
            showMoneyDialog("Ajouter une avance — $monthLabel", "Motif de l'avance", "Montant (DT)") { amount, reason ->
                saveMoney("Avance enregistrée") { firebaseService.addAdvance(worker.id, amount, reason, month) }
            }
        }
        root.findViewById<View>(R.id.btnWorkerPenalty).setOnClickListener {
            val month = monthKey
            showMoneyDialog("Ajouter une pénalité — $monthLabel", "Motif de la pénalité", "Montant (DT)") { amount, reason ->
                saveMoney("Pénalité enregistrée") { firebaseService.addPenalty(worker.id, amount, reason, month) }
            }
        }
        root.findViewById<View>(R.id.btnWorkerPayment).setOnClickListener {
            val month = monthKey
            showMoneyDialog("Enregistrer un paiement — $monthLabel", "Méthode (cash/transfer/check)", "Montant (DT)") { amount, method ->
                saveMoney("Paiement enregistré") { firebaseService.addPayment(worker.id, amount, method, month) }
            }
        }
    }

    private fun bindPresence(root: View, worker: Worker, canEdit: Boolean) {
        val current = presenceToday(worker)
        val group = root.findViewById<MaterialButtonToggleGroup>(R.id.groupWorkerPresence)
        root.findViewById<TextView>(R.id.tvWorkerPresence).apply {
            text = current?.label ?: "Non marqué"
            setTextColor(ContextCompat.getColor(requireContext(), current?.color ?: R.color.text_secondary))
        }
        current?.let { group.check(it.button) }
        Presence.entries.forEach { presence ->
            root.findViewById<MaterialButton>(presence.button).apply {
                isEnabled = canEdit
                setOnClickListener {
                    if (presence == presenceToday(worker)) return@setOnClickListener
                    // Locked until Firestore answers, so two taps cannot cross each other.
                    group.children.forEach { it.isEnabled = false }
                    updateWorkerPresence(worker, todayIso(), presence.code)
                }
            }
        }
    }

    private fun bindMonthFigures(root: View, worker: Worker) {
        val salary = monthFinance?.salaryOf(worker.id, worker.dailyWage)
        fun show(id: Int, value: String) { root.findViewById<TextView>(id).text = value }

        show(R.id.tvWorkerDays, formatDays(daysWorked(worker)))
        if (seesMonthAmounts()) {
            show(R.id.tvWorkerAdvances, salary?.let { formatMoney(it.advances) } ?: "—")
            show(R.id.tvWorkerPenalties, salary?.let { formatMoney(it.penalties) } ?: "—")
            show(R.id.tvWorkerDue, salary?.let { formatMoney(it.remaining) } ?: "—")
        } else {
            show(R.id.tvWorkerAdvances, formatMoney(worker.totalAdvances))
            show(R.id.tvWorkerPenalties, formatMoney(worker.totalPenalties))
        }

        val note = when {
            !seesMonthAmounts() -> "Avances et pénalités : cumul depuis l'embauche"
            salary != null && salary.overpaid > 0 -> "Versé en trop : ${formatMoney(salary.overpaid)}"
            else -> null
        }
        root.findViewById<TextView>(R.id.tvWorkerNote).apply {
            text = note
            visibility = if (note == null) View.GONE else View.VISIBLE
        }
    }

    private fun saveMoney(message: String, save: suspend () -> Result<String>) {
        viewLifecycleOwner.lifecycleScope.launch {
            save().onSuccess {
                viewModel.loadWorkers()
                loadMonth()
                Snackbar.make(binding.root, message, Snackbar.LENGTH_SHORT).show()
            }.onFailure {
                val denied = (it as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED
                val reason = if (denied) "Non enregistré : votre compte n'y est pas autorisé." else "Non enregistré. Vérifiez la connexion."
                Snackbar.make(binding.root, reason, Snackbar.LENGTH_LONG).show()
            }
        }
    }

    private fun confirmDelete(worker: Worker) {
        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Supprimer ce travailleur ?")
            .setMessage(worker.fullName)
            .setPositiveButton("Supprimer") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    firebaseService.deleteWorker(worker.id)
                    viewModel.loadWorkers()
                }
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    private fun showWorkerDetailsDialog(worker: Worker) {
        viewLifecycleOwner.lifecycleScope.launch {
            val monthKey = this@WorkersFragment.monthKey
            val contentView = buildWorkerDetailsView(worker, monthKey, emptyMap())
            val builder = MaterialAlertDialogBuilder(requireContext())
                .setTitle(worker.fullName.ifBlank { "Travailleur" })
                .setView(ScrollView(requireContext()).apply { addView(contentView) })
                .setNeutralButton("Fermer", null)

            val dialog = builder.show()

            combine(
                firebaseService.observeWorkerMonthlyAttendance(worker.id, monthKey),
                firebaseService.observeWorkerAttendanceRecords(worker.id)
            ) { monthAttendance, records ->
                val fallbackDays = records
                    .asSequence()
                    .filter { it.date.startsWith(monthKey) }
                    .associate { it.date.takeLast(2) to it.status }
                fallbackDays + monthAttendance.days // the calendar shared with the web wins
            }.collectLatest { days ->
                renderWorkerDetails(contentView, worker, monthKey, days)
                dialog.setTitle(worker.fullName.ifBlank { "Travailleur" })
                dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            }
        }
    }

    private fun renderWorkerDetails(container: LinearLayout, worker: Worker, monthKey: String, days: Map<String, String>) {
        container.removeAllViews()

        val presence = presenceToday(worker)

        fun addLine(label: String, value: String) {
            container.addView(TextView(requireContext()).apply {
                text = "$label: $value"
                setTextColor(ContextCompat.getColor(requireContext(), R.color.text_primary))
                textSize = 14f
                setPadding(0, 4, 0, 4)
            })
        }

        addLine("Mois", monthLabel)
        addLine("Catégorie", worker.category.ifBlank { "-" })
        addLine("Salaire journalier", formatMoney(worker.dailyWage))
        addLine("Présence aujourd'hui", presence?.label ?: "Non marqué")
        addLine("Jours comptés", formatDays(daysWorked(worker)))
        val salary = monthFinance?.takeIf { it.month == monthKey }?.salaryOf(worker.id, worker.dailyWage)
        if (seesMonthAmounts()) {
            addLine("Brut du mois", salary?.let { formatMoney(it.gross) } ?: "—")
            addLine("Avances", salary?.let { formatMoney(it.advances) } ?: "—")
            addLine("Pénalités", salary?.let { formatMoney(it.penalties) } ?: "—")
            addLine("Déjà payé", salary?.let { formatMoney(it.paid) } ?: "—")
            addLine("À payer", salary?.let { formatMoney(it.remaining) } ?: "—")
            if (salary != null && salary.overpaid > 0) {
                addLine("Versé en trop, non reporté", formatMoney(salary.overpaid))
            }
        } else {
            addLine("Avances (cumul)", formatMoney(worker.totalAdvances))
            addLine("Pénalités (cumul)", formatMoney(worker.totalPenalties))
            addLine("Total payé (cumul)", formatMoney(worker.totalPaid))
        }

        val stripTitle = TextView(requireContext()).apply {
            text = "Calendrier mensuel"
            setTextColor(ContextCompat.getColor(requireContext(), R.color.text_primary))
            textSize = 15f
            setPadding(0, 18, 0, 8)
        }
        container.addView(stripTitle)

        val legend = LinearLayout(requireContext()).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 0, 0, 10)
        }

        fun legendItem(label: String, colorRes: Int) {
            legend.addView(TextView(requireContext()).apply {
                text = label
                setTextColor(ContextCompat.getColor(requireContext(), R.color.white))
                textSize = 10f
                setPadding(14, 8, 14, 8)
                background = ContextCompat.getDrawable(requireContext(), R.drawable.bg_chip_rounded)
                ViewCompat.setBackgroundTintList(this, ColorStateList.valueOf(ContextCompat.getColor(requireContext(), colorRes)))
                val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                lp.marginEnd = 8
                layoutParams = lp
            })
        }

        legendItem("Présent", R.color.success_fill)
        legendItem("Demi", R.color.warning_fill)
        legendItem("Absent", R.color.error_fill)
        legendItem("Repos", R.color.neutral_fill)
        container.addView(legend)

        container.addView(buildMonthCalendar(days))
    }

    /** Monday-first calendar. Days without a record stay light, so they are not read as a day off. */
    private fun buildMonthCalendar(days: Map<String, String>): GridLayout {
        val context = requireContext()
        val grid = GridLayout(context).apply { columnCount = 7 }
        val gap = 2.dp(context)

        fun addCell(label: String, presence: Presence?, isDay: Boolean) {
            grid.addView(TextView(context).apply {
                text = label
                textSize = 13f
                gravity = android.view.Gravity.CENTER
                setPadding(0, 8.dp(context), 0, 8.dp(context))
                setTextColor(ContextCompat.getColor(context, when {
                    presence != null -> R.color.white
                    isDay -> R.color.text_primary
                    else -> R.color.text_secondary
                }))
                if (isDay) {
                    background = ContextCompat.getDrawable(context, R.drawable.bg_chip_rounded)
                    ViewCompat.setBackgroundTintList(this, ColorStateList.valueOf(
                        ContextCompat.getColor(context, presence?.fill ?: R.color.surfaceVariant)))
                    contentDescription = "$label : ${presence?.label ?: "non marqué"}"
                }
                layoutParams = GridLayout.LayoutParams().apply {
                    width = 0
                    columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                    setMargins(gap, gap, gap, gap)
                }
            })
        }

        listOf("L", "M", "M", "J", "V", "S", "D").forEach { addCell(it, null, isDay = false) }
        val firstWeekday = (salaryMonth.clone() as Calendar).apply { set(Calendar.DAY_OF_MONTH, 1) }.get(Calendar.DAY_OF_WEEK)
        repeat((firstWeekday + 5) % 7) { addCell("", null, isDay = false) }
        for (day in 1..salaryMonth.getActualMaximum(Calendar.DAY_OF_MONTH)) {
            val code = days[String.format(Locale.US, "%02d", day)]
            addCell(day.toString(), Presence.entries.firstOrNull { it.code == code }, isDay = true)
        }
        return grid
    }

    private fun buildWorkerDetailsView(worker: Worker, monthKey: String, days: Map<String, String>): LinearLayout {
        return LinearLayout(requireContext()).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24.dp(requireContext()), 8.dp(requireContext()), 24.dp(requireContext()), 0)
            renderWorkerDetails(this, worker, monthKey, days)
        }
    }

    private fun todayIso(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    /** Null when nothing was recorded today. The calendar shared with the web wins. */
    private fun presenceToday(worker: Worker): Presence? {
        val today = todayIso()
        val code = monthDays[worker.id]?.get(today.takeLast(2))?.takeIf { today.startsWith(monthKey) }
            ?: worker.currentPresence.takeIf { worker.lastPresenceDate == today }
        return Presence.entries.firstOrNull { it.code == code }
    }

    private fun updateWorkerPresence(worker: Worker, date: String, status: String) {
        if (date.isBlank()) {
            Snackbar.make(binding.root, "Date invalide", Snackbar.LENGTH_SHORT).show()
            return
        }

        viewLifecycleOwner.lifecycleScope.launch {
            val result = firebaseService.upsertWorkerAttendance(worker.id, date, status)
            result.onSuccess {
                if (date.startsWith(monthKey)) {
                    val days = monthDays + (worker.id to monthDays[worker.id].orEmpty() + (date.takeLast(2) to status))
                    // Without the month's earlier days the total would be wrong: keep "—" until it is read.
                    if (monthDays.containsKey(worker.id)) {
                        monthDays = days
                        monthFinance = monthFinance?.copy(days = days)
                    }
                }
                viewModel.loadWorkers()
                loadMonth()
                val label = Presence.entries.firstOrNull { it.code == status }?.label.orEmpty()
                Snackbar.make(binding.root, "${worker.fullName} : $label", Snackbar.LENGTH_SHORT).show()
            }.onFailure {
                Snackbar.make(binding.root, "Présence non enregistrée. Réessayez.", Snackbar.LENGTH_LONG).show()
            }
            renderWorkers()
        }
    }

    // ── Helpers formulaires ───────────────────────────────────────────────────

    private fun Int.dp(context: Context) =
        (this * context.resources.displayMetrics.density + 0.5f).toInt()

    private fun makeTil(
        context: Context,
        hint: String,
        inputType: Int = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS,
        isPassword: Boolean = false,
        suffixText: String? = null,
    ): Pair<TextInputLayout, TextInputEditText> {
        val til = TextInputLayout(context).apply {
            this.hint = hint
            boxBackgroundMode = TextInputLayout.BOX_BACKGROUND_OUTLINE
            setBoxCornerRadii(12f, 12f, 12f, 12f)
            if (isPassword) {
                endIconMode = TextInputLayout.END_ICON_PASSWORD_TOGGLE
            }
            if (suffixText != null) this.suffixText = suffixText
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14.dp(context) }
        }
        val et = TextInputEditText(til.context).apply {
            this.inputType = if (isPassword)
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            else inputType
        }
        til.addView(et)
        return til to et
    }

    private fun sectionLabel(context: Context, text: String): TextView =
        TextView(context).apply {
            this.text = text
            textSize = 11f
            setTextColor(ContextCompat.getColor(context, R.color.text_secondary))
            letterSpacing = 0.1f
            setPadding(2.dp(context), 4.dp(context), 0, 6.dp(context))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

    // ── Dialog : Nouveau travailleur ──────────────────────────────────────────

    private fun showAddWorkerDialog() {
        if (!canManageWorkers()) {
            Snackbar.make(binding.root, "Action réservée aux administrateurs et responsables", Snackbar.LENGTH_SHORT).show()
            return
        }

        val context = requireContext()
        val pad = 20.dp(context)
        val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
        var selectedCategory = workerCategories[1]   // "Serveur" par défaut
        var selectedStartDate = formatter.format(Date())

        // ── Champs texte ─────────────────────────────────────────────────────
        val (tilName, etName) = makeTil(context, "Nom complet")
        val (tilEmail, etEmail) = makeTil(
            context, "Adresse e-mail",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        )
        val (tilPassword, etPassword) = makeTil(
            context, "Mot de passe (6 car. min.)",
            isPassword = true
        )
        val (tilWage, etWage) = makeTil(
            context, "Salaire / jour",
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL,
            suffixText = "DT"
        )

        // ── Sélecteur de catégorie (grille 2 × 2) ───────────────────────────
        val categoryButtons = mutableMapOf<String, MaterialButton>()
        val categoryGrid = GridLayout(context).apply {
            columnCount = 2
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14.dp(context) }
        }

        fun refreshCategoryButtons() {
            categoryButtons.forEach { (cat, btn) ->
                val selected = cat == selectedCategory
                btn.isChecked = selected
            }
        }

        workerCategories.forEach { cat ->
            val btn = MaterialButton(
                context, null,
                com.google.android.material.R.attr.materialButtonOutlinedStyle
            ).apply {
                text = cat
                isAllCaps = false
                isCheckable = true
                setOnClickListener {
                    selectedCategory = cat
                    refreshCategoryButtons()
                }
                val glp = GridLayout.LayoutParams().apply {
                    width = 0
                    columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                    setMargins(4.dp(context), 4.dp(context), 4.dp(context), 4.dp(context))
                }
                layoutParams = glp
            }
            categoryButtons[cat] = btn
            categoryGrid.addView(btn)
        }
        refreshCategoryButtons()

        // ── Bouton date d'entrée ─────────────────────────────────────────────
        val dateBtn = MaterialButton(
            context, null,
            com.google.android.material.R.attr.materialButtonOutlinedStyle
        ).apply {
            text = "📅  $selectedStartDate"
            isAllCaps = false
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14.dp(context) }
            setOnClickListener {
                val cal = Calendar.getInstance()
                try { formatter.parse(selectedStartDate)?.let { cal.time = it } } catch (_: Exception) {}
                DatePickerDialog(context, { _, y, m, d ->
                    cal.set(y, m, d)
                    selectedStartDate = formatter.format(cal.time)
                    text = "📅  $selectedStartDate"
                }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH)).show()
            }
        }

        // ── Assemblage de la vue ─────────────────────────────────────────────
        val inner = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, pad / 2)
        }
        inner.addView(tilName)
        inner.addView(tilEmail)
        inner.addView(tilPassword)
        inner.addView(sectionLabel(context, "CATÉGORIE"))
        inner.addView(categoryGrid)
        inner.addView(sectionLabel(context, "DATE D'ENTRÉE"))
        inner.addView(dateBtn)
        inner.addView(sectionLabel(context, "RÉMUNÉRATION"))
        inner.addView(tilWage)

        val scrollView = ScrollView(context).apply { addView(inner) }

        // ── Dialog ───────────────────────────────────────────────────────────
        val addWorkerDialog = MaterialAlertDialogBuilder(context)
            .setTitle("Nouveau travailleur")
            .setView(scrollView)
            .setPositiveButton("Enregistrer") { _, _ ->
                val fullName = etName.text?.toString()?.trim().orEmpty()
                val email    = etEmail.text?.toString()?.trim().orEmpty()
                val password = etPassword.text?.toString()?.trim().orEmpty()
                val wage     = etWage.text?.toString()?.toDoubleOrNull() ?: 0.0

                when {
                    fullName.isBlank() -> {
                        tilName.error = "Nom obligatoire"
                        return@setPositiveButton
                    }
                    email.isBlank() -> {
                        tilEmail.error = "E-mail obligatoire"
                        return@setPositiveButton
                    }
                    password.length < 6 -> {
                        tilPassword.error = "6 caractères minimum"
                        return@setPositiveButton
                    }
                }

                viewLifecycleOwner.lifecycleScope.launch {
                    val isOwner = firebaseService.isOwner(firebaseService.getCurrentUser())
                    firebaseService.createStaffAuthAccount(email, password, selectedCategory)
                        .onSuccess { account ->
                            firebaseService.addWorker(
                                Worker(
                                    id          = account.uid,
                                    uid         = account.uid,
                                    fullName    = fullName,
                                    category    = selectedCategory,
                                    role        = if (isOwner) account.role else "",
                                    dailyWage   = wage,
                                    startDate   = selectedStartDate,
                                    email       = account.email
                                )
                            ).onSuccess {
                                viewModel.loadWorkers()
                                val message = if (isOwner) "✅ Compte créé pour $fullName"
                                    else "✅ Compte créé. Le propriétaire doit encore accepter $fullName."
                                Snackbar.make(binding.root, message, Snackbar.LENGTH_LONG).show()
                            }.onFailure { error ->
                                Snackbar.make(binding.root, error.message ?: "Erreur lors de l'enregistrement", Snackbar.LENGTH_LONG).show()
                            }
                        }
                        .onFailure { error ->
                            Snackbar.make(binding.root, error.message ?: "Impossible de créer le compte", Snackbar.LENGTH_LONG).show()
                        }
                }
            }
            .setNegativeButton("Annuler", null)
            .create()
        addWorkerDialog.setCanceledOnTouchOutside(false)
        addWorkerDialog.setOnKeyListener { _, keyCode, event ->
            if (keyCode == android.view.KeyEvent.KEYCODE_BACK && event.action == android.view.KeyEvent.ACTION_UP) {
                val hasData = etName.text?.isNotBlank() == true ||
                        etEmail.text?.isNotBlank() == true ||
                        etPassword.text?.isNotBlank() == true
                if (hasData) {
                    MaterialAlertDialogBuilder(context)
                        .setTitle("Quitter sans sauvegarder ?")
                        .setMessage("Les informations saisies seront perdues.")
                        .setPositiveButton("Quitter") { _, _ -> addWorkerDialog.dismiss() }
                        .setNegativeButton("Continuer", null)
                        .show()
                } else {
                    addWorkerDialog.dismiss()
                }
                true
            } else {
                false
            }
        }
        addWorkerDialog.show()
    }

    // ── Dialog : Avance / Pénalité / Paiement ────────────────────────────────

    private fun showMoneyDialog(
        title: String,
        reasonHint: String,
        amountHint: String,
        onSubmit: (amount: Double, secondValue: String) -> Unit
    ) {
        val context = requireContext()
        val pad = 20.dp(context)

        val (tilAmount, etAmount) = makeTil(
            context, amountHint,
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL,
            suffixText = "DT"
        )
        val (tilReason, etReason) = makeTil(context, reasonHint)

        val inner = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, pad / 2)
            addView(tilAmount)
            addView(tilReason)
        }

        val moneyDialog = MaterialAlertDialogBuilder(context)
            .setTitle(title)
            .setView(inner)
            .setPositiveButton("Valider") { _, _ ->
                val amount = etAmount.text?.toString()?.toDoubleOrNull() ?: 0.0
                if (amount <= 0.0) {
                    Snackbar.make(binding.root, "Montant invalide", Snackbar.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                val secondValue = etReason.text?.toString()?.trim().orEmpty()
                onSubmit(amount, secondValue)
            }
            .setNegativeButton("Annuler", null)
            .create()
        moneyDialog.setCanceledOnTouchOutside(false)
        moneyDialog.setOnKeyListener { _, keyCode, event ->
            if (keyCode == android.view.KeyEvent.KEYCODE_BACK && event.action == android.view.KeyEvent.ACTION_UP) {
                val hasData = etAmount.text?.isNotBlank() == true || etReason.text?.isNotBlank() == true
                if (hasData) {
                    MaterialAlertDialogBuilder(context)
                        .setTitle("Quitter sans sauvegarder ?")
                        .setMessage("Les informations saisies seront perdues.")
                        .setPositiveButton("Quitter") { _, _ -> moneyDialog.dismiss() }
                        .setNegativeButton("Continuer", null)
                        .show()
                } else {
                    moneyDialog.dismiss()
                }
                true
            } else {
                false
            }
        }
        moneyDialog.show()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }
}
