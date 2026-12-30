package app.moonsleeve

import android.graphics.Bitmap
import android.opengl.GLES30.*
import android.opengl.GLUtils
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.math.*

const val SLOTS = 14
private const val TAU = 2 * PI.toFloat()
private const val RADIUS = 3.72f; private const val TURN = 0.98f; private const val LEAN = -0.16f; private const val RING_Y = 0.1f
private const val CARD = 1.72f; private const val SHADOW = 0.42f; private const val FOV = 44f
private fun damp(a: Float, b: Float, rate: Float, dt: Float) = a + (b - a) * (1 - exp(-rate * dt))
private fun ease(t: Float) = if (t < 0.5f) 4 * t * t * t else 1 - (-2 * t + 2).pow(3) / 2
private fun mix(a: Float, b: Float, t: Float) = a + (b - a) * t
private fun rgb(c: Int) = floatArrayOf((c shr 16 and 255) / 255f, (c shr 8 and 255) / 255f, (c and 255) / 255f)

/** What a card shows. key says whether it is still the same picture. */
class Face(val key: String, val accent: Int, val picture: Bitmap)

/**
 * The moving picture: a ring of glass tiles around a record, drawn the way src/stage.js draws it.
 * Everything runs on the drawing thread. Other threads hand over work with post { }.
 */
class Stage(private val energy: Energy) {
    private val jobs = ConcurrentLinkedQueue<Stage.() -> Unit>()
    fun post(job: Stage.() -> Unit) { jobs.add(job) }
    var onFrame: ((Float) -> Unit)? = null

