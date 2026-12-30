package app.moonsleeve

import android.app.KeyguardManager
import android.content.*
import android.graphics.*
import android.os.PowerManager
import android.service.wallpaper.WallpaperService
import android.text.*
import android.view.SurfaceHolder
import kotlin.math.*

/** The ring as a live wallpaper. The words show only on the lock screen, where no icons cover them. */
class MoonsleeveWallpaper : WallpaperService() {
    override fun onCreateEngine(): Engine = Ring()

    inner class Ring : Engine() {
        private val energy = Energy(); private val stage = Stage(energy); private val listener = Listener(); private var painter: Painter? = null; @Volatile private var seen = false; @Volatile private var saver = false; private var locked = false; private var line = -2; private var wide = 1; private var tall = 1; private var offset = 0f
        private val watch: (Int) -> Unit = { what -> update(what) }
        private val tick = object : Runnable { override fun run() { if (!seen) return; words(); Music.main.postDelayed(this, 120) } }
        private val screen = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { look() } }

        override fun onCreate(holder: SurfaceHolder) {
            super.onCreate(holder); Music.open(this@MoonsleeveWallpaper); setTouchEventsEnabled(false); setOffsetNotificationsEnabled(true); stage.onFrame = { listener.read(it, energy) }
            val f = IntentFilter().apply { addAction(Intent.ACTION_USER_PRESENT); addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_SCREEN_OFF); addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED) }; registerReceiver(screen, f)
            Music.watch(watch); update(Music.RING or Music.SONG or Music.STATE)
        }
        override fun onSurfaceCreated(holder: SurfaceHolder) { super.onSurfaceCreated(holder); painter = Painter(holder.surface, stage) { if (!seen) 0 else if (saver) 15 else if (Music.playing) 30 else 15 }.also { it.start() } }
        override fun onSurfaceChanged(holder: SurfaceHolder, format: Int, w: Int, h: Int) {
            super.onSurfaceChanged(holder, format, w, h); wide = w; tall = h; line = -2; painter?.resize(w, h)
            // The clock sits at the top, so the ring keeps to the middle of a tall screen.
            stage.post { if (h > w) place(w * 0.03f, h * 0.20f, w * 0.94f, h * 0.44f) else place(w * 0.1f, h * 0.06f, w * 0.8f, h * 0.88f) }
        }
        override fun onSurfaceDestroyed(holder: SurfaceHolder) { painter?.finish(); painter = null; super.onSurfaceDestroyed(holder) }
        override fun onVisibilityChanged(visible: Boolean) { seen = visible; Music.main.removeCallbacks(tick); if (visible) { look(); Music.main.post(tick); painter?.wake() }; ears() }
        override fun onOffsetsChanged(x: Float, y: Float, xs: Float, ys: Float, px: Int, py: Int) { val d = x - offset; offset = x; if (abs(d) in 0.0001f..0.5f) stage.post { nudge(d * 2.2f) } }
        override fun onDestroy() { Music.unwatch(watch); Music.main.removeCallbacks(tick); try { unregisterReceiver(screen) } catch (_: Exception) {}; listener.stop(); painter?.finish(); painter = null; super.onDestroy() }

        private fun look() { locked = getSystemService(KeyguardManager::class.java).isKeyguardLocked; saver = getSystemService(PowerManager::class.java).isPowerSaveMode; line = -2; words() }
        private fun ears() { if (seen && Music.beat && Music.playing) listener.start() else listener.stop() }
        private fun update(what: Int) {
            if (what and (Music.RING or Music.SONG) != 0) dress(stage)
            if (what and Music.STATE != 0) { val p = Music.playing; stage.post { playing = p }; ears(); painter?.wake() }
            if (what and (Music.WORDS or Music.SONG or Music.STATE) != 0) line = -2
        }
        private fun words() {
            val lines = Music.lines; val at = if (!locked || !Music.lyrics || !Music.playing || lines.isEmpty()) -1 else { val p = Music.position + 0.15f; lines.indexOfLast { it.at <= p } }; if (at == line) return; val had = line; line = at
            val text = lines.getOrNull(at)?.text.orEmpty(); if (text.isEmpty()) { if (had != -1) stage.post { setWords(null) }; return }
            val w = min(wide, tall); val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Look.face(this@MoonsleeveWallpaper, 560); textSize = w * 0.062f; color = -1; letterSpacing = -0.02f; setShadowLayer(w * 0.02f, 0f, w * 0.004f, 0x99000000.toInt()) }
            val l = StaticLayout.Builder.obtain(text, 0, text.length, paint, (wide * 0.84f).toInt()).setAlignment(Layout.Alignment.ALIGN_CENTER).setMaxLines(3).setEllipsize(TextUtils.TruncateAt.END).build(); val pad = (w * 0.04f).toInt(); val b = Bitmap.createBitmap(wide, l.height + 2 * pad, Bitmap.Config.ARGB_8888); Canvas(b).apply { translate(wide * 0.08f, pad.toFloat()); l.draw(this) }; stage.post { setWords(b, 0.70f) }
        }
    }
    companion object {
        /** Puts the current song, its cards and its colours on a stage. */
        fun dress(stage: Stage) {
            val t = Music.track; val faces = Music.faces(); val front = Music.front; val look = Music.look
            stage.post {
                setCards(faces); val scene = if (t != null && look == 0) 1f else 0f; setTheme(if (look == 2 && t != null) Tone.shade(t.tone.wall, 0.8f) else 0xFF07090A.toInt(), scene, if (look == 2) 0.5f else 0.9f)
                if (t != null) { if (stageSong != t.key) { setScene(t.cover, t.tone.accent); bring(front) }; stageSong = t.key; setDisc(t.face) }
            }
        }
    }
}
