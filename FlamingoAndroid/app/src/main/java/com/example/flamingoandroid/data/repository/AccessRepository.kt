package com.example.flamingoandroid.data.repository

import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await

/** What the owner decided for an account. */
sealed interface Access {
    val isOwner: Boolean get() = false

    data class Granted(val role: String, override val isOwner: Boolean = false) : Access

    /** The owner gave no role yet. */
    data object NoRole : Access

    /** The server was not reached: the person may still have a role. */
    data object Unknown : Access

    companion object {
        fun of(isOwner: Boolean, isAdmin: Boolean, workerRole: String?, reached: Boolean): Access {
            val role = AuthRepository.normalizeRole(workerRole)
            return when {
                isOwner -> Granted("admin", isOwner = true)
                isAdmin -> Granted("admin")
                role != null && role != "none" -> Granted(role)
                reached -> NoRole
                else -> Unknown
            }
        }
    }
}

/**
 * Who may enter, and as what. Nobody is known by e-mail address: the owner has an
 * owners/{uid} document, administrators admin/{uid}, the others a role in workers/{uid}.
 * Same rules as FlamingoWeb/src/lib/access.ts and firestore.rules.
 */
class AccessRepository {
    // On first use, so that plain JVM tests can create the classes that hold this one.
    private val db by lazy { FirebaseFirestore.getInstance() }

    suspend fun getAccess(uid: String): Access = coroutineScope {
        var reached = true
        suspend fun read(collection: String): DocumentSnapshot? = try {
            db.collection(collection).document(uid).get().await()
        } catch (e: FirebaseFirestoreException) {
            // A refusal is an answer; anything else means the server was not reached.
            if (e.code != FirebaseFirestoreException.Code.PERMISSION_DENIED) reached = false
            null
        }
        val owner = async { read("owners") }
        val admin = async { read("admin") }
        val worker = async { read("workers") }
        val isOwner = owner.await()?.exists() == true
        val isAdmin = admin.await()?.exists() == true
        val role = worker.await()?.getString("role")
        Access.of(isOwner, isAdmin, role, reached)
    }

    /** Tells the owner, on the web "Tracking" page, that this person would like to enter. */
    suspend fun requestAccess(user: FirebaseUser): Boolean = try {
        val claims = user.getIdToken(false).await().claims
        db.collection("access_requests").document(user.uid).set(
            mapOf(
                "uid" to user.uid,
                "name" to user.displayName.orEmpty().take(100),
                "email" to claims["email"],
                "emailVerified" to (claims["email_verified"] ?: false),
                "platform" to "android",
                "requestedAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
        true
    } catch (_: FirebaseException) {
        false
    }
}