    private class Program(val id: Int) { val at = HashMap<String, Int>(); fun u(n: String) = at.getOrPut(n) { glGetUniformLocation(id, n) } }
    /** A picture on the graphics chip. It is sent again when the screen gives us a new surface. */
    private inner class Tex(val bitmap: Bitmap, val smooth: Boolean, val mirror: Boolean = false) {
        private var id = 0; private var era = -1
        fun bind(unit: Int) {
            glActiveTexture(GL_TEXTURE0 + unit)
            if (era == this@Stage.era) { glBindTexture(GL_TEXTURE_2D, id); return }
            val n = IntArray(1); glGenTextures(1, n, 0); id = n[0]; era = this@Stage.era; glBindTexture(GL_TEXTURE_2D, id); GLUtils.texImage2D(GL_TEXTURE_2D, 0, bitmap, 0)
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, if (smooth) GL_LINEAR_MIPMAP_LINEAR else GL_LINEAR); val w = if (mirror) GL_MIRRORED_REPEAT else GL_CLAMP_TO_EDGE; glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, w); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, w)
            if (smooth) { glGenerateMipmap(GL_TEXTURE_2D); if (sharp > 1) glTexParameterf(GL_TEXTURE_2D, 0x84FE, min(8f, sharp)) }
        }
        fun drop() { if (era == this@Stage.era) glDeleteTextures(1, intArrayOf(id), 0); era = -1 }
    }
    private class Card { var key: String? = null; var next: Face? = null; var swap = 1f; var delay = 0f; var leaving = false; var shown = 0f; var pulse = 0f; var open = 0f; var accent = FloatArray(3); val model = FloatArray(16); var depth = 0f; var fade = 0f; var o = 0f }

    private var era = 0; private var sharp = 0f
    private lateinit var cardP: Program; private lateinit var discP: Program; private lateinit var sceneP: Program; private lateinit var wordsP: Program
    private var strip = 0; private var quad = 0
    private var w = 1; private var h = 1; private var rect: FloatArray? = null
    private var vx = 0f; private var vy = 0f; private var vz = 9f; private var vl = 0f; private var tx = 0f; private var ty = 0f; private var tz = 9f; private var tl = 0f; private var placed = false
    private val cards = Array(SLOTS) { Card() }; private val faces = arrayOfNulls<Tex>(SLOTS)
    private val blank by lazy { Tex(Bitmap.createBitmap(intArrayOf(0xFF141416.toInt()), 1, 1, Bitmap.Config.ARGB_8888), false) }
    private var sceneA: Tex? = null; private var sceneB: Tex? = null; private var sceneNext: Tex? = null; private var sceneMix = 0f; private val acc = rgb(0xFF8890A0.toInt()); private var accTo = acc.copyOf(); private var sceneTime = 0f
    private var sceneOn = 0f; private var sceneTo = 0f; private var silk = 0f; private var silkTo = 0f; private val bg = rgb(0xFF07090A.toInt()); private var bgTo = bg.copyOf()
    private var disc: Tex? = null; private var discKey: String? = null; private var discNext: Face? = null; private var discAccent = FloatArray(3); private var discShown = 0f; private var discTurn = 0f; private val discModel = FloatArray(16)
    private var words: Tex? = null; private var wordsNext: Bitmap? = null; private var wordsWaiting = false; private var wordsFade = 0f; private var wordsY = 0.66f
    private var spin = 0f; private var spinSpeed = 0.1f; private var push = 0f; private var owed = 0f; private var time = 0f; private var kick = 0f; private var dim = 0f
    var playing = false; var calm = false; private var open = -1
    /** The song whose scene is showing. */
    var stageSong: String? = null
    var beats = 0; private set; val hears get() = energy.live
    private val view = FloatArray(16); private val proj = FloatArray(16); private val basis = FloatArray(16); private val a = FloatArray(16); private val b = FloatArray(16); private val pv = FloatArray(16)

    /* ---------- What the app tells it (inside post { }) ---------- */
    fun setCards(list: List<Face?>) { var order = 0; list.forEachIndexed { i, f -> val c = cards[i]; if (f == null) { c.next = null; if (c.key != null && !c.leaving) { c.leaving = true; if (c.swap >= 0.5f) c.swap = 0f }; return@forEachIndexed }; c.leaving = false; if ((c.next?.key ?: c.key) == f.key) return@forEachIndexed; c.next = f; c.delay = order++ * 0.055f; if (c.swap >= 1) c.swap = 0f } }
    fun setDisc(f: Face) { if ((discNext?.key ?: discKey) != f.key) discNext = f }
    fun setScene(cover: Bitmap, accent: Int) { sceneNext?.drop(); sceneNext = Tex(blurred(cover), false, true); accTo = rgb(accent) }
    fun setTheme(back: Int, scene: Float, silk: Float) { bgTo = rgb(back); sceneTo = scene; silkTo = silk }
    fun setWords(b: Bitmap?, y: Float = wordsY) { wordsNext = b; wordsWaiting = true; wordsY = y }
    fun bring(i: Int) { val gap = (((i / SLOTS.toFloat()) * TAU - (3.5f + 1.2f * vl) - spin) % TAU + TAU) % TAU; owed = if (gap < 0.5f && !calm) gap + TAU else gap }
    fun nudge(x: Float) { push = (push + x).coerceIn(-5f, 5f) }
    fun openCard(i: Int) { open = i }
    fun place(x: Float, y: Float, w: Float, h: Float) { rect = floatArrayOf(x, y, w, h); fit() }
    /** The card under a finger, or -1. */
    fun pick(x: Float, y: Float): Int {
        Matrix.multiplyMM(pv, 0, proj, 0, view, 0); val unit = h / (2 * tan(FOV * PI.toFloat() / 360)); var best = -1; var near = Float.MAX_VALUE; val p = FloatArray(4)
        cards.forEachIndexed { i, c -> if (c.shown > 0.5f) { Matrix.multiplyMV(p, 0, pv, 0, floatArrayOf(c.model[12], c.model[13], c.model[14], 1f), 0); val sx = (p[0] / p[3] + 1) / 2 * w; val sy = (1 - p[1] / p[3]) / 2 * h; val side = hypot(c.model[4], hypot(c.model[5], c.model[6])) * CARD / 2 * unit / p[3]; if (abs(x - sx) < side && abs(y - sy) < side && c.depth < near) { near = c.depth; best = i } } }
        return best
    }

    /* ---------- The surface ---------- */
    fun created() {
        era++; val m = FloatArray(1); if (glGetString(GL_EXTENSIONS)?.contains("texture_filter_anisotropic") == true) glGetFloatv(0x84FF, m, 0); sharp = m[0]
        cardP = program(Shaders.CARD_V, Shaders.CARD_F); discP = program(Shaders.PLANE_V, Shaders.DISC_F); sceneP = program(Shaders.SCENE_V, Shaders.SCENE_F); wordsP = program(Shaders.PLANE_V, Shaders.WORDS_F)
        val side = CARD + 2 * SHADOW; strip = mesh(28, side, side); quad = mesh(1, 2f, 2f)
        glDisable(GL_DEPTH_TEST); glDisable(GL_CULL_FACE); glBlendFuncSeparate(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA, GL_ONE, GL_ONE_MINUS_SRC_ALPHA)
    }
    fun resized(w: Int, h: Int) { this.w = max(1, w); this.h = max(1, h); glViewport(0, 0, w, h); fit() }
    private fun fit() {
        val r = rect ?: floatArrayOf(0f, 0f, w.toFloat(), h.toFloat()); val q = ((r[2] / r[3] - 0.95f) / 1f).coerceIn(0f, 1f); val t = q * q * (3 - 2 * q)
        val scale = min(r[3] / mix(7.5f, 5.7f, t), r[2] / mix(5.9f, 9.6f, t)); tx = r[0] + r[2] / 2 - w / 2f; ty = r[1] + r[3] / 2 - h / 2f; tz = h / (2 * tan(FOV * PI.toFloat() / 360) * scale); tl = t
        if (!placed) { vx = tx; vy = ty; vz = tz; vl = tl; placed = true }
    }
    private fun shader(kind: Int, text: String): Int { val s = glCreateShader(kind); glShaderSource(s, text); glCompileShader(s); val ok = IntArray(1); glGetShaderiv(s, GL_COMPILE_STATUS, ok, 0); check(ok[0] != 0) { "Drawing program: ${glGetShaderInfoLog(s)}" }; return s }
    private fun program(v: String, f: String): Program { val p = glCreateProgram(); glAttachShader(p, shader(GL_VERTEX_SHADER, v)); glAttachShader(p, shader(GL_FRAGMENT_SHADER, f)); glBindAttribLocation(p, 0, "position"); glBindAttribLocation(p, 1, "uv"); glLinkProgram(p); val ok = IntArray(1); glGetProgramiv(p, GL_LINK_STATUS, ok, 0); check(ok[0] != 0) { "Drawing program: ${glGetProgramInfoLog(p)}" }; return Program(p) }
    private fun mesh(cols: Int, w: Float, h: Float): Int {
        val d = ByteBuffer.allocateDirect((cols + 1) * 2 * 20).order(ByteOrder.nativeOrder()).asFloatBuffer(); for (i in 0..cols) for (v in 0..1) d.put(floatArrayOf((i / cols.toFloat() - 0.5f) * w, (v - 0.5f) * h, 0f, i / cols.toFloat(), v.toFloat())); d.position(0)
        val n = IntArray(2); glGenVertexArrays(1, n, 0); glGenBuffers(1, n, 1); glBindVertexArray(n[0]); glBindBuffer(GL_ARRAY_BUFFER, n[1]); glBufferData(GL_ARRAY_BUFFER, d.capacity() * 4, d, GL_STATIC_DRAW); glEnableVertexAttribArray(0); glVertexAttribPointer(0, 3, GL_FLOAT, false, 20, 0); glEnableVertexAttribArray(1); glVertexAttribPointer(1, 2, GL_FLOAT, false, 20, 12); return n[0]
    }

    /* ---------- One frame ---------- */
    fun frame(dt: Float) { while (true) { (jobs.poll() ?: break).invoke(this) }; onFrame?.invoke(dt); step(dt); draw() }

    private fun step(dt: Float) {
        time += dt; val soft = if (calm) 0.25f else 1f
        val beat = energy.beat; if (beat > 0) { beats++; energy.beat = 0f; kick = min(1f, max(kick, 0.35f) + 0.65f * beat); push += 0.32f * beat * soft }
        kick = damp(kick, 0f, 6.5f, dt); push = damp(push, 0f, 1.5f, dt); spinSpeed = damp(spinSpeed, if (open >= 0) 0.01f else (if (playing) 0.085f else 0.022f) * soft, 1.6f, dt)
        val sweep = owed * (1 - exp(-3.2f * dt)); owed -= sweep; spin = (spin + (spinSpeed + push) * dt + sweep) % TAU; dim = damp(dim, if (open >= 0) 0.62f else 0f, 5f, dt)
        for (i in 0..2) { bg[i] = damp(bg[i], bgTo[i], 2.6f, dt); acc[i] = damp(acc[i], accTo[i], 2.4f, dt) }
        if (sceneNext != null && sceneMix == 0f) { sceneB = sceneNext; sceneNext = null; sceneMix = 0.001f }
        if (sceneMix > 0) { sceneMix = min(1f, sceneMix + dt / 1.1f); if (sceneMix == 1f) { sceneA?.drop(); sceneA = sceneB; sceneB = null; sceneMix = 0f } }
        sceneOn = damp(sceneOn, sceneTo, 3f, dt); silk = damp(silk, silkTo, 3f, dt); sceneTime += dt * (if (calm) 0.2f else if (playing) 1f else 0.35f)
        vx = damp(vx, tx, 5f, dt); vy = damp(vy, ty, 5f, dt); vz = damp(vz, tz, 5f, dt); vl = damp(vl, tl, 5f, dt); val shut = 1 - dim / 0.62f

        Matrix.setIdentityM(basis, 0); Matrix.rotateM(basis, 0, Math.toDegrees((LEAN - 0.86f * vl).toDouble()).toFloat(), 1f, 0f, 0f); Matrix.rotateM(basis, 0, Math.toDegrees((TURN - 0.72f * vl).toDouble()).toFloat(), 0f, 1f, 0f)
        Matrix.perspectiveM(proj, 0, FOV, w / h.toFloat(), 0.1f, 60f); proj[8] -= 2 * vx * shut / w; proj[9] += 2 * vy * shut / h
        val cx = sin(time * 0.21f) * 0.16f * soft; val cy = cos(time * 0.17f) * 0.1f * soft; val cz = vz * (1 - kick * 0.025f * soft); Matrix.setLookAtM(view, 0, cx, cy, cz, 0f, 0f, 0f, 0f, 1f, 0f)

        // The record in the middle
        val n = discNext
        if (n != null) { discShown = if (discKey != null) max(0f, discShown - dt / 0.24f) else 0f; if (discShown == 0f) { disc?.drop(); disc = Tex(n.picture, true); discAccent = rgb(n.accent); discKey = n.key; discNext = null } } else if (discKey != null) discShown = min(1f, discShown + dt / 0.7f)
        discTurn = (discTurn + dt * (if (playing) 1.15f else 0.05f) * soft) % TAU; val grow = 1 - (1 - discShown).pow(4); val ds = max(0.001f, 0.72f + 0.28f * grow) * (1 + kick * 0.055f * soft) * 1.5f
        Matrix.setIdentityM(discModel, 0); Matrix.translateM(discModel, 0, 0f, RING_Y, 0f); Matrix.rotateM(discModel, 0, -9.2f, 1f, 0f, 0f); Matrix.rotateM(discModel, 0, 6.9f, 0f, 1f, 0f); Matrix.scaleM(discModel, 0, ds, ds, ds)
        cards.forEachIndexed { i, c -> placeCard(c, i, dt, soft) }

        if (wordsWaiting) { wordsFade = max(0f, wordsFade - dt / 0.18f); if (wordsFade == 0f) { words?.drop(); words = wordsNext?.let { Tex(it, false) }; wordsNext = null; wordsWaiting = false } } else if (words != null) wordsFade = min(1f, wordsFade + dt / 0.3f)
    }

    private fun placeCard(c: Card, i: Int, dt: Float, soft: Float) {
        val n = c.next
        if (n != null) { if (c.delay > 0) c.delay -= dt else { c.swap += dt / 0.46f; if (c.swap >= 0.5f) { faces[i]?.drop(); faces[i] = Tex(n.picture, true); c.accent = rgb(n.accent); c.key = n.key; c.next = null } } }
        else if (c.leaving) { c.swap += dt / 0.46f; if (c.swap >= 0.5f) { c.key = null; c.leaving = false; c.swap = 1f } }
        else if (c.key != null && c.swap < 1) c.swap = min(1f, c.swap + dt / 0.46f)
        val half = if (c.swap < 0.5f) 1 - ease(c.swap * 2) else ease((c.swap - 0.5f) * 2); c.shown = if (c.key != null) half else 0f
        // Every card follows its own part of the sound, from bass to treble, so the ring moves like an equaliser.
        c.pulse = damp(c.pulse, if (energy.live && playing) energy.bands[(i * 5) % SLOTS] else 0f, 22f, dt)
        val angle = i / SLOTS.toFloat() * TAU - spin; val out = RADIUS * (1 + kick * 0.035f * soft); val p = FloatArray(4); Matrix.multiplyMV(p, 0, basis, 0, floatArrayOf(cos(angle) * out, sin(angle) * out, 0f, 1f), 0)
        val y = p[1] + RING_Y + sin(time * 0.45f + i * 0.9f) * 0.018f * soft; val near = ((p[2] + 4) / 8).coerceIn(0f, 1f); val yaw = -0.5f * cos(angle) + (1 - half) * 1.35f
        val size = (0.62f + near * 0.34f) * (0.35f + 0.65f * c.shown) * (1 + (kick * 0.045f + c.pulse * 0.085f) * soft)
        c.open = damp(c.open, if (open == i) 1f else 0f, 6f, dt); if (c.open < 0.001f) c.open = 0f; val o = ease(min(1f, c.open)); c.o = o; val front = vz - 4.4f * max(1f, 1.2f * h / w); val s = mix(size, 1.02f, o)
        Matrix.setIdentityM(c.model, 0); Matrix.translateM(c.model, 0, mix(p[0], 0f, o), mix(y, 0.42f, o), mix(p[2], front, o)); Matrix.rotateM(c.model, 0, Math.toDegrees((0.05 * sin(angle) * (1 - o))).toFloat(), 1f, 0f, 0f); Matrix.rotateM(c.model, 0, Math.toDegrees((yaw * (1 - o)).toDouble()).toFloat(), 0f, 1f, 0f); Matrix.scaleM(c.model, 0, s, s, s)
        c.fade = min(1f, c.shown * 1.6f); c.depth = -(view[2] * c.model[12] + view[6] * c.model[13] + view[10] * c.model[14] + view[14])
    }

    private fun draw() {
        glClearColor(bg[0], bg[1], bg[2], 1f); glClear(GL_COLOR_BUFFER_BIT); glDisable(GL_BLEND)
        var p = sceneP; glUseProgram(p.id); (sceneA ?: blank).bind(0); (sceneB ?: sceneA ?: blank).bind(1); glUniform1i(p.u("uA"), 0); glUniform1i(p.u("uB"), 1)
        glUniform3fv(p.u("uBg"), 1, bg, 0); glUniform3fv(p.u("uAcc"), 1, acc, 0); glUniform1f(p.u("uMix"), sceneMix); glUniform1f(p.u("uScene"), sceneOn); glUniform1f(p.u("uSilk"), silk); glUniform1f(p.u("uTime"), sceneTime); glUniform1f(p.u("uAspect"), w / h.toFloat()); glUniform1f(p.u("uBeat"), kick)
        glBindVertexArray(quad); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); glEnable(GL_BLEND)
        // Far things first, the opened card last.
        val order = cards.indices.filter { cards[it].shown > 0.01f }.sortedWith(compareBy<Int> { cards[it].o > 0.02f }.thenByDescending { cards[it].depth }); val middle = -(view[6] * RING_Y + view[14]); var drawn = false; val soft = if (calm) 0.25f else 1f
        for (i in order) { if (!drawn && (cards[i].depth < middle || cards[i].o > 0.02f)) { drawDisc(soft); drawn = true }; drawCard(i, soft) }
        if (!drawn) drawDisc(soft)
        words?.let { t -> if (wordsFade > 0) { p = wordsP; glUseProgram(p.id); t.bind(0); glUniform1i(p.u("uMap"), 0); glUniform1f(p.u("uFade"), wordsFade); Matrix.setIdentityM(a, 0); glUniformMatrix4fv(p.u("viewMatrix"), 1, false, a, 0); glUniformMatrix4fv(p.u("projectionMatrix"), 1, false, a, 0); Matrix.translateM(a, 0, 0f, 1 - 2 * wordsY, 0f); Matrix.scaleM(a, 0, 1f, t.bitmap.height / t.bitmap.width.toFloat() * w / h, 1f); glUniformMatrix4fv(p.u("modelMatrix"), 1, false, a, 0); glBindVertexArray(quad); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4) } }
    }
    private fun matrices(p: Program, model: FloatArray) { glUniformMatrix4fv(p.u("modelMatrix"), 1, false, model, 0); glUniformMatrix4fv(p.u("viewMatrix"), 1, false, view, 0); glUniformMatrix4fv(p.u("projectionMatrix"), 1, false, proj, 0) }
    private fun drawDisc(soft: Float) {
        if (discShown <= 0.01f) return; val p = discP; glUseProgram(p.id); matrices(p, discModel); (disc ?: blank).bind(0); glUniform1i(p.u("uMap"), 0); glUniform1f(p.u("uFade"), min(1f, discShown * 1.6f)); glUniform1f(p.u("uDim"), dim); glUniform1f(p.u("uTurn"), discTurn); glUniform1f(p.u("uTime"), time); glUniform1f(p.u("uBeat"), kick * soft); glUniform1f(p.u("uHas"), if (disc != null) 1f else 0f); glUniform3fv(p.u("uBg"), 1, bg, 0); glUniform3fv(p.u("uAccent"), 1, discAccent, 0); glBindVertexArray(quad); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4)
    }
    private fun drawCard(i: Int, soft: Float) {
        val c = cards[i]; val p = cardP; glUseProgram(p.id); matrices(p, c.model); (faces[i] ?: blank).bind(0); glUniform1i(p.u("uMap"), 0); glUniform3fv(p.u("uAccent"), 1, c.accent, 0); glUniform3fv(p.u("uBg"), 1, bg, 0); glUniform3f(p.u("uGlow"), 1f, 1f, 1f); glUniform3f(p.u("uLight"), 0f, RING_Y, 0f)
        glUniform1f(p.u("uFade"), c.fade); glUniform1f(p.u("uOpen"), c.o); glUniform1f(p.u("uFlat"), c.o * 0.8f); glUniform1f(p.u("uDim"), dim); glUniform1f(p.u("uPulse"), kick * soft); glUniform1f(p.u("uHover"), 0f); glUniform1f(p.u("uEdge"), 0f); glUniform1f(p.u("uZ"), vz); glBindVertexArray(strip); glDrawArrays(GL_TRIANGLE_STRIP, 0, 58)
    }

    companion object {
        /** The cover, small and very soft, for the scene behind the ring. */
        fun blurred(cover: Bitmap): Bitmap {
            val n = 96; val s = Bitmap.createScaledBitmap(cover, n, n, true); var p = IntArray(n * n); s.getPixels(p, 0, n, 0, 0, n, n); val r = 5
            repeat(3) { for (along in 0..1) { val q = IntArray(n * n); for (y in 0 until n) for (x in 0 until n) { var R = 0; var G = 0; var B = 0; for (k in -r..r) { val c = if (along == 0) p[y * n + (x + k).coerceIn(0, n - 1)] else p[(y + k).coerceIn(0, n - 1) * n + x]; R += c shr 16 and 255; G += c shr 8 and 255; B += c and 255 }; val m = 2 * r + 1; q[y * n + x] = (255 shl 24) or (R / m shl 16) or (G / m shl 8) or (B / m) }; p = q } }
            return Bitmap.createBitmap(p, n, n, Bitmap.Config.ARGB_8888)
        }
    }
}
