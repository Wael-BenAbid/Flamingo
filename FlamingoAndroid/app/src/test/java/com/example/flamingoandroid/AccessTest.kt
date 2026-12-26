package com.example.flamingoandroid

import com.example.flamingoandroid.data.repository.Access
import org.junit.Assert.assertEquals
import org.junit.Test

class AccessTest {
    @Test
    fun ownerAndAdministratorsWinOverTheStaffRecord() {
        assertEquals(Access.Granted("admin", isOwner = true), Access.of(true, false, "serveur", true))
        assertEquals(Access.Granted("admin"), Access.of(false, true, "serveur", true))
    }

    @Test
    fun staffGetTheRoleOfTheirRecord() =
        assertEquals(Access.Granted("cuisinier"), Access.of(false, false, "cuisine", true))

    @Test
    fun nobodyBecomesAdministratorByDefault() {
        assertEquals(Access.NoRole, Access.of(false, false, null, true))
        assertEquals(Access.NoRole, Access.of(false, false, "none", true))
        assertEquals(Access.Unknown, Access.of(false, false, null, false))
    }
}
