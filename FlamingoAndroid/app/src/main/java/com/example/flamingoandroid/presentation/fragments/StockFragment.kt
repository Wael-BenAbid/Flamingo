package com.example.flamingoandroid.presentation.fragments

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.unit.dp
import androidx.core.os.bundleOf
import androidx.fragment.app.Fragment
import com.example.flamingoandroid.R
import com.example.flamingoandroid.presentation.components.PillTabs
import com.example.flamingoandroid.presentation.screens.stock.PantryScreen
import com.example.flamingoandroid.presentation.theme.FlamingoTheme

enum class StockTab(val label: String) { PRODUCTS("Produits"), INGREDIENTS("Ingrédients"), PURCHASES("Achats") }

/** Products sold as they are, what the kitchen buys, and the shopping. */
class StockFragment : Fragment() {
    private var tab by mutableStateOf(StockTab.PRODUCTS)

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        savedInstanceState?.getString(KEY_TAB)?.let { tab = StockTab.valueOf(it) }
        val tabs = ComposeView(requireContext()).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            setContent {
                FlamingoTheme {
                    PillTabs(
                        options = StockTab.entries.map { it to it.label },
                        selected = tab,
                        onSelect = { if (it != tab) show(it) },
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
            }
        }
        return LinearLayout(requireContext()).apply {
            orientation = LinearLayout.VERTICAL
            addView(tabs, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            addView(FrameLayout(context).apply { id = R.id.stockContent }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        }
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        if (childFragmentManager.findFragmentById(R.id.stockContent) == null) show(tab)
    }

    private fun show(next: StockTab) {
        tab = next
        val page = if (next == StockTab.PRODUCTS) InventoryFragment()
        else PantryFragment().apply { arguments = bundleOf(PantryFragment.KEY_PURCHASES to (next == StockTab.PURCHASES)) }
        childFragmentManager.beginTransaction().replace(R.id.stockContent, page).commit()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(KEY_TAB, tab.name)
    }

    private companion object {
        const val KEY_TAB = "tab"
    }
}

/** « Ingrédients » or « Achats ». */
class PantryFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View =
        ComposeView(requireContext()).apply {
            id = R.id.pantryContent
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            val purchases = arguments?.getBoolean(KEY_PURCHASES) == true
            setContent { FlamingoTheme { PantryScreen(purchases = purchases) } }
        }

    companion object {
        const val KEY_PURCHASES = "purchases"
    }
}
