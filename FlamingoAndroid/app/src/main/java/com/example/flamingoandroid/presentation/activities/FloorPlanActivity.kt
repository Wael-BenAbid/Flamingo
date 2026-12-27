package com.example.flamingoandroid.presentation.activities

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.compose.setContent
import com.example.flamingoandroid.presentation.screens.tables.FloorPlanScreen
import com.example.flamingoandroid.presentation.theme.FlamingoTheme

/** Floor plan editor, opened from "Menus & tables" by admins. */
class FloorPlanActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            FlamingoTheme { FloorPlanScreen(onBack = ::finish) }
        }
    }
}
