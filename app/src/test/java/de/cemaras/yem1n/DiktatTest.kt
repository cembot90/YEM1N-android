package de.cemaras.yem1n

import de.cemaras.yem1n.daten.Aufgabe
import de.cemaras.yem1n.daten.PaketLeser
import de.cemaras.yem1n.logik.Diktat
import de.cemaras.yem1n.logik.Pruefer
import de.cemaras.yem1n.logik.VorleseText
import de.cemaras.yem1n.logik.ZweiterVersuch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DiktatTest {
    @Test
    fun wortSatzWort() {
        assertEquals("der Gruß. Ich schicke dir einen Gruß. der Gruß.", Diktat.sprechtext("der Gruß", "Ich schicke dir einen Gruß."))
        assertEquals("beißt. Der Hund beißt nicht. beißt.", Diktat.sprechtext("beißt", "Der Hund beißt nicht"))
        assertEquals("Floß. Wo ist das Floß? Floß.", Diktat.sprechtext("Floß", "Wo ist das Floß?"))
    }

    @Test
    fun ohneSatzNurDasWort() {
        assertEquals("zehn.", Diktat.sprechtext("zehn", ""))
        assertEquals("", Diktat.sprechtext("", "Ein Satz."))
    }

    @Test
    fun diktatHatKeinenNormalenLautsprecher() {
        assertFalse(VorleseText.vorlesbar(Diktat.ART))
    }

    @Test
    fun zweiterVersuchIstErlaubt() {
        assertTrue(ZweiterVersuch.erlaubt(Diktat.ART, 0, probe = false))
    }

    @Test
    fun geprueftWirdWieBeiText() {
        val json = """{"klasse":"Klasse 3","fach":"Deutsch","arbeit":"Diktat","uebungen":[{"titel":"Wörter","aufgaben":[
            {"art":"diktat","frage":"Hör zu und schreibe.","rechnung":"Ich schicke dir einen Gruß.","antwort":"der Gruß"}]}]}"""
        val a: Aufgabe = PaketLeser.lese(json).arbeit!!.uebungen[0].aufgaben[0]
        assertTrue(a.istDiktat)
        assertEquals(true, Pruefer.pruefe(a, " der  Gruß "))
        assertEquals(false, Pruefer.pruefe(a, "der gruß"))
        assertEquals(false, Pruefer.pruefe(a, "der Gruss"))
    }
}
