package com.example.flamingoandroid

import android.app.Application
import android.content.Context
import android.util.Log
import androidx.multidex.MultiDex
import com.example.flamingoandroid.data.firebase.DeviceSession
import com.example.flamingoandroid.printing.KitchenStation
import com.example.flamingoandroid.presentation.theme.Appearance
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings

class FlamingoApplication : Application() {

    override fun attachBaseContext(base: Context) {
        super.attachBaseContext(base)
        MultiDex.install(this)
    }

    override fun onCreate() {
        super.onCreate()
        Appearance.start(this)
        if (BuildConfig.DEMO_BACKEND) useDemoBackend() else configureFirestoreOfflineCache()
        if (BuildConfig.DEBUG) Log.i("FlamingoBackend", "Firebase project: ${FirebaseApp.getInstance().options.projectId}")
        DeviceSession.start(this)
        KitchenStation.start(this)
    }

    /**
     * Debug builds made with -PdemoBackend. The default app is recreated on the
     * fictitious project "demo-flamingo", so production cannot be reached even
     * if the emulators are down.
     */
    private fun useDemoBackend() {
        FirebaseApp.getInstance().delete()
        FirebaseApp.initializeApp(
            this,
            FirebaseOptions.Builder()
                .setProjectId("demo-flamingo")
                .setApplicationId("1:1:android:demo")
                .setApiKey("demo-api-key")
                .build(),
        )
        FirebaseAuth.getInstance().useEmulator("10.0.2.2", 9099)
        FirebaseFirestore.getInstance().useEmulator("10.0.2.2", 8181)
    }

    private fun configureFirestoreOfflineCache() {
        try {
            val settings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(
                    PersistentCacheSettings.newBuilder()
                        .setSizeBytes(FirebaseFirestoreSettings.CACHE_SIZE_UNLIMITED)
                        .build()
                )
                .build()
            FirebaseFirestore.getInstance().firestoreSettings = settings
        } catch (_: Exception) {
            // Already configured or not available — safe to ignore
        }
    }
}
