package com.example.flamingoandroid.presentation.access

import android.content.Context
import android.content.Intent
import com.example.flamingoandroid.presentation.activities.HomeActivity
import com.example.flamingoandroid.presentation.activities.KitchenDashboardActivity
import com.example.flamingoandroid.presentation.activities.TableOrderingActivity
import com.google.firebase.auth.FirebaseUser

/** First screen of a role, both after a sign-in and when the app is opened again. */
fun roleHomeIntent(context: Context, role: String, user: FirebaseUser?): Intent =
    when (StaffAccess.normalize(role)) {
        StaffAccess.ROLE_SERVEUR -> Intent(context, TableOrderingActivity::class.java)
            .putExtra(TableOrderingActivity.EXTRA_SERVER_ID, user?.uid.orEmpty())
            .putExtra(
                TableOrderingActivity.EXTRA_SERVER_NAME,
                user?.displayName?.takeIf { it.isNotBlank() } ?: user?.email?.substringBefore("@") ?: "Serveur",
            )
        StaffAccess.ROLE_CUISINIER -> Intent(context, KitchenDashboardActivity::class.java)
        else -> Intent(context, HomeActivity::class.java)
    }
