package com.example.flamingoandroid.presentation.activities

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.compose.setContent
import com.example.flamingoandroid.MainActivity
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.presentation.screens.menu.TableOrderingActivityContent
import com.example.flamingoandroid.presentation.theme.FlamingoTheme
import com.google.android.material.dialog.MaterialAlertDialogBuilder

class TableOrderingActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this) { confirmExit() }

        val serverId = intent.getStringExtra(EXTRA_SERVER_ID).orEmpty()
        val serverName = intent.getStringExtra(EXTRA_SERVER_NAME).orEmpty().ifBlank { "Serveur" }

        setContent {
            FlamingoTheme(darkTheme = false) {
                TableOrderingActivityContent(
                    serverId = serverId,
                    serverName = serverName,
                    onExit = { confirmExit() },
                )
            }
        }
    }

    private fun confirmExit() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Quitter ?")
            .setMessage("Voulez-vous vraiment quitter Flamingo ?")
            .setPositiveButton("Quitter") { _, _ -> finish() }
            .setNegativeButton("Rester", null)
            .setNeutralButton("Se déconnecter") { _, _ ->
                FirebaseService().signOut()
                startActivity(Intent(this, MainActivity::class.java))
                finish()
            }
            .show()
    }

    companion object {
        const val EXTRA_SERVER_ID = "extra_server_id"
        const val EXTRA_SERVER_NAME = "extra_server_name"
    }
}
