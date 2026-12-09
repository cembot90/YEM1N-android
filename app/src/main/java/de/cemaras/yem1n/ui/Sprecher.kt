package de.cemaras.yem1n.ui

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * Liest Fragen und Lob mit der Sprachausgabe des Geräts vor. Fehlt die deutsche Stimme oder
 * lässt sich die Sprachausgabe nicht starten, bleibt die App einfach still.
 */
class Sprecher(kontext: Context) {
    /** Die natürliche Stimme (Piper), wenn sie geladen ist. Sonst spricht die Stimme des Geräts. */
    val natuerlich = NatuerlicheStimme(kontext)

    private var tts: TextToSpeech? = null
    private var bereit = false
    private var wartend: Pair<String, Boolean>? = null

    /** Ausgeschaltet bleibt die App still (Einstellung der Eltern). */
    var an: Boolean = true

    init {
        tts = try {
            TextToSpeech(kontext.applicationContext) { status ->
                val t = tts
                if (status == TextToSpeech.SUCCESS && t != null) {
                    val r = t.setLanguage(Locale.GERMANY)
                    bereit = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
                    val w = wartend
                    wartend = null
                    if (bereit && w != null) sprichMitGeraet(w.first, w.second)
                }
            }
        } catch (e: Exception) {
            null
        }
    }

    /** [froh] klingt etwas höher und lebhafter, zum Beispiel beim Loben. */
    fun sprich(text: String, froh: Boolean = false, sprache: String = "de") {
        if (!an || text.isBlank()) return
        val gestartet = natuerlich.sprich(text, sprache, if (froh) 1.0f else 0.92f) { sprichMitGeraet(text, froh, sprache) }
        if (!gestartet) sprichMitGeraet(text, froh, sprache)
    }

    /** Probehören aus den Einstellungen, auch wenn das Vorlesen sonst aus ist. */
    fun probe(text: String, sprache: String) {
        val gestartet = natuerlich.sprich(text, sprache, 0.92f) { }
        if (!gestartet && sprache == "de") {
            val vorher = an
            an = true
            sprichMitGeraet(text, false)
            an = vorher
        }
    }

    /** Diktat: langsam und deutlich, auch wenn das Vorlesen in den Einstellungen aus ist. Ohne Ton geht ein Diktat nicht. */
    fun diktat(text: String) {
        if (text.isBlank()) return
        stopp()
        val geraet = {
            val vorher = an
            an = true
            sprichMitGeraet(text, false, langsam = true)
            an = vorher
        }
        val gestartet = natuerlich.sprich(text, "de", 0.8f) { geraet() }
        if (!gestartet) geraet()
    }

    private fun sprichMitGeraet(text: String, froh: Boolean, sprache: String = "de", langsam: Boolean = false) {
        if (!an) return
        val t = tts ?: return
        if (!bereit) {
            wartend = text to froh
            return
        }
        try {
            // Fremdsprachen mit der passenden Gerätestimme, Deutsch bleibt Standard
            t.language = java.util.Locale.forLanguageTag(when (sprache) { "en" -> "en-GB"; "tr" -> "tr-TR"; "it" -> "it-IT"; else -> "de-DE" })
            t.setSpeechRate(if (langsam) 0.75f else if (froh) 1.0f else 0.9f)
            t.setPitch(if (froh) 1.15f else 1.05f)
            t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "yem1n")
        } catch (e: Exception) {
            // Die Sprachausgabe ist nicht erreichbar: still bleiben.
        }
    }

    fun stopp() {
        wartend = null
        natuerlich.stopp()
        try {
            tts?.stop()
        } catch (e: Exception) {
            // nichts zu tun
        }
    }

    fun schliessen() {
        stopp()
        natuerlich.schliessen()
        try {
            tts?.shutdown()
        } catch (e: Exception) {
            // nichts zu tun
        }
        tts = null
        bereit = false
    }
}
