package com.example.flamingoandroid.printing

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CompletableFuture

class NetworkPrinterTest {
    private val ticket = "Cabane 5\n2 x Pizza\n".toByteArray()

    /** Fake printer: answers DLE EOT 2 and 4 with the given bytes, or stays silent. Returns the ticket received. */
    private fun printer(cover: Int?, paper: Int?, test: (Int) -> Unit): ByteArray {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            val received = CompletableFuture.supplyAsync {
                server.accept().use { client ->
                    val input = client.getInputStream()
                    val out = ByteArrayOutputStream()
                    while (true) {
                        val byte = try { input.read() } catch (_: java.io.IOException) { -1 }
                        if (byte < 0) break
                        if (byte != 0x10) { out.write(byte); continue }
                        input.read()
                        (if (input.read() == 2) cover else paper)?.let { client.getOutputStream().write(it) }
                    }
                    out.toByteArray()
                }
            }
            test(server.localPort)
            return received.get()
        }
    }

    @Test
    fun readyPrinterReceivesTheWholeTicket() =
        assertArrayEquals(ticket, printer(0x12, 0x12) { NetworkPrinter.send("127.0.0.1", ticket, it) })

    @Test
    fun printerWithoutStatusStillPrints() =
        assertArrayEquals(ticket, printer(null, null) { NetworkPrinter.send("127.0.0.1", ticket, it) })

    @Test
    fun nothingIsSentWithoutPaperOrWithTheCoverOpen() {
        mapOf((0x32 to 0x72) to "Plus de papier", (0x16 to 0x12) to "Capot de l'imprimante ouvert").forEach { (state, message) ->
            val received = printer(state.first, state.second) { port ->
                val error = assertThrows(NetworkPrinter.NotReady::class.java) { NetworkPrinter.send("127.0.0.1", ticket, port) }
                assertEquals(message, error.message)
            }
            assertEquals(0, received.size)
        }
    }

    @Test
    fun printerOffIsReported() {
        val free = ServerSocket(0).use { it.localPort }
        assertThrows(NetworkPrinter.NotReady::class.java) { NetworkPrinter.send("127.0.0.1", ticket, free) }
    }

    @Test
    fun addressIsChecked() {
        assertTrue(NetworkPrinter.isAddress("192.168.1.50"))
        listOf("", "192.168.1", "192.168.1.300", "imprimante", "1.2.3.4.5").forEach { assertFalse(it, NetworkPrinter.isAddress(it)) }
    }
}
