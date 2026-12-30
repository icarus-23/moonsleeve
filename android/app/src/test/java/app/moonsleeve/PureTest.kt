package app.moonsleeve

import org.junit.Assert.*
import org.junit.Test
import kotlin.math.*

class PureTest {
    @Test fun videoNames() {
        assertEquals("Song" to "Singer", Names.tidyVideo("Singer - Song (Official Music Video)", "SingerVEVO")); assertEquals("Song" to "Singer", Names.tidyVideo("Song | Film | Actor", "Singer - Topic")); assertTrue(Names.musicChannel("Singer - Topic")); assertFalse(Names.musicChannel("Excel Lessons"))
    }
    @Test fun sameNames() {
        assertTrue(Names.same("Déjà Vu (feat. Someone)", "deja vu")); assertTrue(Names.same("The Singers", "singers")); assertFalse(Names.same("Me at the zoo", "Zoo York")); assertFalse(Names.same("", "")); assertTrue(Names.same("আমার গান", "আমার গান")); assertFalse(Names.same("আমার গান", "তোমার গান"))
    }
    @Test fun imageHosts() { assertTrue(Names.allowedImage("https://i.scdn.co/image/ab")); assertFalse(Names.allowedImage("http://i.scdn.co/image/ab")); assertFalse(Names.allowedImage("https://i.scdn.co.evil.example/x")); assertFalse(Names.allowedImage("https://i.scdn.co@evil.example/x")); assertFalse(Names.allowedImage("file:///etc/hosts")) }
    @Test fun timedLyrics() { val l = Lyrics.readTimed("[00:12.50]second\n[00:01.00][00:20.00]<00:01.2>twice\nno time\n[00:15.00]"); assertEquals(listOf(1f, 12.5f, 15f, 20f), l.map { it.at }); assertEquals(listOf("twice", "second", "", "twice"), l.map { it.text }) }
    @Test fun colours() { val red = Tone.of(IntArray(1600) { 0xFFC02020.toInt() }); assertTrue(red.hue < 12 || red.hue > 348); assertTrue(Tone.contrast(red.wall, -1) >= 5.9f); assertEquals(0f, Tone.of(IntArray(1600) { 0xFF808080.toInt() }).sat) }
    @Test fun spectrum() { val re = FloatArray(1024) { sin(2 * PI.toFloat() * 32 * it / 1024) }; val im = FloatArray(1024); Listener.fft(re, im); val m = FloatArray(512) { hypot(re[it], im[it]) }; assertEquals(32, m.indices.maxBy { m[it] }); assertEquals(512f, m[32], 1f) }
    @Test fun beats() {
        fun count(level: (Float) -> Float): Int { val f = BeatFinder(44100f, 512); var n = 0; for (i in 0 until 600) { val s = FloatArray(512) { b -> .001f + if (b in 1..3) level(i / 60f) else 0f }; if (f.push(s, 1 / 60f) > 0) n++ }; return n }
        assertTrue(count { t -> .25f * exp(-(t % .5f) * 14) } in 17..20); assertEquals("a held note has no beat", 0, count { .25f })
    }
}
