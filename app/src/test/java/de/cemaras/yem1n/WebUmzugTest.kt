package de.cemaras.yem1n

import de.cemaras.yem1n.logik.FehlerEintrag
import de.cemaras.yem1n.logik.Fortschritt
import de.cemaras.yem1n.logik.Haustier
import de.cemaras.yem1n.logik.UebungsStand
import de.cemaras.yem1n.logik.WebUmzug
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WebUmzugTest {
    private val stand = Fortschritt(
        eintraege = mapOf("Klasse 3|Mathe|Arbeit 1#Einmaleins" to UebungsStand(9, 3, 4)),
        fehler = mapOf("Klasse 3|Mathe|Arbeit 1#Einmaleins#4" to FehlerEintrag(20000, 1)),
        muenzen = 312, tage = listOf(1, 2), name = "Yemin", haustier = Haustier(name = "Mia", xp = 88),
        familiencode = "GEHEIM1", klassencode = "GEHEIM2", klassenAdmin = mapOf("K" to "GEHEIM3"), offeneErgebnisse = listOf("GEHEIM4"),
    )

    @Test
    fun nimmtDenFortschrittMitAberNichtsGeheimes() {
        val text = WebUmzug.text(stand, "abc123", 5, listOf("""{"arbeit":"Eigene"}""", "kaputt"), null)
        assertFalse(text.contains("GEHEIM"))
        val o = Json.parseToJsonElement(text).jsonObject
        assertEquals("yem1n-umzug", o["art"]!!.jsonPrimitive.content)
        assertEquals(1, o["arbeiten"]!!.jsonArray.size)
        val f = o["fortschritt"]!!.jsonObject
        assertEquals("312", f["muenzen"]!!.jsonPrimitive.content)
        assertEquals("88", f["haustier"]!!.jsonObject["xp"]!!.jsonPrimitive.content)
        assertTrue(f["fehler"]!!.jsonObject.containsKey("Klasse 3|Mathe|Arbeit 1#Einmaleins#4"))
    }

    @Test
    fun kurzfassungZumVergleichen() {
        assertEquals("312 Münzen, 3 Sterne, 2 Lerntage, 1 Fehler im Fehlerheft, Mia mit 88 Punkten", WebUmzug.kurz(stand))
    }
}
