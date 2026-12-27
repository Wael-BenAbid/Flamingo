package com.example.flamingoandroid.presentation.fragments

import android.animation.ValueAnimator
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.R
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.data.models.DashboardStats
import com.example.flamingoandroid.databinding.FragmentDashboardBinding
import com.example.flamingoandroid.presentation.activities.AdminSection
import com.example.flamingoandroid.presentation.activities.HomeActivity
import com.example.flamingoandroid.presentation.util.formatMoney
import kotlinx.coroutines.flow.collectLatest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class DashboardFragment : Fragment() {

    private var _binding: FragmentDashboardBinding? = null
    private val binding get() = _binding!!
    private val viewModel = com.example.flamingoandroid.presentation.viewmodels.DashboardViewModel()
    private val firebaseService = FirebaseService()

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentDashboardBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        renderGreeting()

        binding.btnDashboardReservations.setOnClickListener {
            (activity as? HomeActivity)?.openSection(AdminSection.RESERVATIONS)
        }
        binding.btnDashboardWorkers.setOnClickListener {
            (activity as? HomeActivity)?.openSection(AdminSection.WORKERS)
        }
        binding.btnDashboardInventory.setOnClickListener {
            (activity as? HomeActivity)?.openSection(AdminSection.INVENTORY)
        }
        binding.btnDashboardReports.setOnClickListener {
            (activity as? HomeActivity)?.openSection(AdminSection.REPORTS)
        }

        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.isLoading.collectLatest { loading ->
                binding.pbDashboardLoading.visibility = if (loading) View.VISIBLE else View.GONE
            }
        }

        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.errorMessage.collectLatest { error ->
                binding.tvDashboardStatus.text = error ?: getString(R.string.dashboard_status_ready)
            }
        }

        viewLifecycleOwner.lifecycleScope.launchWhenStarted {
            viewModel.dashboardStats.collectLatest { stats ->
                renderStats(stats)
            }
        }
    }

    private fun renderGreeting() {
        val user = firebaseService.getCurrentUser()
        val name = user?.displayName?.takeIf { it.isNotBlank() }?.substringBefore(" ")
            ?: user?.email?.substringBefore("@")?.substringBefore(".")?.replaceFirstChar { it.uppercase() }
            ?: "Admin"
        binding.tvDashboardTitle.text = "Bonjour $name"
        val date = SimpleDateFormat("EEEE d MMMM", Locale.FRANCE).format(Date())
        binding.tvDashboardSubtitle.text = date.replaceFirstChar { it.uppercase() }
    }

    private fun renderStats(stats: DashboardStats) {
        showRevenue(stats.dailyRevenue)
        binding.tvDashboardEntries.text = formatMoney(stats.entriesRevenue)
        binding.tvDashboardOrders.text = formatMoney(stats.ordersRevenue)

        binding.tvDashboardTodayRes.text = stats.todayReservations.toString()
        binding.tvDashboardTodayResHint.text =
            "${stats.occupiedRooms} arrivée${plural(stats.occupiedRooms)}, ${stats.pendingArrivals} en attente"
        binding.tvDashboardReservations.text = stats.totalGuests.toString()

        binding.tvDashboardStaff.text = "${stats.staffPresent} / ${stats.totalStaff}"
        val absent = (stats.totalStaff - stats.staffPresent).coerceAtLeast(0)
        binding.tvDashboardStaffHint.text =
            if (stats.totalStaff == 0) "Aucun employé" else "$absent non présent${plural(absent)}"

        binding.tvDashboardStock.text = stats.lowStockItems.toString()
        binding.tvDashboardStockHint.text =
            if (stats.lowStockItems > 0) "Sous le seuil minimum" else "Rien à signaler"
        binding.tvDashboardStock.setTextColor(
            requireContext().getColor(if (stats.lowStockItems > 0) R.color.error else R.color.success)
        )

        binding.tvDashboardAdults.text = stats.totalAdults.toString()
        binding.tvDashboardChildren.text = stats.totalChildren.toString()
        binding.tvDashboardTables.text = stats.tablesServed.toString()
        binding.tvDashboardCancelled.text = stats.cancelledToday.toString()
        binding.tvDashboardPending.text = stats.pendingArrivals.toString()
        binding.tvDashboardArrived.text = stats.occupiedRooms.toString()
    }

    private var shownRevenue = 0.0
    private var revenueAnimator: ValueAnimator? = null

    /** Counts up in whole dinars, then shows the exact amount. */
    private fun showRevenue(amount: Double) {
        revenueAnimator?.cancel()
        val from = shownRevenue
        shownRevenue = amount
        if (from == amount) {
            binding.tvDashboardRevenue.text = formatMoney(amount)
            return
        }
        revenueAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 600
            addUpdateListener {
                val step = it.animatedValue as Float
                val value = if (step == 1f) amount else Math.floor(from + (amount - from) * step)
                _binding?.tvDashboardRevenue?.text = formatMoney(value)
            }
            start()
        }
    }

    private fun plural(n: Int) = if (n > 1) "s" else ""

    override fun onDestroyView() {
        super.onDestroyView()
        revenueAnimator?.cancel()
        _binding = null
    }
}
