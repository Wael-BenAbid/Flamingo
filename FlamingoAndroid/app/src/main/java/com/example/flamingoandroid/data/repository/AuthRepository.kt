package com.example.flamingoandroid.data.repository

import com.example.flamingoandroid.data.models.CreatedStaffAccount
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/**
 * AuthRepository — single source of truth for Firebase Authentication.
 *
 *  • Sign in / sign out
 *  • Role of the signed-in person (see AccessRepository)
 *  • Staff account creation via Identity Toolkit REST API
 */
class AuthRepository {

    // Initialisés à la première utilisation : permet d'appeler les helpers purs
    // (normalizeRole) dans des tests JVM sans runtime Android.
    private val auth by lazy { FirebaseAuth.getInstance() }

    companion object {
        /**
         * Normalise un rôle (ou une catégorie d'employé) vers les 5 rôles canoniques.
         * Miroir de normalizeRole() dans FlamingoWeb/src/context/AuthContext.tsx.
         * Les rôles inconnus sont renvoyés tels quels (normalisés).
         */
        fun normalizeRole(value: String?): String? {
            val s = value?.trim()?.lowercase(Locale.ROOT)
                ?.replace(Regex("[éèê]"), "e")
                ?.replace('à', 'a')
                ?.replace('ç', 'c')
                ?.replace(Regex("[\\s\\-]+"), "_")
                ?: return null
            if (s.isBlank()) return null
            return when (s) {
                "admin", "administrator", "administrateur"                  -> "admin"
                "responsable", "manager", "gerant"                          -> "responsable"
                "cuisinier", "cuisine", "cook", "kitchen",
                "chef_cuisinier", "chef_cuisine", "chef_de_cuisine"         -> "cuisinier"
                "barman", "bar", "barmaid", "bartender"                     -> "barman"
                "serveur", "server", "waiter",
                "chef_serveur", "securite", "nettoyage", "employee"         -> "serveur"
                else                                                        -> s
            }
        }
    }

    fun getCurrentUser(): FirebaseUser? = auth.currentUser

    // ── SIGN IN / OUT ──────────────────────────────────────────────────

    suspend fun signInWithEmailPassword(email: String, password: String) =
        runCatching { auth.signInWithEmailAndPassword(email.trim(), password).await() }

    suspend fun signInWithGoogle(idToken: String) = runCatching {
        val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
        auth.signInWithCredential(credential).await()
    }

    fun signOut() = auth.signOut()

    // ── ROLE ───────────────────────────────────────────────────────────

    /** Role given by the owner; null when there is none or when it could not be read. */
    suspend fun getCurrentUserRole(user: FirebaseUser?): String? =
        user?.let { (AccessRepository().getAccess(it.uid) as? Access.Granted)?.role }

    // ── STAFF ACCOUNT CREATION ─────────────────────────────────────────

    suspend fun createStaffAuthAccount(
        email: String,
        password: String,
        category: String?
    ): Result<CreatedStaffAccount> = withContext(Dispatchers.IO) {
        runCatching {
            val trimEmail    = email.trim()
            val trimPassword = password.trim()
            require(trimEmail.isNotBlank())          { "L'adresse e-mail est obligatoire." }
            require(trimPassword.length >= 6)        { "Le mot de passe doit contenir au moins 6 caractères." }

            val apiKey = FirebaseApp.getInstance().options.apiKey?.trim().orEmpty()
            require(apiKey.isNotBlank())             { "Clé API Firebase introuvable." }

            val conn = (URL("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$apiKey")
                .openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doInput  = true; doOutput = true
                connectTimeout = 15_000; readTimeout = 15_000
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }

            try {
                conn.outputStream.use { out ->
                    out.write(
                        JSONObject()
                            .put("email", trimEmail)
                            .put("password", trimPassword)
                            .put("returnSecureToken", true)
                            .toString()
                            .toByteArray(Charsets.UTF_8)
                    )
                }

                val code = conn.responseCode
                val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader(Charsets.UTF_8)?.readText().orEmpty()

                check(code in 200..299) {
                    val msg = try {
                        JSONObject(body).optJSONObject("error")?.optString("message")
                    } catch (_: Exception) { null }
                    mapAuthError(msg) ?: "Impossible de créer le compte Auth."
                }

                val uid = JSONObject(body).optString("localId").trim()
                check(uid.isNotBlank()) { "UID manquant dans la réponse Firebase." }

                CreatedStaffAccount(
                    uid      = uid,
                    email    = trimEmail,
                    password = trimPassword,
                    role     = resolveRoleFromCategory(category)
                )
            } finally {
                conn.disconnect()
            }
        }
    }

    // ── HELPERS ───────────────────────────────────────────────────────

    private fun resolveRoleFromCategory(category: String?): String =
        normalizeRole(category) ?: "serveur"

    private fun mapAuthError(msg: String?): String? = when (msg?.trim()) {
        "EMAIL_EXISTS"             -> "Cette adresse e-mail est déjà utilisée."
        "INVALID_EMAIL"            -> "Adresse e-mail invalide."
        "WEAK_PASSWORD"            -> "Le mot de passe est trop faible (6 caractères minimum)."
        "OPERATION_NOT_ALLOWED"    -> "Connexion e-mail/mot de passe désactivée dans Firebase."
        "TOO_MANY_ATTEMPTS_TRY_LATER" -> "Trop de tentatives, réessayez plus tard."
        else                       -> msg?.takeIf { it.isNotBlank() }
    }
}
