package de.cemaras.yem1n.logik

/**
 * Diktat: Die App liest ein Wort vor, das Kind tippt es, ohne es zu sehen (Aufgabenart "diktat").
 * In `antwort` steht das Wort, in `rechnung` darf ein Satz mit dem Wort stehen. Der Satz wird nur
 * gesprochen und nie gezeigt. Reines Kotlin, gleiche Regeln wie `Diktat` in `VorleseText.swift` bei iOS.
 */
object Diktat {
    const val ART = "diktat"

    /** Erst das Wort, dann der Satz dazu, dann noch einmal das Wort. So diktiert auch die Lehrerin. */
    fun sprechtext(wort: String, satz: String): String {
        val w = VorleseText.gesprochen(wort)
        val s = VorleseText.gesprochen(satz)
        if (w.isEmpty()) return ""
        if (s.isEmpty()) return "$w."
        val ende = if (s.last() in ".!?") "" else "."
        return "$w. $s$ende $w."
    }
}
