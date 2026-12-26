package com.example.flamingoandroid.data.firebase

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import com.example.flamingoandroid.BuildConfig
import com.example.flamingoandroid.MainActivity
import com.example.flamingoandroid.R
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Reports this phone to the web "Tracking" page while the app is on screen, and
 * signs out as soon as the owner turns the account off or refuses this version.
 *
 * Without the matching Firestore rules, every call is refused and the app works as before.
 */
object DeviceSession : Application.ActivityLifecycleCallbacks {

    const val EXTRA_MESSAGE = "access_message"

    /** Same value as HEARTBEAT_MINUTES in FlamingoWeb/src/lib/tracking.ts. */
    private const val HEARTBEAT_MINUTES = 2L

    private const val SESSION = "session"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var app: Application
    private var installId = ""

    private var user: FirebaseUser? = null
    private var role: String? = null
    private var visibleActivities = 0
    private var visible: Activity? = null
    private var reporting: Job? = null
    private val listeners = mutableListOf<ListenerRegistration>()
    private var connected = false
    private var refused = false

    private val _versionRefused = MutableStateFlow(false)

    /** This version is older than the one the owner requires; known even without signing in. */
    val versionRefused: StateFlow<Boolean> = _versionRefused.asStateFlow()
    private var versionListener: ListenerRegistration? = null

    /** Why the session was closed, until the welcome screen shows it. */
    private var closedMessage: Int? = null

    fun start(application: Application) {
        app = application
        val prefs = application.getSharedPreferences("device_session", Context.MODE_PRIVATE)
        installId = prefs.getString("install_id", null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString("install_id", it).apply()
        }
        application.registerActivityLifecycleCallbacks(this)
        FirebaseAuth.getInstance().addAuthStateListener { onUser(it.currentUser) }
    }

