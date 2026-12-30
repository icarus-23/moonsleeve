package app.moonsleeve

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.graphics.*
import android.graphics.drawable.ColorDrawable
import android.media.AudioManager
import android.net.Uri
import android.os.*
import android.provider.Settings
import android.text.TextUtils
import android.view.*
import android.widget.*
import kotlin.math.*

@Suppress("DEPRECATION")
@SuppressLint("SetTextI18n", "ClickableViewAccessibility")
class MainActivity : Activity() {
    private val energy = Energy(); private val stage = Stage(energy); private val listener = Listener(); private var painter: Painter? = null; @Volatile private var seen = false
    private lateinit var root: FrameLayout; private lateinit var picture: SurfaceView; private lateinit var top: LinearLayout; private lateinit var panel: LinearLayout; private lateinit var start: LinearLayout
    private lateinit var title: TextView; private lateinit var by: TextView; private lateinit var cover: ImageView; private lateinit var seek: Slide; private lateinit var time: TextView; private lateinit var toggle: Icon; private lateinit var volume: Slide; private lateinit var loud: TextView; private lateinit var words: LyricsView; private lateinit var wordsBox: FrameLayout; private lateinit var say: TextView; private lateinit var go: TextView; private lateinit var card: Glass
    private lateinit var bigTitle: TextView; private lateinit var bigText: TextView; private lateinit var buttons: LinearLayout; private lateinit var opened: LinearLayout; private lateinit var openTitle: TextView; private lateinit var openBy: TextView; private lateinit var openPlay: TextView; private var openAt = -1
    private var insets = Rect(); private var tried = false; private var sheet: Dialog? = null
    private val d by lazy { resources.displayMetrics.density }; private fun dp(v: Number) = (v.toFloat() * d).roundToInt()
    private val watch: (Int) -> Unit = { paint(it) }
    private val tick = object : Runnable { override fun run() { clock(); if (seen) Music.main.postDelayed(this, 250) } }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b); Music.open(this); volumeControlStream = AudioManager.STREAM_MUSIC; tried = b?.getBoolean("tried") ?: false
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false) else { window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION }
        if (Build.VERSION.SDK_INT >= 28) window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES }
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        root = FrameLayout(this); setContentView(root); build(); stage.calm = Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f; stage.onFrame = { listener.read(it, energy) }
        root.setOnApplyWindowInsetsListener { _, i -> insets = if (Build.VERSION.SDK_INT >= 30) i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).let { Rect(it.left, it.top, it.right, it.bottom) } else Rect(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom); arrange(); i }
        root.addOnLayoutChangeListener { _, l, t, r, bo, ol, ot, or, ob -> if (r - l != or - ol || bo - t != ob - ot) root.post { arrange() } }
        Music.watch(watch); paint(-1)
    }
    override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); o.putBoolean("tried", tried) }
    override fun onResume() { super.onResume(); seen = true; if (MusicEars.allowed(this)) android.service.notification.NotificationListenerService.requestRebind(ComponentName(this, MusicEars::class.java)); painter?.wake(); Music.main.post(tick); paint(-1) }
    override fun onPause() { super.onPause(); seen = false; Music.main.removeCallbacks(tick); listener.stop() }
    override fun onDestroy() { Music.unwatch(watch); sheet?.dismiss(); painter?.finish(); super.onDestroy() }
    /** The back gesture closes an opened card first. Newer phones ask through a callback, older ones through onBackPressed. */
    private val back by lazy { if (Build.VERSION.SDK_INT >= 33) android.window.OnBackInvokedCallback { close() } else null }
    private fun catchBack(on: Boolean) { if (Build.VERSION.SDK_INT >= 33) back?.let { if (on) onBackInvokedDispatcher.registerOnBackInvokedCallback(0, it) else onBackInvokedDispatcher.unregisterOnBackInvokedCallback(it) } }
    @SuppressLint("GestureBackNavigation") @Deprecated("Deprecated in Java") override fun onBackPressed() { if (openAt >= 0) close() else super.onBackPressed() }

    /* ---------- The screen ---------- */
    private fun text(size: Float, weight: Int, colour: Int = Look.INK, lines: Int = 0) = TextView(this).apply { textSize = size; typeface = Look.face(context, weight); setTextColor(colour); letterSpacing = -.02f; includeFontPadding = false; if (lines > 0) { maxLines = lines; ellipsize = TextUtils.TruncateAt.END } }
    private fun button(label: String, main: Boolean = false, tap: () -> Unit) = text(16f, 620, if (main) 0xFF0B0B0C.toInt() else -1).apply { text = label; gravity = Gravity.CENTER; minHeight = dp(52); setPadding(dp(22), dp(10), dp(22), dp(10)); background = if (main) android.graphics.drawable.GradientDrawable().apply { cornerRadius = 26 * d; setColor(0xFFF4F5F6.toInt()) } else Glass(26 * d, d); isClickable = true; isFocusable = true; Icon.press(this); setOnClickListener { tap() } }
    private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun row() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    private fun box(w: Int, h: Int, weight: Float = 0f, left: Int = 0, top: Int = 0) = LinearLayout.LayoutParams(w, h, weight).apply { leftMargin = left; topMargin = top }
    private val WIDE = LinearLayout.LayoutParams.MATCH_PARENT; private val FIT = LinearLayout.LayoutParams.WRAP_CONTENT

    private fun build() {
        picture = SurfaceView(this); picture.contentDescription = "The covers of your music, moving in a ring"
        picture.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(h: SurfaceHolder) { painter = Painter(h.surface, stage) { if (seen) 60 else 0 }.also { it.start() } }
            override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, t: Int) { painter?.resize(w, t); arrange() }
            override fun surfaceDestroyed(h: SurfaceHolder) { painter?.finish(); painter = null }
        })
        var from = 0f; var fromY = 0f; var moved = 0f
        picture.setOnTouchListener { v, e -> when (e.actionMasked) { MotionEvent.ACTION_DOWN -> { from = e.x; fromY = e.y; moved = 0f }; MotionEvent.ACTION_MOVE -> { val x = (e.x - from) / d; moved += abs(x) + abs(e.y - fromY) / d; from = e.x; fromY = e.y; stage.post { nudge(x * .02f) } }; MotionEvent.ACTION_UP -> if (moved < 10) { val k = picture.holder.surfaceFrame.width() / v.width.toFloat(); val x = e.x * k; val y = e.y * k; if (openAt >= 0) close() else stage.post { val i = pick(x, y); Music.main.post { if (i >= 0) openCard(i) else energy.beat = 1f } } } }; true }
        root.addView(picture, FrameLayout.LayoutParams(-1, -1))

        top = row(); val name = text(22f, 600).apply { text = "Moonsleeve" }; top.addView(name, box(0, FIT, 1f)); val menu = button("Menu") { menu() }.apply { minHeight = dp(44); textSize = 15f; setPadding(dp(20), 0, dp(20), 0) }; top.addView(menu, box(FIT, dp(44))); root.addView(top, FrameLayout.LayoutParams(-1, -2))

        card = Glass(28 * d, d); panel = column()
        val now = column().apply { background = card; setPadding(dp(16), dp(16), dp(16), dp(14)) }; val song = row(); cover = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; clipToOutline = true; outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) { o.setRoundRect(0, 0, v.width, v.height, 14 * d) } }; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        song.addView(cover, box(dp(64), dp(64))); val names = column(); title = text(19f, 620, lines = 2); by = text(14.5f, 540, 0xD6FFFFFF.toInt(), 1); names.addView(title); names.addView(by, box(WIDE, FIT, top = dp(4))); song.addView(names, box(0, FIT, 1f, dp(14))); now.addView(song)
        val line = row(); seek = Slide(this, "Song position", 4 * d, 0) { v -> Music.track?.let { t -> Music.controller?.transportControls?.seekTo((v * t.seconds * 1000).toLong()) } }; line.addView(seek, box(0, dp(36), 1f)); time = text(12.5f, 600, 0xD6FFFFFF.toInt()).apply { fontFeatureSettings = "tnum"; gravity = Gravity.END }; line.addView(time, box(FIT, FIT, left = dp(12))); now.addView(line, box(WIDE, FIT, top = dp(6)))
        // The song's buttons in the middle, the volume's - and + on either side of its line.
        val keys = row().apply { gravity = Gravity.CENTER }; keys.addView(Icon(this, Icon.back(), "Previous song").apply { setOnClickListener { Music.controller?.transportControls?.skipToPrevious() } }, box(dp(52), dp(52))); toggle = Icon(this, Icon.pause(), "Pause", .42f, true).apply { setOnClickListener { val t = Music.controller?.transportControls ?: return@setOnClickListener; if (Music.playing) t.pause() else t.play() } }; keys.addView(toggle, box(dp(62), dp(62), left = dp(16))); keys.addView(Icon(this, Icon.next(), "Next song").apply { setOnClickListener { Music.controller?.transportControls?.skipToNext() } }, box(dp(52), dp(52), left = dp(16))); now.addView(keys, box(WIDE, FIT))
        val vol = row(); vol.addView(Icon(this, Icon.less(), "Quieter", .36f).apply { setOnClickListener { turn(-1) } }, box(dp(44), dp(44))); volume = Slide(this, "Volume", 4 * d, 1) { v -> setVolume(v) }; vol.addView(volume, box(0, dp(44), 1f, dp(12))); loud = text(13f, 650).apply { gravity = Gravity.CENTER; fontFeatureSettings = "tnum" }; vol.addView(loud, box(dp(44), FIT)); vol.addView(Icon(this, Icon.more(), "Louder", .36f).apply { setOnClickListener { turn(1) } }, box(dp(44), dp(44))); now.addView(vol, box(WIDE, FIT, top = dp(10))); panel.addView(now, box(WIDE, FIT))
        wordsBox = FrameLayout(this).apply { background = Glass(28 * d, d) }; words = LyricsView(this).apply { setPadding(dp(18), 0, dp(18), 0) }; wordsBox.addView(words, FrameLayout.LayoutParams(-1, -1)); say = text(15f, 560, Look.SOFT).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(18), 0, dp(18), 0) }; wordsBox.addView(say, FrameLayout.LayoutParams(-1, -1)); panel.addView(wordsBox, box(WIDE, 0, 1f, top = dp(10)))
        go = button("Go to Spotify") { goToPlayer() }; panel.addView(go, box(WIDE, FIT, top = dp(10))); root.addView(panel, FrameLayout.LayoutParams(-1, -1))

        start = column(); bigTitle = text(38f, 580).apply { letterSpacing = -.045f; setLineSpacing(0f, .98f) }; bigText = text(16.5f, 500, 0xDBFFFFFF.toInt()).apply { letterSpacing = -.01f; setLineSpacing(0f, 1.22f) }; buttons = column(); start.addView(bigTitle, box(WIDE, FIT)); start.addView(bigText, box(WIDE, FIT, top = dp(12))); start.addView(buttons, box(WIDE, FIT, top = dp(18))); root.addView(start, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))

        opened = column().apply { background = Glass(28 * d, d, 0xC40E1011.toInt()); setPadding(dp(20), dp(18), dp(20), dp(16)); visibility = View.GONE }; openTitle = text(20f, 620, lines = 2); openBy = text(15f, 540, 0xD6FFFFFF.toInt(), 1); openPlay = button("Play this song", true) { Music.places.getOrNull(openAt)?.let { if (it.queue >= 0) Music.controller?.transportControls?.skipToQueueItem(it.queue) }; close() }; opened.addView(openTitle); opened.addView(openBy, box(WIDE, FIT, top = dp(4))); opened.addView(openPlay, box(WIDE, FIT, top = dp(14))); opened.addView(button("Close") { close() }, box(WIDE, FIT, top = dp(8))); root.addView(opened, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
    }

    /** Fits the parts to the screen: the ring above on a tall screen, beside the card on a wide one. */
    private fun arrange() {
        val w = root.width; val h = root.height; if (w == 0) return; val edge = dp(14); val i = insets; val showing = panel.visibility == View.VISIBLE
        fun View.at(l: Int, t: Int, r: Int, b: Int, tall: Int, g: Int = Gravity.TOP) { val p = layoutParams as FrameLayout.LayoutParams; if (p.leftMargin == l && p.topMargin == t && p.rightMargin == r && p.bottomMargin == b && p.height == tall && p.gravity == g) return; p.setMargins(l, t, r, b); p.height = tall; p.gravity = g; layoutParams = p }
        top.at(i.left + dp(20), i.top + dp(6), i.right + edge, 0, dp(48)); val head = i.top + dp(56); val rect: FloatArray
        if (w > h * 1.05f) {
            val wide = min(dp(400), (w * .46f).toInt()); val x = w - i.right - edge - wide; (top.layoutParams as FrameLayout.LayoutParams).let { it.rightMargin = w - x + edge; top.layoutParams = it }
            panel.at(x, i.top + edge, i.right + edge, i.bottom + edge, -1); start.at(x, 0, i.right + dp(20), i.bottom + dp(24), -2, Gravity.BOTTOM); opened.at(x, 0, i.right + edge, i.bottom + edge, -2, Gravity.BOTTOM); rect = floatArrayOf(i.left + d * 24, h * .13f, x - i.left - 30 * d, h * .78f)
            wordsBox.visibility = if (Music.lyrics && h - i.top - i.bottom > dp(430)) View.VISIBLE else View.GONE
        } else {
            val ring = if (showing) (h * (if (Music.lyrics) .33f else .46f)).toInt() else (h * .46f).toInt(); val side = max(edge, (w - dp(560)) / 2)
            panel.at(side, head + ring, side, i.bottom + edge, -1); start.at(max(dp(22), side), 0, max(dp(22), side), i.bottom + dp(24), -2, Gravity.BOTTOM); opened.at(side, 0, side, i.bottom + edge, -2, Gravity.BOTTOM); rect = floatArrayOf(w * .02f, head - 10 * d, w * .96f, ring * (if (showing) .92f else 1f))
            wordsBox.visibility = if (Music.lyrics && h - head - ring > dp(360)) View.VISIBLE else View.GONE
        }
        stage.post { place(rect[0], rect[1], rect[2], rect[3]) }
    }

    private fun paint(what: Int) {
        val t = Music.track; val allowed = MusicEars.allowed(this); val on = allowed && t != null && Music.controller != null && !(Music.skipped && !Music.playing)
        if ((panel.visibility == View.VISIBLE) != on) { val (a, b) = if (on) panel to start else start to panel; b.visibility = View.INVISIBLE; a.visibility = View.VISIBLE; a.alpha = 0f; a.translationY = 30 * d; a.animate().alpha(1f).translationY(0f).setDuration(420).setInterpolator(Look.smooth).start(); if (!on) close(); arrange() }
        if (!on) startScreen(allowed)
        if (what and (Music.SONG or Music.RING) != 0) MoonsleeveWallpaper.dress(stage)
        if (on && t != null && what and (Music.SONG or Music.STATE) != 0) {
            if (title.text != t.title) { title.text = t.title; title.alpha = 0f; title.animate().alpha(1f).setDuration(300).start() }; by.text = t.artist; cover.setImageBitmap(t.cover); card.base = blend(t.tone.wall); card.invalidateSelf()
            go.text = when (Music.controller?.packageName) { Music.SPOTIFY -> "Go to Spotify"; Music.YTMUSIC -> "Go to YouTube Music"; Music.YOUTUBE -> "Go to YouTube"; else -> "Go to the music app" }
            toggle.set(if (Music.playing) Icon.pause() else Icon.play(), if (Music.playing) "Pause" else "Play"); clock()
        }
        if (what and (Music.WORDS or Music.SONG) != 0) { words.set(Music.lines); say.text = Music.said; say.visibility = if (Music.lines.isEmpty()) View.VISIBLE else View.GONE; arrange() }
        if (what and Music.STATE != 0) { val p = Music.playing; stage.post { playing = p }; if (p) words.invalidate(); if (seen && Music.beat && p && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) listener.start() else listener.stop() }
    }
    /** The card's glass takes the song's colour. */
    private fun blend(c: Int): Int { fun m(s: Int) = ((c shr s and 255) * .55f + 13 * .45f).toInt()
        return (0xB0 shl 24) or (m(16) shl 16) or (m(8) shl 8) or m(0) }
    private fun clock() {
        val t = Music.track ?: return; if (panel.visibility != View.VISIBLE) return; fun f(s: Float) = "${(s / 60).toInt()}:${(s % 60).toInt().toString().padStart(2, '0')}"
        val p = Music.position; seek.usable = t.seconds > 0; seek.at = if (t.seconds > 0) p / t.seconds else 0f; time.text = if (t.seconds > 0) "${f(p)} / ${f(t.seconds)}" else f(p)
        val i = Music.controller?.playbackInfo; if (i != null && i.maxVolume > 0) { volume.at = i.currentVolume / i.maxVolume.toFloat(); loud.text = "${(i.currentVolume * 100f / i.maxVolume).roundToInt()}" }
    }
    private fun turn(by: Int) { Music.controller?.adjustVolume(by, 0); root.postDelayed({ clock() }, 80) }
    private fun setVolume(v: Float) { Music.controller?.let { c -> c.playbackInfo?.let { c.setVolumeTo((v * it.maxVolume).roundToInt(), 0) } } }
    private fun installed(p: String) = packageManager.getLaunchIntentForPackage(p)
    private fun goToPlayer() { val p = Music.controller?.packageName ?: return; installed(p)?.let { startActivity(it) } }

    /* ---------- Getting started ---------- */
    private var startKey = ""
    private fun startScreen(allowed: Boolean) {
        val key = "$allowed|$tried|${Music.skipped}"; if (key == startKey) return; startKey = key; buttons.removeAllViews()
        fun add(label: String, main: Boolean = false, tap: () -> Unit) = buttons.addView(button(label, main, tap), box(WIDE, FIT, top = if (buttons.childCount > 0) dp(8) else 0))
        if (!allowed && !tried) {
            bigTitle.text = "Let Moonsleeve see the song."; bigText.text = "Android shares the playing song only with apps that have notification access. Android’s warning lists everything such an app could do. Moonsleeve uses it only for the song and its buttons, and ignores your notifications."
            add("Allow access", true) { askAccess() }
        } else if (!allowed) {
            bigTitle.text = "One switch to go."; bigText.text = "Switch Moonsleeve on in the list. If Android says “Restricted setting”, press App info below, open the ⋮ menu at the top, choose “Allow restricted settings”, then come back and press Allow access."
            add("Allow access", true) { askAccess() }; add("App info") { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
        } else {
            if (Music.skipped) { bigTitle.text = "That isn’t music."; bigText.text = "Moonsleeve follows songs, and this YouTube video doesn’t look like one. If it is a song, play it in YouTube Music and Moonsleeve shows it." } else { bigTitle.text = "Now play something."; bigText.text = "Start a song in Spotify or YouTube Music, then come back. Moonsleeve follows it by itself." }
            var first = true; for ((p, n) in listOf(Music.SPOTIFY to "Open Spotify", Music.YTMUSIC to "Open YouTube Music", Music.YOUTUBE to "Open YouTube")) installed(p)?.let { i -> add(n, first) { startActivity(i) }; first = false }
        }
    }
    private fun askAccess() {
        tried = true; val me = ComponentName(this, MusicEars::class.java).flattenToString()
        try { if (Build.VERSION.SDK_INT >= 30) startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, me)) else startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } catch (_: ActivityNotFoundException) { try { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } catch (_: ActivityNotFoundException) { startActivity(Intent(Settings.ACTION_SETTINGS)) } }
    }

    /* ---------- A card, brought to the front ---------- */
    private fun openCard(i: Int) { val t = Music.places.getOrNull(i) ?: run { energy.beat = 1f; return }; if (openAt < 0) catchBack(true); openAt = i; openTitle.text = t.title; openBy.text = t.artist; openPlay.visibility = if (t.queue >= 0 && t.id != Music.track?.id) View.VISIBLE else View.GONE; stage.post { openCard(i); place(0f, 0f, root.width.toFloat(), root.height * .8f) }; opened.visibility = View.VISIBLE; opened.alpha = 0f; opened.translationY = 40 * d; opened.animate().alpha(1f).translationY(0f).setDuration(320).setInterpolator(Look.smooth).start(); for (v in listOf(panel, start, top)) v.animate().alpha(0f).setDuration(180).withEndAction { if (openAt >= 0) v.scaleX = 0f }.start() }
    private fun close() { if (openAt < 0) return; openAt = -1; catchBack(false); stage.post { openCard(-1) }; opened.visibility = View.GONE; for (v in listOf(panel, start, top)) { v.scaleX = 1f; v.animate().alpha(1f).setDuration(260).start() }; arrange() }

    /* ---------- Menu ---------- */
    private fun menu() {
        sheet?.dismiss(); val s = Dialog(this); sheet = s; s.requestWindowFeature(Window.FEATURE_NO_TITLE); val c = column().apply { background = Glass(30 * d, d, 0xFA121516.toInt()); setPadding(dp(12), dp(14), dp(12), dp(14)) }
        fun item(label: String, about: String, state: String = "", tap: () -> Unit) { val r = row().apply { setPadding(dp(12), dp(11), dp(12), dp(11)); isClickable = true; isFocusable = true; Icon.press(this); setOnClickListener { tap() } }; val n = column(); n.addView(text(17f, 620).apply { text = label }); n.addView(text(13.5f, 500, Look.SOFT).apply { text = about; letterSpacing = 0f; setLineSpacing(0f, 1.12f) }, box(WIDE, FIT, top = dp(3))); r.addView(n, box(0, FIT, 1f)); if (state.isNotEmpty()) r.addView(text(15f, 620).apply { text = state }, box(FIT, FIT, left = dp(14))); c.addView(r, box(WIDE, FIT)) }
        item("Set as wallpaper", "Choose the home screen, or the lock screen too if your phone offers it.") { s.dismiss(); wallpaper() }
        item("Beat", "The ring moves with the sound. Android calls this “record audio”. Moonsleeve only measures the loudness and doesn’t use the microphone.", if (Music.beat) "On" else "Off") { s.dismiss(); if (Music.beat) Music.beat = false else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) Music.beat = true else requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 7) }
        item("Lyrics", "Sends the song’s name to LRCLIB, a free lyrics service. The YouTube app needs this on too.", if (Music.lyrics) "On" else "Off") { s.dismiss(); Music.lyrics = !Music.lyrics; arrange() }
        item("Background", "Behind the ring.", listOf("Cover", "Dark", "Colour")[Music.look]) { s.dismiss(); Music.look = (Music.look + 1) % 3; menu() }
        s.setContentView(c); s.window?.apply { setBackgroundDrawable(ColorDrawable(0)); setGravity(Gravity.BOTTOM); setLayout(min(root.width - dp(20), dp(560)), ViewGroup.LayoutParams.WRAP_CONTENT); attributes = attributes.apply { y = insets.bottom + dp(10) } }; s.show()
    }
    private fun wallpaper() { try { startActivity(Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, ComponentName(this, MoonsleeveWallpaper::class.java))) } catch (_: ActivityNotFoundException) { try { startActivity(Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER)) } catch (_: ActivityNotFoundException) { Toast.makeText(this, "This phone doesn’t offer live wallpapers", Toast.LENGTH_LONG).show() } } }
    override fun onRequestPermissionsResult(code: Int, names: Array<out String>, r: IntArray) { if (code == 7 && r.firstOrNull() == PackageManager.PERMISSION_GRANTED) Music.beat = true else if (code == 7) Toast.makeText(this, "Beat stays off. You can switch it on in the menu.", Toast.LENGTH_LONG).show() }
}
