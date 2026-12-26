package com.example.flamingoandroid

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import com.example.flamingoandroid.databinding.ActivityMainBinding
import com.example.flamingoandroid.data.firebase.DeviceSession
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.presentation.activities.AdminLoginActivity
import com.example.flamingoandroid.data.repository.Access
import com.example.flamingoandroid.presentation.access.roleHomeIntent
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val firebaseService = FirebaseService()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnAdminLogin.setOnClickListener {
            val intent = Intent(this, AdminLoginActivity::class.java)
            startActivity(intent)
        }

        lifecycleScope.launch {
            DeviceSession.versionRefused.collect { refused ->
                binding.btnAdminLogin.isVisible = !refused
                binding.tvMainStatus.isVisible = !refused
                binding.tvVersionRefused.isVisible = refused
                binding.tvVersionRefused.text = getString(R.string.version_refused, BuildConfig.VERSION_NAME)
                if (!refused) checkExistingAdminSession()
            }
        }
    }

    private fun checkExistingAdminSession() {
        val currentUser = firebaseService.getCurrentUser() ?: run {
            binding.tvMainStatus.text = intent.getStringExtra(DeviceSession.EXTRA_MESSAGE)
                ?: getString(R.string.main_status_ready)
            binding.btnAdminLogin.isEnabled = true
            return
        }

        binding.tvMainStatus.text = getString(R.string.main_status_checking)
        binding.btnAdminLogin.isEnabled = false

        lifecycleScope.launch {
            DeviceSession.register(currentUser)
            // Timeout 10s — évite le blocage infini si Firestore est injoignable
            val access = withTimeoutOrNull(10_000L) { firebaseService.getAccess(currentUser) }
            if (DeviceSession.versionRefused.value) return@launch
            // The owner may have closed the session meanwhile.
            if (firebaseService.getCurrentUser() == null) {
                binding.btnAdminLogin.isEnabled = true
                binding.tvMainStatus.text = getString(R.string.main_status_ready)
                return@launch
            }

            when (access) {
                is Access.Granted -> {
                    startActivity(roleHomeIntent(this@MainActivity, access.role, currentUser))
                    finish()
                }
                Access.NoRole -> {
                    val sent = firebaseService.requestAccess(currentUser)
                    firebaseService.signOut()
                    binding.btnAdminLogin.isEnabled = true
                    binding.tvMainStatus.text =
                        getString(if (sent) R.string.access_requested else R.string.admin_login_not_authorized)
                }
                Access.Unknown, null -> {
                    // Réseau — ne pas déconnecter, laisser réessayer
                    binding.btnAdminLogin.isEnabled = true
                    binding.tvMainStatus.text = getString(R.string.access_unknown)
                }
            }
        }
    }
}
