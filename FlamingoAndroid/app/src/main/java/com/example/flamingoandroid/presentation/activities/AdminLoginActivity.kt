package com.example.flamingoandroid.presentation.activities

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.R
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.databinding.ActivityAdminLoginBinding
import com.example.flamingoandroid.data.repository.Access
import com.example.flamingoandroid.presentation.access.roleHomeIntent
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.SignInButton
import com.google.android.gms.common.api.ApiException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

class AdminLoginActivity : AppCompatActivity() {

    private lateinit var binding: ActivityAdminLoginBinding
    private val firebaseService = FirebaseService()
    private lateinit var googleSignInClient: GoogleSignInClient

    private val signInLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode != Activity.RESULT_OK || result.data == null) {
                setLoading(false)
                setStatus(getString(R.string.admin_login_cancelled), false)
                return@registerForActivityResult
            }

            handleSignInResult(result.data!!)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityAdminLoginBinding.inflate(layoutInflater)
        setContentView(binding.root)

        configureGoogleSignInClient()
        configureGoogleButton()

        binding.btnEmailSignIn.setOnClickListener {
            startEmailPasswordSignIn()
        }

        binding.btnGoogleSignIn.setOnClickListener {
            startGoogleSignIn()
        }

        checkExistingAdminSession()
    }

    private fun configureGoogleSignInClient() {
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(getString(R.string.default_web_client_id))
            .requestEmail()
            .build()

        googleSignInClient = GoogleSignIn.getClient(this, gso)
    }

    private fun configureGoogleButton() {
        binding.btnGoogleSignIn.setSize(SignInButton.SIZE_WIDE)
        binding.btnGoogleSignIn.setColorScheme(SignInButton.COLOR_LIGHT)
    }

    private fun clearFieldErrors() {
        binding.tilEmail.error = null
        binding.tilPassword.error = null
    }

    /** Opens the first screen of the role, or asks the owner for one. */
    private suspend fun enter(user: FirebaseUser) {
        val access = withTimeoutOrNull(10_000L) { firebaseService.getAccess(user) }
        // The owner may have closed the session meanwhile.
        if (firebaseService.getCurrentUser() == null) {
            setLoading(false)
            return
        }
        when (access) {
            is Access.Granted -> {
                setStatus(getString(R.string.admin_login_success), false)
                startActivity(roleHomeIntent(this, access.role, user))
                finish()
            }
            Access.NoRole -> {
                val sent = firebaseService.requestAccess(user)
                firebaseService.signOut()
                googleSignInClient.signOut()
                setLoading(false)
                setStatus(getString(if (sent) R.string.access_requested else R.string.admin_login_not_authorized), !sent)
            }
            Access.Unknown, null -> {
                // Réseau — ne pas déconnecter, laisser réessayer
                setLoading(false)
                setStatus(getString(R.string.access_unknown), true)
            }
        }
    }

    private fun checkExistingAdminSession() {
        val currentUser = firebaseService.getCurrentUser() ?: run {
            setStatus(getString(R.string.admin_login_ready), false)
            return
        }

        setLoading(true)
        setStatus(getString(R.string.admin_login_checking), false)

        lifecycleScope.launch { enter(currentUser) }
    }

    private fun startEmailPasswordSignIn() {
        clearFieldErrors()

        val email = binding.etEmail.text?.toString()?.trim().orEmpty()
        val password = binding.etPassword.text?.toString().orEmpty()
        var hasValidationError = false

        if (email.isBlank()) {
            binding.tilEmail.error = getString(R.string.admin_login_email_required)
            hasValidationError = true
        }

        if (password.isBlank()) {
            binding.tilPassword.error = getString(R.string.admin_login_password_required)
            hasValidationError = true
        }

        if (hasValidationError) {
            setStatus(getString(R.string.admin_login_fill_credentials), true)
            return
        }

        setLoading(true)
        setStatus(getString(R.string.admin_login_email_prompt), false)

        lifecycleScope.launch {
            val authResult = withContext(Dispatchers.IO) {
                firebaseService.signInWithEmailPassword(email, password)
            }

            val user = authResult.getOrNull()?.user
            if (user != null) {
                enter(user)
            } else {
                setLoading(false)
                setStatus(
                    getFriendlyAuthError(authResult.exceptionOrNull()),
                    true
                )
            }
        }
    }

    private fun startGoogleSignIn() {
        clearFieldErrors()
        setLoading(true)
        setStatus(getString(R.string.admin_login_google_prompt), false)
        googleSignInClient.revokeAccess().addOnCompleteListener {
            googleSignInClient.signOut().addOnCompleteListener {
                signInLauncher.launch(googleSignInClient.signInIntent)
            }
        }
    }

    private fun handleSignInResult(data: Intent) {
        val task = GoogleSignIn.getSignedInAccountFromIntent(data)
        try {
            val account = task.getResult(ApiException::class.java)
            val idToken = account?.idToken

            if (idToken.isNullOrBlank()) {
                setLoading(false)
                setStatus(getString(R.string.admin_login_missing_token), true)
                return
            }

            lifecycleScope.launch {
                val authResult = withContext(Dispatchers.IO) {
                    firebaseService.signInWithGoogle(idToken)
                }

                val user = authResult.getOrNull()?.user
                if (user != null) {
                    enter(user)
                } else {
                    setLoading(false)
                    setStatus(
                        getFriendlyAuthError(authResult.exceptionOrNull()),
                        true
                    )
                }
            }
        } catch (e: ApiException) {
            setLoading(false)
            setStatus(
                getString(R.string.admin_login_failed_with_code, e.statusCode),
                true
            )
        } catch (e: Exception) {
            setLoading(false)
            setStatus(e.localizedMessage ?: getString(R.string.admin_login_failed), true)
        }
    }

    private fun getFriendlyAuthError(exception: Throwable?): String {
        return when (exception) {
            is FirebaseAuthInvalidCredentialsException,
            is FirebaseAuthInvalidUserException -> getString(R.string.admin_login_invalid_credentials)
            else -> exception?.localizedMessage ?: getString(R.string.admin_login_failed)
        }
    }

    private fun setLoading(isLoading: Boolean) {
        binding.pbLoading.visibility = if (isLoading) View.VISIBLE else View.GONE
        binding.etEmail.isEnabled = !isLoading
        binding.etPassword.isEnabled = !isLoading
        binding.btnEmailSignIn.isEnabled = !isLoading
        binding.btnGoogleSignIn.isEnabled = !isLoading
    }

    private fun setStatus(message: String, isError: Boolean) {
        binding.tvStatus.text = message
        binding.tvStatus.setTextColor(
            ContextCompat.getColor(
                this,
                if (isError) R.color.error else R.color.success
            )
        )
    }
}
