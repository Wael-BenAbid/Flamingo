package com.example.flamingoandroid.presentation.activities

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import com.example.flamingoandroid.presentation.theme.FlamingoTheme
import com.example.flamingoandroid.presentation.screens.payment.PaymentScreen
import com.example.flamingoandroid.presentation.viewmodels.PaymentViewModel

class PaymentActivity : AppCompatActivity() {

    private val viewModel: PaymentViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            FlamingoTheme {
                PaymentScreen(viewModel = viewModel, onBack = { finish() })
            }
        }
    }
}
