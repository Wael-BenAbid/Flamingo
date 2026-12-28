package com.example.flamingoandroid.data.repository

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.util.Log
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.scan
import kotlinx.coroutines.flow.stateIn

/**
 * Photos chosen on the website for the menu and the stock (collection `photos`, small JPEG squares).
 * Shared by all screens; without a photo they keep their icon.
 */
object PhotoRepository {
    fun menuKey(itemId: String) = "menu_$itemId"
    fun stockKey(productId: String) = "stock_$productId"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private val changes = callbackFlow {
        val listener = FirebaseFirestore.getInstance().collection("photos").addSnapshotListener { snapshot, error ->
            if (error != null) close(error) else if (snapshot != null) trySend(snapshot.documentChanges)
        }
        awaitClose { listener.remove() }
    }

    /** Followed while a screen shows them, and a little longer to go from one page to the next. */
    val photos: StateFlow<Map<String, Bitmap>> = changes
        .scan(emptyMap<String, Bitmap>()) { known, changed ->
            known.toMutableMap().apply {
                changed.forEach { change ->
                    val photo = if (change.type == DocumentChange.Type.REMOVED) null else decode(change.document.getString("data"))
                    if (photo == null) remove(change.document.id) else put(change.document.id, photo)
                }
            }
        }
        .catch { Log.w("PhotoRepository", "Photos not read", it) }
        .stateIn(scope, SharingStarted.WhileSubscribed(60_000), emptyMap())

    private fun decode(data: String?): Bitmap? = try {
        val bytes = Base64.decode(data.orEmpty().substringAfter(','), Base64.DEFAULT)
        // Half the memory, and no visible difference at this size.
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 })
    } catch (_: IllegalArgumentException) {
        null
    }
}
