package de.cemaras.yem1n.logik

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Umzug in die Web-App: der Fortschritt dieses Geräts als Datei, die die Web-App einliest.
 * Es wird nur gelesen, auf dem Gerät ändert sich nichts. Codes, Schlüssel und offene Anfragen kommen nicht hinein.
 */
object WebUmzug {
    const val DATEI_QUELLE = "web-umzug.txt"
    const val DATEINAME = "yem1n-umzug-android.json"

    private val json = Json { encodeDefaults = true }

    /** Nur diese Teile braucht die Web-App. Eine Liste mit Erlaubtem, damit nichts Geheimes durchrutscht. */
    private val teile = setOf(
        "eintraege", "fehler", "muenzen", "tage", "name", "tagesziel", "versteckt", "rosa", "runden", "familienBelohnung",
        "belohnungWoche", "vorschulStufe", "vorschulSprache", "vorschulEnglisch", "vorschulTuerkisch", "vorlesen", "autoVorlesen",
        "bestwerte", "spieleErlaubt", "spieleProTag", "spielTon", "spielHaptik", "sparmodus", "haustier", "vorschulAn", "sprachenAn",
        "euleEinfuehrung", "lernSprachen", "wortStand", "sprachVerlauf", "bundesland", "lernKlasse",
    )

    /** [quelle] ist eine zufällige Kennung dieses Geräts, an ihr erkennt die Web-App eine neuere Datei desselben Geräts. */
    fun text(f: Fortschritt, quelle: String, erstellt: Long, pakete: List<String>, themen: String?): String {
        val alles = json.encodeToJsonElement(Fortschritt.serializer(), f) as JsonObject
        return JsonObject(
            mapOf(
                "art" to JsonPrimitive("yem1n-umzug"),
                "version" to JsonPrimitive(1),
                "app" to JsonPrimitive("android"),
                "quelle" to JsonPrimitive(quelle),
                "erstellt" to JsonPrimitive(erstellt),
                "fortschritt" to JsonObject(alles.filterKeys { it in teile }),
                "arbeiten" to JsonArray(pakete.mapNotNull { lies(it) as? JsonObject }),
                "themen" to (themen?.let(::lies)?.takeIf { it is JsonArray || it is JsonObject } ?: JsonArray(emptyList())),
            ),
        ).toString()
    }

    private fun lies(text: String): JsonElement? = try { json.parseToJsonElement(text) } catch (e: Exception) { null }

    /** Zum Vergleichen mit der Anzeige in der Web-App. */
    fun kurz(f: Fortschritt): String {
        val tier = f.haustier?.let { ", ${it.name} mit ${it.xp} Punkten" } ?: ""
        return "${f.muenzen} Münzen, ${f.eintraege.values.sumOf { it.sterne }} Sterne, ${f.tage.size} Lerntage, ${f.fehler.size} Fehler im Fehlerheft$tier"
    }
}
