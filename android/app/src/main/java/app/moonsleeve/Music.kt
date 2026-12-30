package app.moonsleeve

import android.content.Context
import android.graphics.*
import android.media.session.MediaController
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min

class Track(val title: String, val artist: String, val album: String = "", val seconds: Float = 0f, val cover: Bitmap, val hasArt: Boolean, val queue: Long = -1) {
    val id = "$title|$artist"; val key = "$id|${if (hasArt) 1 else 0}"; val tone: Tone = Tone.of(cover); val face get() = Face(key, tone.accent, cover)
}

/** The song that is playing, shared by the app and the wallpaper. Everything here runs on the main thread. */
object Music {
    const val SPOTIFY = "com.spotify.music"; const val YTMUSIC = "com.google.android.apps.youtube.music"; const val YOUTUBE = "com.google.android.youtube"
    val main = Handler(Looper.getMainLooper()); val work = Executors.newFixedThreadPool(3)
    private lateinit var app: Context; private var ready = false
    var controller: MediaController? = null; var track: Track? = null; private set; var playing = false; private set
    var next: List<Track> = emptyList(); private set; private val past = ArrayList<Track>()
    val places = arrayOfNulls<Track>(SLOTS); var front = 0; private set
    var lines: List<Line> = emptyList(); private set; var said = ""; private set
    /** A video is playing that isn't a song. */
    var skipped = false; private set
    private var base = 0f; private var baseAt = 0L; private var speed = 1f
    private val watchers = ArrayList<(Int) -> Unit>()
    const val SONG = 1; const val STATE = 2; const val WORDS = 4; const val RING = 8

    private val prefs get() = app.getSharedPreferences("moonsleeve", Context.MODE_PRIVATE)
    var beat: Boolean get() = prefs.getBoolean("beat", false); set(v) { prefs.edit().putBoolean("beat", v).apply(); tell(STATE) }
    var lyrics: Boolean get() = prefs.getBoolean("lyrics", true); set(v) { prefs.edit().putBoolean("lyrics", v).apply(); fetchWords(); tell(WORDS) }
    var look: Int get() = prefs.getInt("look", 0); set(v) { prefs.edit().putInt("look", v).apply(); tell(RING) }

    fun open(c: Context) { if (ready) return; ready = true; app = c.applicationContext; readPast() }
    fun watch(w: (Int) -> Unit) { watchers.add(w) }
    fun unwatch(w: (Int) -> Unit) { watchers.remove(w) }
    private fun tell(what: Int) { for (w in watchers.toList()) w(what) }

    val position: Float get() = min(track?.seconds?.takeIf { it > 0 } ?: Float.MAX_VALUE, max(0f, base + if (playing) (SystemClock.elapsedRealtime() - baseAt) / 1000f * speed else 0f))

    fun state(on: Boolean, seconds: Float, at: Long, rate: Float) { val changed = on != playing; playing = on; base = seconds; baseAt = at; speed = rate; if (changed) tell(STATE) }
    fun skip(on: Boolean) { if (skipped != on) { skipped = on; tell(STATE) } }

    fun show(t: Track) {
        val old = track; if (old?.key == t.key && old.album == t.album && old.seconds == t.seconds) return
        track = t; skipped = false
        if (old?.id != t.id) { lines = emptyList(); said = ""; past.removeAll { it.id == t.id } }
        if (t.hasArt && past.none { it.id == t.id }) { past.add(0, t); while (past.size > SLOTS) past.removeAt(past.size - 1); keepPast() }
        arrange(); tell(SONG or RING); if (old?.id != t.id || old.seconds != t.seconds) fetchWords()
    }
    fun coming(list: List<Track>) { if (list.map { it.key } == next.map { it.key }) return; next = list; if (track != null) { arrange(); tell(RING) } }
    fun gone() { controller = null; if (playing) { playing = false; tell(STATE) } }

    /** One song per card: the playing song leads, the next ones follow, and songs already played fill the rest. */
    private fun arrange() {
        val t = track ?: return; val at = places.indexOfFirst { it?.id == t.id }; if (at >= 0) front = at else if (places.any { it != null }) front = (front + 1) % SLOTS
        val keep = places.toList(); places.fill(null); places[front] = t; val used = hashSetOf(t.id); var k = 1
        for (n in next) { if (k >= SLOTS) break; if (used.add(n.id)) places[(front + k++) % SLOTS] = n }
        val old = past.filter { used.add(it.id) }.toMutableList() // a song that already has a place keeps it
        for (i in k until SLOTS) { val p = (front + i) % SLOTS; keep[p]?.let { was -> old.find { it.id == was.id }?.let { places[p] = it; old.remove(it) } } }
        for (i in SLOTS - 1 downTo k) { val p = (front + i) % SLOTS; if (places[p] == null && old.isNotEmpty()) places[p] = old.removeAt(0) }
    }
    fun faces(): List<Face> { val t = track; return places.mapIndexed { i, p -> p?.face ?: sleeve(i, t?.tone ?: Tone.PLAIN) } }

