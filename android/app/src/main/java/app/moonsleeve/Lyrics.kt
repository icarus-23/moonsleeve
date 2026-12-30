package app.moonsleeve

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.math.abs
import kotlin.math.roundToInt

class Line(val at: Float, val text: String)

/** Timed lyrics from LRCLIB, a free public collection. Only the song's title, artist, album and length are sent. Call from a background thread. */
object Lyrics {
    private val STAMP = Regex("""\[(\d+):(\d+(?:\.\d+)?)]""")
    fun readTimed(text: String?): List<Line> = (text ?: "").lines().flatMap { row ->
        val words = row.replace(Regex("""\[[^\]]*]"""), "").replace(Regex("""<\d+:\d+(?:\.\d+)?>"""), "").trim()
        STAMP.findAll(row).map { Line(it.groupValues[1].toFloat() * 60 + it.groupValues[2].toFloat(), words) }.toList()
    }.sortedBy { it.at }

    private fun ask(path: String, vararg params: Pair<String, String>): String? {
        val c = URL("https://lrclib.net/api/$path?" + params.joinToString("&") { (k, v) -> "$k=${URLEncoder.encode(v, "UTF-8")}" }).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 9000; c.readTimeout = 9000; c.setRequestProperty("User-Agent", "Moonsleeve/1.0")
            if (c.responseCode == 404) return null; if (c.responseCode != 200) throw java.io.IOException("${c.responseCode}")
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally { c.disconnect() }
    }
    private fun search(title: String, artist: String) = JSONArray(ask("search", "track_name" to Names.plain(title), "artist_name" to Names.firstArtist(artist)) ?: "[]").let { a -> List(a.length()) { a.getJSONObject(it) } }

    /** The timed lines, an empty list when there are none, or null when the service can't be reached. */
    fun find(title: String, artist: String, album: String, seconds: Float): List<Line>? = try {
        val exact = if (album.isNotEmpty() && seconds > 0) ask("get", "track_name" to title, "artist_name" to artist, "album_name" to album, "duration" to "${seconds.roundToInt()}")?.let { JSONObject(it) } else null
        // A different length means a different recording, whose timing would be wrong.
        val hit = exact?.takeIf { it.words() != null } ?: search(title, artist).filter { it.words() != null && (seconds <= 0 || abs(it.optDouble("duration") - seconds) <= 3) }.minByOrNull { abs(it.optDouble("duration") - seconds) }
        readTimed(hit?.words())
    } catch (_: Exception) { null }
    private fun JSONObject.words() = if (isNull("syncedLyrics")) null else optString("syncedLyrics").ifEmpty { null }

    /** Whether a video's name is a known song. Android doesn't say which YouTube videos are music, so Moonsleeve looks the name up. null: can't be reached. */
    fun knows(title: String, artist: String): Boolean? = try { search(title, artist).any { Names.same(it.optString("trackName"), title) && Names.same(it.optString("artistName"), artist) } } catch (_: Exception) { null }
}
