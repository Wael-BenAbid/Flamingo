package com.example.flamingoandroid.presentation.activities

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.addCallback
import androidx.activity.compose.setContent
import com.example.flamingoandroid.MainActivity
import com.example.flamingoandroid.data.firebase.FirebaseService
import com.example.flamingoandroid.presentation.screens.kitchen.KitchenDashboardScreen
import com.example.flamingoandroid.presentation.theme.FlamingoTheme
import com.google.android.material.dialog.MaterialAlertDialogBuilder

class KitchenDashboardActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this) { confirmExit() }
        setContent {
            FlamingoTheme {
                KitchenDashboardScreen()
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
}
