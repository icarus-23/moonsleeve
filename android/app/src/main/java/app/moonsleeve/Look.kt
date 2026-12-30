package app.moonsleeve

import android.content.Context
import android.graphics.*
import android.graphics.drawable.Drawable
import android.view.*
import android.view.animation.PathInterpolator
import android.widget.*
import kotlin.math.*

/** Type, glass and icons, as on the computer version. */
object Look {
    private val faces = HashMap<Int, Typeface>()
    fun face(c: Context, weight: Int): Typeface = faces.getOrPut(weight) { try { Typeface.Builder(c.assets, "archivo.ttf").setFontVariationSettings("'wght' $weight").build() } catch (_: Exception) { null } ?: Typeface.create("sans-serif-medium", Typeface.NORMAL) }
    val smooth = PathInterpolator(.2f, .8f, .2f, 1f)
    const val INK = -1; const val SOFT = 0xB8FFFFFF.toInt()
}

/** Dark clear glass: a tint, a soft sheen from the top left, and light caught on the edge. */
class Glass(private val round: Float, private val line: Float, var base: Int = 0x8C0E1011.toInt()) : Drawable() {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG); private val r = RectF()
    override fun draw(c: Canvas) {
        r.set(bounds); val q = min(round, r.height() / 2); p.style = Paint.Style.FILL; p.shader = null; p.color = base; c.drawRoundRect(r, q, q, p)
        p.color = -1; p.shader = LinearGradient(r.left, r.top, r.left + r.width() * .55f, r.top + max(r.height(), r.width() * .5f), intArrayOf(0x26FFFFFF, 0x10FFFFFF, 0x05FFFFFF), floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP); c.drawRoundRect(r, q, q, p)
        r.inset(line / 2, line / 2); p.style = Paint.Style.STROKE; p.strokeWidth = line; p.shader = LinearGradient(r.left, r.top, r.left + r.width() * .4f, r.bottom, intArrayOf(0x85FFFFFF.toInt(), 0x1CFFFFFF, 0x40FFFFFF), floatArrayOf(0f, .5f, 1f), Shader.TileMode.CLAMP); c.drawRoundRect(r, q, q, p)
    }
    override fun getOutline(o: Outline) { o.setRoundRect(bounds, min(round, bounds.height() / 2f)); o.alpha = 0f }
    override fun setAlpha(a: Int) {}; override fun setColorFilter(f: ColorFilter?) {}
    @Deprecated("Deprecated in Java") override fun getOpacity() = PixelFormat.TRANSLUCENT
}

/** An icon from a simple path on a 24 by 24 grid. */
class Icon(c: Context, private var shape: Path, label: String, private val scale: Float = .4f, private val solid: Boolean = false) : View(c) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG); private val m = Matrix(); private val out = Path()
    init { contentDescription = label; isClickable = true; isFocusable = true; press(this) }
    fun set(s: Path, label: String) { shape = s; contentDescription = label; invalidate() }
    override fun getAccessibilityClassName(): CharSequence = Button::class.java.name
    override fun onDraw(c: Canvas) {
        val s = min(width, height).toFloat(); p.style = Paint.Style.FILL; p.color = if (solid) -1 else 0x1CFFFFFF; c.drawCircle(width / 2f, height / 2f, s / 2, p)
        val k = s * scale / 24; m.setScale(k, k); m.postTranslate(width / 2f - 12 * k, height / 2f - 12 * k); shape.transform(m, out); p.color = if (solid) 0xFF0B0B0E.toInt() else -1; c.drawPath(out, p)
    }
    companion object {
        private fun rects(vararg r: Float) = Path().apply { for (i in r.indices step 4) addRect(r[i], r[i + 1], r[i + 2], r[i + 3], Path.Direction.CW) }
        private fun tri(p: Path, vararg v: Float) = p.apply { moveTo(v[0], v[1]); lineTo(v[2], v[3]); lineTo(v[4], v[5]); close() }
        fun play() = tri(Path(), 7f, 4.5f, 7f, 19.5f, 19.5f, 12f); fun pause() = rects(6.6f, 5f, 10.4f, 19f, 13.6f, 5f, 17.4f, 19f)
        fun back() = tri(rects(5.5f, 5f, 8.1f, 19f), 19f, 5f, 19f, 19f, 9.2f, 12f); fun next() = tri(rects(15.9f, 5f, 18.5f, 19f), 5f, 5f, 5f, 19f, 14.8f, 12f)
        fun less() = rects(5f, 10.7f, 19f, 13.3f); fun more() = rects(5f, 10.7f, 19f, 13.3f, 10.7f, 5f, 13.3f, 10.7f, 10.7f, 13.3f, 13.3f, 19f)
        /** Every button answers the finger at once. */
        @android.annotation.SuppressLint("ClickableViewAccessibility")
        fun press(v: View) { v.setOnTouchListener { x, e -> when (e.actionMasked) { MotionEvent.ACTION_DOWN -> x.animate().scaleX(.93f).scaleY(.93f).setDuration(70).start(); MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> x.animate().scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(Look.smooth).start() }; false } }
    }
}

/** The song's position or the volume: a line you can drag. */
class Slide(c: Context, label: String, private val thick: Float, private val steps: Int, private val onSet: (Float) -> Unit) : View(c) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG); var held = false; private set; var at = 0f; set(v) { if (!held && abs(v - field) > .0005f) { field = v; invalidate() } }
    var usable = true
    init { contentDescription = label; isFocusable = true }
    override fun onDraw(c: Canvas) { val y = height / 2f; val r = thick / 2; val end = r + (width - thick) * at.coerceIn(0f, 1f); p.strokeCap = Paint.Cap.ROUND; p.strokeWidth = thick; p.color = 0x33FFFFFF; c.drawLine(r, y, width - r, y, p); p.color = -1; c.drawLine(r, y, end, y, p); if (usable) c.drawCircle(end, y, thick * (if (held) 2.2f else 1.5f), p) }
    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (!usable) return false; val v = ((e.x - thick / 2) / (width - thick)).coerceIn(0f, 1f)
        when (e.actionMasked) { MotionEvent.ACTION_DOWN -> { parent.requestDisallowInterceptTouchEvent(true); held = false; at = v; held = true; invalidate() }; MotionEvent.ACTION_MOVE -> { held = false; at = v; held = true; if (steps > 0) onSet(v) }; MotionEvent.ACTION_UP -> { held = false; at = v; invalidate(); onSet(v); performClick() }; MotionEvent.ACTION_CANCEL -> { held = false; invalidate() } }
        return true
    }
    override fun performClick(): Boolean { super.performClick(); return true }
    override fun onInitializeAccessibilityNodeInfo(i: android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(i); i.className = SeekBar::class.java.name; i.rangeInfo = android.view.accessibility.AccessibilityNodeInfo.RangeInfo.obtain(android.view.accessibility.AccessibilityNodeInfo.RangeInfo.RANGE_TYPE_FLOAT, 0f, 100f, at * 100); if (usable) { i.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD); i.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD) } }
    override fun performAccessibilityAction(a: Int, b: android.os.Bundle?): Boolean { val d = when (a) { android.view.accessibility.AccessibilityNodeInfo.ACTION_SCROLL_FORWARD -> .06f; android.view.accessibility.AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD -> -.06f; else -> return super.performAccessibilityAction(a, b) }; at = (at + d).coerceIn(0f, 1f); onSet(at); return true }
}