    /** Refused to everyone, signed in or not; the owner undoes a mistake from the website. */
    private fun watchVersion() {
        if (versionListener != null) return
        versionListener = FirebaseFirestore.getInstance().collection("app_access").document("mobile")
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (error != null) {
                    // The listener is finished: the next screen or sign-in starts another one.
                    versionListener = null
                    return@addSnapshotListener
                }
                if (snapshot == null) return@addSnapshotListener
                // The phone's own copy counts too: a refused version stays refused offline.
                val refused = snapshot.getBoolean("enabled") == true &&
                    BuildConfig.VERSION_CODE < (snapshot.getLong("android") ?: 0)
                _versionRefused.value = refused
                if (!refused) return@addSnapshotListener
                // That copy may be older than a change: only the server closes the session.
                if (user != null && !snapshot.metadata.isFromCache) FirebaseAuth.getInstance().signOut()
                visible?.let(::leaveWhenRefused)
            }
    }

    /** The welcome screen is the only one left: it explains and offers no sign-in. */
    private fun leaveWhenRefused(activity: Activity) {
        if (activity is MainActivity) return
        activity.startActivity(
            Intent(activity, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK),
        )
    }

    /**
     * Records this sign-in and version, which the rules ask for while old versions are
     * refused. Must come before the first read; never holds the screen more than 3 seconds.
     */
    suspend fun register(current: FirebaseUser) {
        val prefs = app.getSharedPreferences("device_session", Context.MODE_PRIVATE)
        withTimeoutOrNull(3_000) {
            try {
                val session = "${current.uid}_${current.getIdToken(false).await().authTimestamp}"
                val known = "$session:${BuildConfig.VERSION_CODE}"
                if (prefs.getString(SESSION, null) == known) return@withTimeoutOrNull
                FirebaseFirestore.getInstance().collection("app_sessions").document(session).set(
                    mapOf(
                        "uid" to current.uid,
                        "platform" to "android",
                        "build" to BuildConfig.VERSION_CODE,
                        "at" to FieldValue.serverTimestamp(),
                    ),
                ).await()
                prefs.edit().putString(SESSION, known).apply()
            } catch (_: FirebaseException) {
                // Offline or rules not published: the next start tries again.
            }
        }
    }

    /** Marks this phone as disconnected. Never delays the sign-out by more than a second. */
    suspend fun close() {
        reporting?.cancel()
        val uid = user?.uid ?: return
        if (refused) return
        withTimeoutOrNull(1_000) {
            try {
                device(uid).set(
                    mapOf("uid" to uid, "online" to false, "lastSeenAt" to FieldValue.serverTimestamp()),
                    SetOptions.merge(),
                ).await()
            } catch (_: FirebaseFirestoreException) {
                // The sign-out goes on.
            }
        }
    }

    private fun device(uid: String): DocumentReference =
        FirebaseFirestore.getInstance().collection("devices").document("${uid}_$installId")

    private fun onUser(next: FirebaseUser?) {
        if (next?.uid == user?.uid) return
        listeners.forEach { it.remove() }
        listeners.clear()
        reporting?.cancel()
        user = next
        role = null
        connected = false
        refused = false
        if (next == null) return

        val db = FirebaseFirestore.getInstance()
        // The phone's own copy may be older than a reactivation: only the server decides.
        listeners += db.collection("blocked_users").document(next.uid)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, _ ->
                if (snapshot != null && snapshot.exists() && !snapshot.metadata.isFromCache) {
                    closeSession(R.string.access_turned_off)
                }
            }
        watchVersion()
        if (visibleActivities > 0) startReporting()
    }

    private fun startReporting() {
        val current = user ?: return
        if (refused || reporting?.isActive == true) return
        reporting = scope.launch {
            // Moving from one screen to the next must not write.
            delay(1_000)
            register(current)
            if (role == null) role = FirebaseService().getCurrentUserRole(current)
            var minutes = 0L
            while (report(current, minutes)) {
                delay(HEARTBEAT_MINUTES * 60_000)
                minutes = HEARTBEAT_MINUTES
            }
        }
    }

    private fun report(current: FirebaseUser, minutes: Long): Boolean {
        if (refused) return false
        val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val data = mutableMapOf<String, Any?>(
            "uid" to current.uid,
            "installId" to installId,
            "platform" to "android",
            "deviceName" to deviceName(Build.MANUFACTURER, Build.MODEL),
            "name" to current.displayName.orEmpty().take(100),
            "email" to current.email,
            "role" to (role ?: "none"),
            "online" to true,
            "lastSeenAt" to FieldValue.serverTimestamp(),
            "appVersion" to "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
            "minutesByDay" to mapOf(day to FieldValue.increment(minutes)),
        )
        if (!connected) data["connectedAt"] = FieldValue.serverTimestamp()
        connected = true
        // Not awaited: offline, the write waits for the network.
        device(current.uid).set(data, SetOptions.merge()).addOnFailureListener {
            if (user?.uid == current.uid) refused = true
        }
        return true
    }

    private fun closeSession(message: Int) {
        closedMessage = message
        FirebaseAuth.getInstance().signOut()
        if (visibleActivities > 0) showWelcome(message)
    }

    private fun showWelcome(message: Int) {
        closedMessage = null
        app.startActivity(
            Intent(app, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                .putExtra(EXTRA_MESSAGE, app.getString(message)),
        )
    }

    override fun onActivityStarted(activity: Activity) {
        visibleActivities++
        visible = activity
        watchVersion()
        if (versionRefused.value) {
            leaveWhenRefused(activity)
            return
        }
        // Turned off while the app was in the background, where no screen can be opened.
        closedMessage?.let(::showWelcome) ?: startReporting()
    }

    override fun onActivityStopped(activity: Activity) {
        visibleActivities--
        if (visible === activity) visible = null
        if (visibleActivities == 0) reporting?.cancel()
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
}

/** "samsung" + "SM-S918B" gives "Samsung SM-S918B"; the brand is not repeated. */
internal fun deviceName(manufacturer: String, model: String): String {
    val brand = manufacturer.trim().replaceFirstChar { it.uppercase() }
    val name = if (model.startsWith(brand, ignoreCase = true)) model else "$brand $model"
    return name.trim().ifBlank { "Android" }.take(100)
}
