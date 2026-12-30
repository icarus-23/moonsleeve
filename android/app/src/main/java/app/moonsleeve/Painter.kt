package app.moonsleeve

import android.opengl.*
import android.util.Log
import android.view.Surface

/** Draws a stage onto a surface on its own thread. fps is asked before every frame; 0 stops the drawing until wake(). */
class Painter(private val surface: Surface, private val stage: Stage, private val fps: () -> Int) : Thread("Moonsleeve picture") {
    private val lock = Object(); @Volatile private var running = true; private var size: Pair<Int, Int>? = null
    @Volatile var frames = 0; private set; private var counted = System.nanoTime()
    fun resize(w: Int, h: Int) { synchronized(lock) { size = w to h; lock.notifyAll() } }
    fun wake() { synchronized(lock) { lock.notifyAll() } }
    /** Waits until the last frame is done, because the surface is gone after this. */
    fun finish() { running = false; wake(); try { join(2000) } catch (_: InterruptedException) {} }

    override fun run() {
        val display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); val v = IntArray(2); EGL14.eglInitialize(display, v, 0, v, 1)
        fun config(samples: Int): EGLConfig? { val out = arrayOfNulls<EGLConfig>(1); val n = IntArray(1); EGL14.eglChooseConfig(display, intArrayOf(EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_SAMPLES, samples, EGL14.EGL_NONE), 0, out, 0, 1, n, 0); return if (n[0] > 0) out[0] else null }
        val c = config(0) ?: return // the shaders smooth their own edges
        val context = EGL14.eglCreateContext(display, c, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
        val target = try { EGL14.eglCreateWindowSurface(display, c, surface, intArrayOf(EGL14.EGL_NONE), 0) } catch (_: Exception) { EGL14.EGL_NO_SURFACE }
        try {
            if (target == EGL14.EGL_NO_SURFACE || !EGL14.eglMakeCurrent(display, target, target, context)) return
            stage.created(); var last = System.nanoTime(); var sized = false
            while (running) {
                val rate = fps(); val s = synchronized(lock) { size.also { size = null } }; if (s != null) { stage.resized(s.first, s.second); sized = true }
                if (rate <= 0 || !sized) { synchronized(lock) { if (running && size == null) lock.wait(1000) }; last = System.nanoTime(); continue }
                val now = System.nanoTime(); stage.frame(((now - last) / 1e9f).coerceIn(0.001f, 0.05f)); last = now
                if (!EGL14.eglSwapBuffers(display, target)) break; frames++; if (BuildConfig.DEBUG && frames % 150 == 0) { Log.d("Moonsleeve", "150 frames in ${(System.nanoTime() - counted) / 1000000} ms at $rate, beats ${stage.beats}, live ${stage.hears}"); counted = System.nanoTime() }
                val left = 1_000_000_000L / rate - (System.nanoTime() - now); if (left > 1_500_000 && rate < 60) sleep(left / 1_000_000)
            }
        } catch (e: Exception) { Log.e("Moonsleeve", "The picture stopped", e) } finally {
            EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); if (target != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, target); EGL14.eglDestroyContext(display, context); EGL14.eglReleaseThread()
        }
    }
}
