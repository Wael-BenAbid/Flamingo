package com.example.flamingoandroid.presentation.util

import android.content.Context
import android.content.res.ColorStateList
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import com.example.flamingoandroid.R
import java.text.NumberFormat
import java.util.Locale

fun initials(value: String?, fallback: String = "O"): String {
    val cleaned = value?.trim().orEmpty()
    if (cleaned.isBlank()) return fallback
    return cleaned
        .split(Regex("\\s+"))
        .filter { it.isNotBlank() }
        .take(2)
        .joinToString("") { it.first().uppercaseChar().toString() }
        .ifBlank { fallback }
}

fun formatMoney(amount: Double): String {
    val formatter = NumberFormat.getNumberInstance(Locale.FRANCE)
    return "${formatter.format(amount)} DT"
}

/** Same words as the website. "confirmed" is what phones store for a guest who has arrived. */
fun reservationStatusLabel(status: String) = when (status.lowercase(Locale.ROOT)) {
    "confirmed", "checked-in" -> "Arrivé"
    "absent" -> "Absent"
    "cancelled" -> "Annulé"
    else -> "En attente"
}

fun TextView.bindReservationStatus(context: Context, status: String) {
    text = reservationStatusLabel(status)
    val (bg, fg) = when (status.lowercase(Locale.getDefault())) {
        "confirmed" -> R.color.success_fill to R.color.white
        "pending" -> R.color.warning_fill to R.color.white
        "cancelled" -> R.color.error_fill to R.color.white
        "absent" -> R.color.neutral_fill to R.color.white
        else -> R.color.info_soft to R.color.info
    }
    ViewCompat.setBackgroundTintList(this, ColorStateList.valueOf(ContextCompat.getColor(context, bg)))
    setTextColor(ContextCompat.getColor(context, fg))
}

fun TextView.bindInventoryLevel(context: Context, quantity: Int, minStock: Int) {
    text = quantity.toString()
    val lowStock = quantity <= minStock
    val bg = if (lowStock) R.color.error_fill else R.color.info_soft
    val fg = if (lowStock) R.color.white else R.color.info
    ViewCompat.setBackgroundTintList(this, ColorStateList.valueOf(ContextCompat.getColor(context, bg)))
    setTextColor(ContextCompat.getColor(context, fg))
}
