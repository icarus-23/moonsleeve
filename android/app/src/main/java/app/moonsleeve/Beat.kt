package app.moonsleeve

import android.media.audiofx.Visualizer
import kotlin.math.*

/** Finds beats in a stream of sound spectra. The same rules as src/beat.js. */
class BeatFinder(rate: Float, private val bins: Int) {
    private val hz = rate / 2 / bins; private val before = FloatArray(bins); private val history = ArrayDeque<Float>(); private var since = 1f
    val level = FloatArray(BANDS); private val peak = FloatArray(BANDS) { 1e-4f }; private val slow = FloatArray(BANDS)
    private val edges = FloatArray(BANDS + 1) { 40f * (9000f / 40f).pow(it / BANDS.toFloat()) }
    var loud = 0f; private set

    /** size: how strong each frequency is. Returns the beat's strength, or 0. */
    fun push(size: FloatArray, dt: Float): Float {
        since += dt; val top = min(bins, ceil(9000 / hz).toInt()); var flux = 0f; loud = 0f
        for (i in 1 until top) {
            val now = ln(1 + size[i] * 1000); val f = i * hz; loud += size[i]
            // Only sudden rises count, and the drum range counts most. A held bass note has no rise, so it isn't a beat.
            if (now > before[i]) flux += (now - before[i]) * (if (f < 160) 5f else if (f < 2500) 0.08f else 0.01f)
            before[i] = now
        }
        val n = history.size; val mean = if (n > 0) history.sum() / n else flux; val spread = if (n > 0) sqrt(history.fold(0f) { a, b -> a + (b - mean) * (b - mean) } / n) else 0f; var beat = 0f
        if (n > 20 && since > 0.24f && flux > mean + spread * 1.35f && flux > 0.6f && flux > history.max() * 0.42f) { beat = min(1f, 0.55f + (flux - mean) / (spread * 9 + 1e-6f)); since = 0f }
        history.addLast(flux); if (history.size > 90) history.removeFirst()
        for (b in 0 until BANDS) {
            val lo = max(1, floor(edges[b] / hz).toInt()); val hi = min(bins, max(lo + 1, ceil(edges[b + 1] / hz).toInt())); var s = 0f; for (i in lo until hi) s += size[i]; if (hi > lo) s /= hi - lo
            slow[b] += (s - slow[b]) * (1 - exp(-dt / 1.6f)); peak[b] = max(s, max(peak[b] * exp(-dt / 5), 1e-5f))
            val v = ((s - slow[b] * 0.7f) / (peak[b] - slow[b] * 0.7f + 1e-6f)).coerceIn(0f, 1f); level[b] += (v - level[b]) * (1 - exp(-dt * (if (v > level[b]) 45f else 8f)))
        }
        return beat
    }
    companion object { const val BANDS = 14 }
}

/** What the stage reads each frame. */
class Energy { @Volatile var beat = 0f; val bands = FloatArray(BeatFinder.BANDS); @Volatile var live = false }

/** Measures the sound the phone is playing. Nothing is recorded or kept. It never opens the microphone. */
class Listener {
    private var tap: Visualizer? = null; private var finder: BeatFinder? = null; private val wave = ByteArray(1024); private val last = ByteArray(1024); private var quiet = 0f; private var waited = 0f
    private val re = FloatArray(1024); private val im = FloatArray(1024); private val size = FloatArray(512)
    private val window = FloatArray(1024) { val x = 2 * PI.toFloat() * it / 1024; 0.42f - 0.5f * cos(x) + 0.08f * cos(2 * x) }
    var beats = 0; private set

    @Synchronized fun start(): Boolean {
        if (tap != null) return true
        return try { val v = Visualizer(0); v.captureSize = 1024; v.scalingMode = Visualizer.SCALING_MODE_NORMALIZED; v.enabled = true; tap = v; finder = BeatFinder(v.samplingRate / 1000f, 512); quiet = 9f; waited = 0f; true } catch (_: Throwable) { false }
    }
    @Synchronized fun stop() { try { tap?.enabled = false; tap?.release() } catch (_: Throwable) {}; tap = null }

    @Synchronized fun read(dt: Float, out: Energy) {
        val v = tap; val f = finder; if (v == null || f == null) { out.live = false; return }
        waited += dt; if (try { v.getWaveForm(wave) != Visualizer.SUCCESS } catch (_: Throwable) { true }) { out.live = false; return }
        if (wave.contentEquals(last)) { if (waited > 0.3f) { quiet += dt; out.live = quiet < 1.5f }; return } // no new sound since the last frame
        wave.copyInto(last)
        for (i in 0 until 1024) { re[i] = ((wave[i].toInt() and 255) - 128) / 128f * window[i]; im[i] = 0f }
        fft(re, im); for (i in 0 until 512) size[i] = hypot(re[i], im[i]) / 1024
        val beat = f.push(size, waited); quiet = if (f.loud < 0.004f) quiet + waited else 0f; waited = 0f
        if (beat > 0) { out.beat = max(out.beat, beat); beats++ }; f.level.copyInto(out.bands); out.live = quiet < 1.5f
    }
    companion object {
        fun fft(re: FloatArray, im: FloatArray) {
            val n = re.size; var j = 0
            for (i in 1 until n) { var bit = n shr 1; while (j and bit != 0) { j = j xor bit; bit = bit shr 1 }; j = j xor bit; if (i < j) { val a = re[i]; re[i] = re[j]; re[j] = a; val b = im[i]; im[i] = im[j]; im[j] = b } }
            var len = 2
            while (len <= n) {
                val a = -2 * PI.toFloat() / len
                for (k in 0 until len / 2) { val c = cos(a * k); val s = sin(a * k); var i = k; while (i < n) { val o = i + len / 2; val x = re[o] * c - im[o] * s; val y = re[o] * s + im[o] * c; re[o] = re[i] - x; im[o] = im[i] - y; re[i] += x; im[i] += y; i += len } }
                len = len shl 1
            }
        }
    }
}
