package com.example.flamingoandroid.util

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToLong

/**
 * Monetary Utilities for Android — Calculs en millimes (entiers) pour éviter les erreurs de virgule flottante
 * 
 * Tous les montants sont stockés et calculés en **millimes (Long)**.
 * 1 DT = 1000 millimes (standard tunisien)
 * 
 * Utilise BigDecimal pour les conversions et arrondis précis.
 */

object Money {
    // 1 DT = 1000 millimes (standard tunisien)
    const val MILLIMES_PER_DT = 1000L
    
    private val DECIMAL_FORMAT = DecimalFormat("#,##0.000", DecimalFormatSymbols(Locale.FRANCE)).apply {
        minimumFractionDigits = 3
        maximumFractionDigits = 3
        isGroupingUsed = true
    }
    
    private val DECIMAL_FORMAT_2 = DecimalFormat("#,##0.00", DecimalFormatSymbols(Locale.FRANCE)).apply {
        minimumFractionDigits = 2
        maximumFractionDigits = 2
        isGroupingUsed = true
    }

    // Pourcentages de remise autorisés
    val ALLOWED_DISCOUNT_PERCENTS = listOf(0, 5, 10, 15, 20)

    fun isValidDiscountPercent(percent: Int): Boolean = ALLOWED_DISCOUNT_PERCENTS.contains(percent)

    /**
     * Convertit DT (Number) → millimes (Long)
     * Ex: 12.345 DT → 12345 millimes
     * Accepte Double, Long, Int, String
     */
    fun dtToMillimes(value: Number): Long {
        // Pour Long et Int, multiplication directe (plus précis)
        // Pour Double et autres, conversion via BigDecimal
        return when (value) {
            is Long -> value * MILLIMES_PER_DT
            is Int -> value.toLong() * MILLIMES_PER_DT
            else -> {
                val d = value.toDouble()
                BigDecimal.valueOf(d)
                    .multiply(BigDecimal.valueOf(MILLIMES_PER_DT))
                    .setScale(0, RoundingMode.HALF_UP)
                    .toLong()
            }
        }
    }

    fun dtToMillimes(value: String): Long = dtToMillimes(value.toDoubleOrNull() ?: 0.0)

    /**
     * Convertit millimes (Long) → DT (Double)
     * Ex: 12345 millimes → 12.345 DT
     */
    fun millimesToDt(millimes: Long): Double = BigDecimal(millimes.toString()).divide(BigDecimal.valueOf(MILLIMES_PER_DT), 3, RoundingMode.HALF_UP).toDouble()

    fun millimesToDt(millimes: Long, scale: Int = 3): Double = 
        BigDecimal(millimes.toString()).divide(BigDecimal.valueOf(MILLIMES_PER_DT), scale, RoundingMode.HALF_UP).toDouble()

    /**
     * Formate millimes → String DT avec 3 décimales
     * Ex: 12345 → "12.345 DT"
     */
    fun formatMillimes(millimes: Long): String = "${DECIMAL_FORMAT.format(millimesToDt(millimes))} DT"

    /**
     * Formate millimes → String DT avec 2 décimales (affichage legacy)
     * Ex: 12345 → "12.35 DT"
     */
    fun formatMillimes2Dec(millimes: Long): String = "${DECIMAL_FORMAT_2.format(millimesToDt(millimes, 2))} DT"

    /**
     * Addition de montants en millimes
     */
    fun addMillimes(vararg amounts: Long): Long = amounts.fold(0L) { sum, a -> sum + kotlin.math.max(0L, a) }

    /**
     * Multiplication: montant (millimes) × quantité (entier)
     */
    fun multiplyMillimes(millimes: Long, quantity: Int): Long = millimes * kotlin.math.max(0L, quantity.toLong())

    /**
     * Calcul de remise: montant × pourcentage / 100
     * Retourne le montant de la remise en millimes
     */
    fun calculateDiscountAmount(subtotalMillimes: Long, discountPercent: Int): Long {
        if (discountPercent <= 0) return 0L
        // (subtotal * discountPercent) / 100 avec arrondi au millime nearest
        return ((subtotalMillimes * discountPercent) / 100.0).roundToLong()
    }

    /**
     * Calcule le total net après remise
     */
    data class DiscountResult(val discountAmount: Long, val finalTotal: Long)

    fun applyDiscount(subtotalMillimes: Long, discountPercent: Int): DiscountResult {
        val discountAmount = calculateDiscountAmount(subtotalMillimes, discountPercent)
        return DiscountResult(discountAmount, subtotalMillimes - discountAmount)
    }

    /**
     * Convertit un prix unitaire DT → millimes
     */
    fun unitPriceToMillimes(unitPriceDt: Double): Long = dtToMillimes(unitPriceDt)

    /**
     * Calcule le total d'une ligne: prix unitaire (millimes) × quantité
     */
    fun lineTotalMillimes(unitPriceMillimes: Long, quantity: Int): Long = multiplyMillimes(unitPriceMillimes, quantity)

    /**
     * Calcule le total d'une commande depuis des lignes (millimes)
     */
    fun orderTotalFromLines(lines: List<Pair<Long, Int>>): Long = 
        lines.fold(0L) { sum, (unitPrice, qty) -> sum + lineTotalMillimes(unitPrice, qty) }

    /**
     * Calcule le total entrée: adultes × prixAdulte + enfants × prixEnfant (tout en millimes)
     */
    fun calculateEntryTotal(adults: Int, children: Int, adultPriceMillimes: Long, childPriceMillimes: Long): Long {
        return addMillimes(multiplyMillimes(adultPriceMillimes, adults), multiplyMillimes(childPriceMillimes, children))
    }

    /**
     * Vérifie si deux montants en millimes sont égaux (avec tolérance 1 millime)
     */
    fun millimesEqual(a: Long, b: Long): Boolean = abs(a - b) <= 1
    
    fun millimesEqual(a: Long, b: Long, tolerance: Long): Boolean = abs(a - b) <= tolerance

    /** A price typed by hand: "12,5" and "12.5" both work. Null when it is not a price. */
    fun parseTyped(text: String): Double? =
        text.trim().replace(',', '.').takeIf { it.matches(Regex("\\d+(\\.\\d{0,3})?")) }?.toDouble()

    /** The same price, written the way parseTyped reads it back. */
    fun toTyped(price: Double): String =
        BigDecimal.valueOf(price).stripTrailingZeros().toPlainString().replace('.', ',')

    /**
     * Parse un string DT (ex: "12.345") en millimes
     */
    fun parseDtString(dtString: String): Long {
        val cleaned = dtString.replace(',', '.').replace("[^0-9.]".toRegex(), "")
        return dtToMillimes(cleaned.toDoubleOrNull() ?: 0.0)
    }
}