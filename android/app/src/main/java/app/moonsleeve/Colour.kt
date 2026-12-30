package app.moonsleeve

import android.graphics.Bitmap
import kotlin.math.*

/** Finds a strong colour in a cover and builds readable colours from it. The same rules as src/colour.js. */
class Tone(val hue: Float, val sat: Float, val accent: Int) {
    /** A deep version of the cover's colour that white text stays readable on. */
    val wall: Int by lazy {
        if (sat == 0f) 0xFF34343B.toInt() else { var l = 0.4f; val s = min(0.78f, sat); while (l > 0.08f && contrast(hsl(hue, s, l), -1) < 6f) l -= 0.01f; hsl(hue, s, l) }
    }
    companion object {
        val PLAIN = Tone(0f, 0f, 0xFFC9C9D1.toInt())
        fun of(b: Bitmap): Tone {
            val small = Bitmap.createScaledBitmap(b, 40, 40, true); val px = IntArray(1600); small.getPixels(px, 0, 40, 0, 0, 40, 40); return of(px)
        }
        fun of(px: IntArray): Tone {
            val w = FloatArray(24); val ss = FloatArray(24); val ll = FloatArray(24); val x = FloatArray(24); val y = FloatArray(24); var coloured = 0f; var light = 0f
            for (p in px) {
                val (h, s, l) = toHsl(p); light += l
                if (s < 0.18f || l < 0.08f || l > 0.94f) continue
                val k = s * (1 - abs(l - 0.52f) * 1.3f); if (k <= 0) continue
                val i = (h / 15).toInt() % 24; val a = h * PI.toFloat() / 180; w[i] += k; ss[i] += s * k; ll[i] += l * k; x[i] += cos(a) * k; y[i] += sin(a) * k; coloured += k
            }
            if (px.isEmpty() || coloured / px.size < 0.012f) return Tone(0f, 0f, if (light / max(1, px.size) > 0.5f) 0xFF8A8A92.toInt() else 0xFFC9C9D1.toInt())
            val i = w.indices.maxBy { w[it] }; val hue = ((atan2(y[i], x[i]) * 180 / PI.toFloat()) + 360) % 360
            val sat = (ss[i] / w[i]).coerceIn(0.55f, 0.92f); return Tone(hue, sat, hsl(hue, sat, (ll[i] / w[i]).coerceIn(0.45f, 0.62f)))
        }
        private fun toHsl(p: Int): Triple<Float, Float, Float> {
            val r = (p shr 16 and 255) / 255f; val g = (p shr 8 and 255) / 255f; val b = (p and 255) / 255f; val hi = max(r, max(g, b)); val lo = min(r, min(g, b)); val d = hi - lo; val l = (hi + lo) / 2
            if (d == 0f) return Triple(0f, 0f, l)
            val h = when (hi) { r -> ((g - b) / d + 6) % 6; g -> (b - r) / d + 2; else -> (r - g) / d + 4 }
            return Triple(h * 60, d / (1 - abs(2 * l - 1)), l)
        }
        fun hsl(h: Float, s: Float, l: Float): Int {
            fun f(n: Int): Int { val k = (n + h / 30) % 12; return (255 * (l - s * min(l, 1 - l) * max(-1f, min(k - 3, min(9 - k, 1f))))).roundToInt().coerceIn(0, 255) }
            return (255 shl 24) or (f(0) shl 16) or (f(8) shl 8) or f(4)
        }
        private fun luminance(c: Int): Float { fun v(i: Int): Float { val x = i / 255f; return if (x <= 0.04045f) x / 12.92f else ((x + 0.055f) / 1.055f).pow(2.4f) }; return 0.2126f * v(c shr 16 and 255) + 0.7152f * v(c shr 8 and 255) + 0.0722f * v(c and 255) }
        fun contrast(a: Int, b: Int): Float { val x = luminance(a); val y = luminance(b); return (max(x, y) + 0.05f) / (min(x, y) + 0.05f) }
        fun shade(c: Int, k: Float) = (255 shl 24) or (((c shr 16 and 255) * k).toInt() shl 16) or (((c shr 8 and 255) * k).toInt() shl 8) or ((c and 255) * k).toInt()
        fun fade(c: Int, alpha: Float) = (c and 0xFFFFFF) or ((alpha.coerceIn(0f, 1f) * 255).roundToInt() shl 24)
    }
}
