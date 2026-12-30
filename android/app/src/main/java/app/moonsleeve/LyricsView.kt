package app.moonsleeve

import android.content.Context
import android.graphics.*
import android.text.*
import android.text.style.ForegroundColorSpan
import android.view.View
import kotlin.math.*

/** Timed lyrics: the line being sung lights up word by word, the others wait softly around it. */
class LyricsView(c: Context) : View(c) {
    private val d = resources.displayMetrics.density; private val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Look.face(c, 600); textSize = 23 * resources.displayMetrics.scaledDensity; letterSpacing = -.02f }
    private var rows: List<StaticLayout> = emptyList(); private var tops = FloatArray(0); private var lines: List<Line> = emptyList(); private var shown: List<Line>? = null; private var at = -1; private var word = -1; private var y = 0f; private var now: StaticLayout? = null; private var last = 0L; private var lit = FloatArray(0)
    private val shade = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN) }
    fun set(l: List<Line>) { if (l === shown) return; shown = l; lines = l; at = -1; word = -1; y = 0f; now = null; build(); contentDescription = null; invalidate() }
    private fun row(t: CharSequence) = StaticLayout.Builder.obtain(t, 0, t.length, paint, max(1, width - paddingLeft - paddingRight)).setLineSpacing(0f, 1.06f).build()
    private fun build() { if (width == 0) return; rows = lines.map { row(it.text.ifEmpty { "• • •" }) }; tops = FloatArray(rows.size); var t = 0f; for (i in rows.indices) { tops[i] = t; t += rows[i].height + 13 * d }; lit = FloatArray(rows.size) { .34f }; now = null; word = -1 }
    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) { build(); shade.shader = LinearGradient(0f, 0f, 0f, h.toFloat(), intArrayOf(0, -1, -1, 0), floatArrayOf(0f, .16f, .78f, 1f), Shader.TileMode.CLAMP) }
    override fun onDraw(c: Canvas) {
        if (rows.isEmpty()) return; val t = System.nanoTime(); val dt = min(.05f, (t - last) / 1e9f); last = t; val sec = Music.position + .12f; val i = lines.indexOfLast { it.at <= sec }; if (i != at) { at = i; word = -1; now = null; contentDescription = lines.getOrNull(i)?.text }
        val k = max(i, 0); val to = tops[k] + rows[k].height / 2f; y += (to - y) * (1 - exp(-7 * dt)); if (abs(to - y) > height * 2) y = to
        if (i >= 0 && lines[i].text.isNotEmpty()) {
            val text = lines[i].text; val n = text.split(Regex("\\s+")).size; val span = min(7f, (lines.getOrNull(i + 1)?.at ?: (lines[i].at + 4)) - lines[i].at); val w = min(n, 1 + ((sec - lines[i].at) / min(.62f, span * .88f / n)).toInt())
            if (w != word) { word = w; var end = 0; var seen = 0; while (end < text.length) { if (text[end].isWhitespace() && !text[max(0, end - 1)].isWhitespace() && ++seen == w) break; end++ }; now = row(SpannableString(text).apply { setSpan(ForegroundColorSpan(-1), 0, end, 0); if (end < length) setSpan(ForegroundColorSpan(0x73FFFFFF), end, length, 0) }) }
        }
        val s = c.saveLayer(0f, 0f, width.toFloat(), height.toFloat(), null); c.save(); c.translate(paddingLeft.toFloat(), height * .42f - y)
        for (r in rows.indices) { val far = abs(r - k); lit[r] += ((if (r == i) 1f else max(.12f, .42f - far * .07f)) - lit[r]) * (1 - exp(-8 * dt)); if (tops[r] + rows[r].height < y - height || tops[r] > y + height) continue; c.save(); c.translate(0f, tops[r]); val l = if (r == i) now ?: rows[r] else rows[r]; paint.color = Tone.fade(-1, lit[r]); l.draw(c); c.restore() }
        c.restore(); c.drawRect(0f, 0f, width.toFloat(), height.toFloat(), shade); c.restoreToCount(s)
        if (isShown && Music.playing || abs(to - y) > .5f) postInvalidateOnAnimation()
    }
}