    private var asked = ""
    private fun fetchWords() {
        val t = track; if (t == null || !lyrics) { asked = ""; lines = emptyList(); said = ""; return }
        val key = "${t.id}|${t.seconds}"; if (key == asked) return; asked = key; said = "Looking for lyrics"; tell(WORDS)
        work.execute { val l = Lyrics.find(t.title, t.artist, t.album, t.seconds); main.post { if (asked == key) { if (l == null) asked = ""; lines = l ?: emptyList(); said = if (l == null) "Lyrics can’t be reached right now" else if (l.isEmpty()) "No timed lyrics for this song yet" else ""; tell(WORDS) } } }
    }

    /* ---------- Pictures ---------- */
    /** The middle square of a picture. Black bars above and below, as on some YouTube pictures, are cut off first. */
    fun square(b: Bitmap): Bitmap {
        val soft = if (b.config == Bitmap.Config.HARDWARE || b.config == null) b.copy(Bitmap.Config.ARGB_8888, false) else b; var bar = 0; val row = IntArray(soft.width)
        fun dark(y: Int): Boolean { soft.getPixels(row, 0, soft.width, 0, y, soft.width, 1); var n = 0; for (x in row.indices step 8) if ((row[x] shr 16 and 255) + (row[x] shr 8 and 255) + (row[x] and 255) > 48) n++; return n == 0 }
        if (soft.width > soft.height) { while (bar < soft.height / 5 && dark(bar) && dark(soft.height - 1 - bar)) bar++; if (bar < soft.height / 12) bar = 0 }
        val h = soft.height - 2 * bar; val side = min(soft.width, h); val to = min(640, side); val out = Bitmap.createBitmap(to, to, Bitmap.Config.ARGB_8888); val x = (soft.width - side) / 2; val y = bar + (h - side) / 2
        Canvas(out).drawBitmap(soft, Rect(x, y, x + side, y + side), Rect(0, 0, to, to), Paint(Paint.FILTER_BITMAP_FLAG)); return out
    }
    fun drawn(title: String): Bitmap {
        val h = title.fold(0) { a, c -> (a * 31 + c.code) and 0xFFFFFF } % 360f; val out = Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888); val c = Canvas(out); c.drawColor(Tone.hsl(h, .26f, .13f))
        for ((u, v, q) in listOf(Triple(250f, 60f, 260f), Triple(60f, 280f, 240f))) { val col = if (u > 100) Tone.hsl(h, .46f, .56f) else Tone.hsl((h + 38) % 360, .46f, .34f); c.drawPaint(Paint().apply { shader = RadialGradient(u, v, q, col, Tone.fade(col, 0f), Shader.TileMode.CLAMP) }) }
        return out
    }
    private val sleeves = HashMap<String, Face>()
    private fun sleeve(i: Int, tone: Tone): Face { val key = "sleeve|${i % 3}|${tone.wall}"; if (sleeves.size > 12) sleeves.clear(); return sleeves.getOrPut(key) {
        val out = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888); val c = Canvas(out); c.drawColor(0xFF0C0D0E.toInt()); c.drawColor(Tone.fade(tone.wall, .55f)); val (x, y) = listOf(51f to 34f, 216f to 63f, 128f to 228f)[i % 3]
        c.drawPaint(Paint().apply { shader = RadialGradient(x, y, 240f, 0x2BFFFFFF, 0x66000000, Shader.TileMode.CLAMP) }); Face(key, tone.accent, out) } }

    private val fetched = object : LinkedHashMap<String, Bitmap>(16, .75f, true) { override fun removeEldestEntry(e: MutableMap.MutableEntry<String, Bitmap>) = size > 40 }
    /** Loads a cover from its address. Only the picture servers of Spotify and YouTube are asked. Call from a background thread. */
    fun load(address: String): Bitmap? {
        synchronized(fetched) { fetched[address] }?.let { return it }
        val raw = try { if (address.startsWith("content://")) app.contentResolver.openInputStream(Uri.parse(address))?.use { BitmapFactory.decodeStream(it) } else if (Names.allowedImage(address)) { val c = URL(address).openConnection(); c.connectTimeout = 9000; c.readTimeout = 9000; c.getInputStream().use { BitmapFactory.decodeStream(it) } } else null } catch (_: Exception) { null } ?: return null
        return square(raw).also { synchronized(fetched) { fetched[address] = it } }
    }

    /* ---------- Songs already played, so the ring is full next time ---------- */
    private val folder get() = File(app.filesDir, "covers")
    private fun keepPast() {
        val list = past.toList(); val dir = folder
        work.execute { synchronized(this) { try { dir.mkdirs(); val names = HashSet<String>(); val out = JSONArray()
            for (t in list) { val n = "${t.id.hashCode()}.jpg"; names.add(n); val f = File(dir, n); if (!f.exists()) f.outputStream().use { t.cover.compress(Bitmap.CompressFormat.JPEG, 88, it) }; out.put(JSONObject().put("t", t.title).put("a", t.artist).put("f", n)) }
            File(dir, "list.json").writeText(out.toString()); dir.listFiles()?.forEach { if (it.name.endsWith(".jpg") && it.name !in names) it.delete() } } catch (_: Exception) {} } }
    }
    private fun readPast() { try { val a = JSONArray(File(folder, "list.json").readText()); for (i in 0 until a.length()) { val o = a.getJSONObject(i); val b = BitmapFactory.decodeFile(File(folder, o.getString("f")).path) ?: continue; past.add(Track(o.getString("t"), o.getString("a"), cover = b, hasArt = true)) } } catch (_: Exception) {} }
}
