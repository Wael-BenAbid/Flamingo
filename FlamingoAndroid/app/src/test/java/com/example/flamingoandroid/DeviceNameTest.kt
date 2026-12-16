package com.example.flamingoandroid

import com.example.flamingoandroid.data.firebase.deviceName
import org.junit.Assert.assertEquals
import org.junit.Test

class DeviceNameTest {
    @Test
    fun `brand is added once`() {
        assertEquals("Samsung SM-S918B", deviceName("samsung", "SM-S918B"))
        assertEquals("Nokia G21", deviceName("Nokia", "Nokia G21"))
    }

    @Test
    fun `an unknown phone still has a name`() {
        assertEquals("Android", deviceName("", " "))
    }
}
