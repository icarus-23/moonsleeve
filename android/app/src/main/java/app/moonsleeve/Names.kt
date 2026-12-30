package app.moonsleeve

import java.net.URI
import java.text.Normalizer

/** Small pure helpers for song names, matching main/names.js. */
object Names {
    private val NOISE = Regex("""\s*[(\[][^)\]]*\b(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|hd|hq|4k|mv|m/v)\b[^)\]]*[)\]]""", RegexOption.IGNORE_CASE)
    private val HOSTS = listOf(Regex("""i\.scdn\.co"""), Regex("""[\w-]+\.scdn\.co"""), Regex("""[\w-]+\.spotifycdn\.com"""), Regex("""i\d?\.ytimg\.com"""), Regex("""(lh|yt)\d\.(googleusercontent|ggpht)\.com"""))

    /** A YouTube video's title and channel as (title, artist). */
    fun tidyVideo(title: String, channel: String): Pair<String, String> {
        val clean = title.replace(NOISE, "").replace(Regex("""(\S)\s+[|｜]\s.*$"""), "$1").replace(Regex("""\s+"""), " ").trim().ifEmpty { title }
        val by = channel.replace(Regex("""\s+-\s+Topic$"""), "").replace(Regex("""VEVO$"""), "").trim()
        val cut = Regex("""^(.+?)\s+[-–—]\s+(.+)$""").find(clean) ?: return clean to by
        return cut.groupValues[2].trim() to cut.groupValues[1].trim()
    }
    /** Channels that hold only songs: YouTube makes "Topic" channels itself. */
    fun musicChannel(channel: String) = channel.endsWith(" - Topic") || channel.endsWith("VEVO")

    /** A song's name without "(feat. …)" or "- 2011 Remaster". */
    fun plain(t: String) = t.replace(Regex("""\s*[(\[](feat|ft|with)\b[^)\]]*[)\]]""", RegexOption.IGNORE_CASE), "").replace(Regex("""\s+(feat|ft)\.?\s.*$""", RegexOption.IGNORE_CASE), "").replace(Regex("""\s+-\s+.*(remaster|version|edit|mix).*$""", RegexOption.IGNORE_CASE), "").trim()
    fun firstArtist(a: String) = a.split(Regex(""",| & | x | feat""", RegexOption.IGNORE_CASE))[0].trim()

    private fun key(t: String) = Normalizer.normalize(t.lowercase(), Normalizer.Form.NFKD).replace(Regex("""\p{Mn}(?<![\u0900-\u0DFF])"""), "").replace(Regex("""[^\p{L}\p{M}\p{N}]+"""), " ").trim()
    /** Whether two names mean the same song or person: equal, or one is whole words of the other. */
    fun same(a: String, b: String): Boolean { val x = key(plain(a)); val y = key(plain(b)); if (x.isEmpty() || y.isEmpty()) return false; if (x == y) return true; val (s, l) = if (x.length < y.length) x to y else y to x; return s.length >= 4 && " $l ".contains(" $s ") }

    fun allowedImage(address: String): Boolean = try { val u = URI(address); u.scheme == "https" && u.userInfo == null && HOSTS.any { it.matches(u.host ?: "") } } catch (_: Exception) { false }
}
