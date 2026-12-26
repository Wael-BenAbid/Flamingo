package com.example.flamingoandroid.printing

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.io.IOException
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.SocketTimeoutException

/** ESC/POS receipt printer on the local network (Wi-Fi or cable). Blocking: call it off the main thread. */
object NetworkPrinter {
    const val PORT = 9100

    /** The message is shown to the staff. */
    class NotReady(message: String) : IOException(message)

    fun isAddress(text: String): Boolean {
        val parts = text.split(".")
        return parts.size == 4 && parts.all { part -> part.length in 1..3 && part.all(Char::isDigit) && part.toInt() <= 255 }
    }

    fun send(host: String, data: ByteArray, port: Int = PORT) {
        Socket().use { socket ->
            try {
                socket.connect(InetSocketAddress(host, port), 3_000)
            } catch (e: IOException) {
                throw NotReady("Imprimante injoignable")
            }
            // Without this, a printer without paper accepts the ticket and loses it.
            // Printers that do not answer are assumed ready.
            val cover = status(socket, 2)
            if (cover != null && cover and 0x04 != 0) throw NotReady("Capot de l'imprimante ouvert")
            val paper = status(socket, 4)
            if (paper != null && paper and 0x60 != 0) throw NotReady("Plus de papier")
            if (cover != null && cover and 0x40 != 0) throw NotReady("Imprimante en erreur")

            socket.getOutputStream().apply { write(data); flush() }
            // Closing at once makes some printers drop the end of the ticket.
            socket.shutdownOutput()
            try {
                while (socket.getInputStream().read() >= 0) Unit
            } catch (_: SocketTimeoutException) {
            }
        }
    }

    /** Real-time status request (DLE EOT n). Null when the printer does not support it. */
    private fun status(socket: Socket, n: Int): Int? {
        socket.soTimeout = 600
        socket.getOutputStream().apply { write(byteArrayOf(0x10, 0x04, n.toByte())); flush() }
        val answer = try {
            socket.getInputStream().read()
        } catch (_: SocketTimeoutException) {
            return null
        }
        return answer.takeIf { it >= 0 && it and 0x93 == 0x12 }
    }

    /** Addresses of the devices that accept tickets on the same network. */
    suspend fun search(port: Int = PORT): List<String> = coroutineScope {
        localAddresses().flatMap { own ->
            val network = own.substringBeforeLast('.')
            (1..254).map { "$network.$it" }.filter { it != own }
        }.distinct().map { host -> probe(this, host, port) }.awaitAll().filterNotNull()
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    private val searching = Dispatchers.IO.limitedParallelism(48)

    private fun probe(scope: CoroutineScope, host: String, port: Int) = scope.async(searching) {
        try {
            Socket().use { it.connect(InetSocketAddress(host, port), 500) }
            host
        } catch (_: IOException) {
            null
        }
    }

    private fun localAddresses(): List<String> =
        NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
            .filter { it.isUp && !it.isLoopback }
            .flatMap { it.inetAddresses.toList() }
            .filter { it is Inet4Address && it.isSiteLocalAddress }
            .mapNotNull { it.hostAddress }
}
