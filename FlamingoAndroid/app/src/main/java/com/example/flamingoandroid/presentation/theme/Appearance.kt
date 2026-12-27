package com.example.flamingoandroid.presentation.theme

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Bundle
import androidx.annotation.StyleRes
import androidx.appcompat.app.AppCompatDelegate
import com.example.flamingoandroid.R

enum class ThemeMode(val night: Int) {
    Light(AppCompatDelegate.MODE_NIGHT_NO),
    Dark(AppCompatDelegate.MODE_NIGHT_YES),
    Auto(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM),
}

enum class Accent(val label: String, @StyleRes val overlay: Int) {
    Corail("Corail", R.style.ThemeOverlay_Flamingo_Corail),
    Lagon("Lagon", R.style.ThemeOverlay_Flamingo_Lagon),
    Soleil("Soleil", R.style.ThemeOverlay_Flamingo_Soleil),
    Palmier("Palmier", R.style.ThemeOverlay_Flamingo_Palmier),
}

/** The look chosen on this phone. Same choices as the website. */
object Appearance {
    private const val FILE = "appearance"
    private const val MODE = "mode"
    private const val ACCENT = "accent"

    private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun mode(context: Context): ThemeMode = parseMode(prefs(context).getString(MODE, null))

    fun accent(context: Context): Accent = parseAccent(prefs(context).getString(ACCENT, null))

    /** Unknown values fall back to the default look. */
    fun parseMode(saved: String?) = ThemeMode.entries.find { it.name == saved } ?: ThemeMode.Light

    fun parseAccent(saved: String?) = Accent.entries.find { it.name == saved } ?: Accent.Corail

    fun start(app: Application) {
        AppCompatDelegate.setDefaultNightMode(mode(app).night)
        app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            // Runs inside super.onCreate(), before the screen reads any colour.
            override fun onActivityCreated(activity: Activity, state: Bundle?) {
                activity.theme.applyStyle(accent(activity).overlay, true)
                FlamingoColors.load(activity)
            }
            override fun onActivityStarted(activity: Activity) = Unit
            // Screens below in the stack may still carry the previous choice.
            override fun onActivityResumed(activity: Activity) = FlamingoColors.load(activity)
            override fun onActivityPaused(activity: Activity) = Unit
            override fun onActivityStopped(activity: Activity) = Unit
            override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
            override fun onActivityDestroyed(activity: Activity) = Unit
        })
    }

    /** AppCompat recreates the open screens by itself when light/dark changes. */
    fun setMode(context: Context, mode: ThemeMode) {
        prefs(context).edit().putString(MODE, mode.name).apply()
        AppCompatDelegate.setDefaultNightMode(mode.night)
    }

    fun setAccent(activity: Activity, accent: Accent) {
        prefs(activity).edit().putString(ACCENT, accent.name).apply()
        activity.recreate()
    }
}
