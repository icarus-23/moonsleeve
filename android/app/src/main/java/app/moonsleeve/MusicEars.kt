package app.moonsleeve

import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.*
import android.os.SystemClock
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** Android lets only an app with notification access see which song is playing. Moonsleeve ignores the notifications themselves. */
class MusicEars : NotificationListenerService() {
    private val manager by lazy { getSystemService(MediaSessionManager::class.java) }; private val me by lazy { ComponentName(this, MusicEars::class.java) }
    private val heard = HashMap<MediaSession.Token, Pair<MediaController, MediaController.Callback>>(); private var shown: MediaSession.Token? = null; private var on = false
    private val changed = MediaSessionManager.OnActiveSessionsChangedListener { follow(it ?: emptyList()) }

    override fun onListenerConnected() { Music.open(this); if (on) return; on = true; try { manager.addOnActiveSessionsChangedListener(changed, me, Music.main); follow(manager.getActiveSessions(me)) } catch (_: SecurityException) { on = false } }
    override fun onListenerDisconnected() { stop() }
    override fun onDestroy() { stop(); super.onDestroy() }
    override fun onNotificationPosted(n: StatusBarNotification?) {}
    private fun stop() { if (!on) return; on = false; manager.removeOnActiveSessionsChangedListener(changed); follow(emptyList()) }

    private fun follow(list: List<MediaController>) {
        val now = list.filter { it.packageName in APPS }.associateBy { it.sessionToken }
        for (t in heard.keys.filter { it !in now }) heard.remove(t)?.let { (c, b) -> c.unregisterCallback(b) }
        for ((t, c) in now) if (t !in heard) { val b = object : MediaController.Callback() { override fun onPlaybackStateChanged(s: PlaybackState?) = choose(); override fun onMetadataChanged(m: MediaMetadata?) = choose(); override fun onQueueChanged(q: MutableList<MediaSession.QueueItem>?) = choose() }; c.registerCallback(b, Music.main); heard[t] = c to b }
        choose()
    }
    private fun MediaController.isOn() = playbackState?.state.let { it == PlaybackState.STATE_PLAYING || it == PlaybackState.STATE_BUFFERING }

    /** The app that plays leads. When none does, the last one stays. */
    private fun choose() {
        val all = heard.values.map { it.first }; val usable = all.filter { it.metadata != null && !isAd(it.metadata!!) }
        val c = usable.filter { it.isOn() && song(it) == true }.let { l -> l.find { it.sessionToken == shown } ?: l.firstOrNull() } ?: usable.find { it.sessionToken == shown && song(it) == true } ?: usable.firstOrNull { song(it) == true }
        Music.skip(c?.isOn() != true && usable.any { it.isOn() && song(it) == false })
        if (c == null) { shown = null; Music.gone(); return }
        shown = c.sessionToken; Music.controller = c; read(c)
    }
    private fun isAd(m: MediaMetadata) = m.getLong("android.media.metadata.ADVERTISEMENT") != 0L || m.getString(MediaMetadata.METADATA_KEY_TITLE).isNullOrBlank()

    private fun names(c: MediaController): Pair<String, String> { val m = c.metadata!!; val t = m.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty().trim(); val a = (m.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: m.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)).orEmpty().trim(); return if (c.packageName == Music.SPOTIFY) t to a else Names.tidyVideo(t, a) }

    /** Only music belongs on the ring. The YouTube app plays everything, so its videos are looked up by name. null: not known yet. */
    private fun song(c: MediaController): Boolean? {
        val m = c.metadata ?: return false; if (c.packageName != Music.YOUTUBE && !(BuildConfig.DEBUG && m.getString(MediaMetadata.METADATA_KEY_ALBUM) == "test as YouTube")) return true
        val channel = m.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty(); if (Names.musicChannel(channel)) return true
        if (!Music.lyrics) return false // then no names leave the phone
        val (t, a) = names(c); val key = "$t|$a"; if (key in known) return known[key]; if (!asking.add(key)) return null
        Music.work.execute { val k = Lyrics.knows(t, a); Music.main.post { asking.remove(key); if (k != null) { if (known.size > 200) known.clear(); known[key] = k; if (on) choose() } else Music.main.postDelayed({ if (on) choose() }, 20000) } }
        return null
    }

    private fun read(c: MediaController) {
        val m = c.metadata ?: return; val (title, artist) = names(c); val seconds = m.getLong(MediaMetadata.METADATA_KEY_DURATION).coerceAtLeast(0) / 1000f; val album = m.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty(); val old = Music.track; val id = "$title|$artist"
        val art = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON); val address = listOf(MediaMetadata.METADATA_KEY_ALBUM_ART_URI, MediaMetadata.METADATA_KEY_ART_URI, MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI).firstNotNullOfOrNull { m.getString(it) }
        // Some apps change the name first and the picture a moment later. Two songs with the very same picture are fine: albums do that.
        if (old?.id == id && old.hasArt) Music.show(if (old.seconds == seconds && old.album == album) old else Track(title, artist, album, seconds, old.cover, true))
        else if (art != null) Music.show(Track(title, artist, album, seconds, Music.square(art), true))
        else { Music.show(Track(title, artist, album, seconds, if (old?.id == id) old.cover else Music.drawn(title), false)); if (address != null) Music.work.execute { Music.load(address)?.let { b -> Music.main.post { if (Music.track?.id == id && Music.track?.hasArt == false) Music.show(Track(title, artist, album, seconds, b, true)) } } } }
        val s = c.playbackState; Music.state(c.isOn(), (s?.position ?: 0).coerceAtLeast(0) / 1000f, s?.lastPositionUpdateTime?.takeIf { it > 0 } ?: SystemClock.elapsedRealtime(), s?.playbackSpeed?.takeIf { it > 0 } ?: 1f)
        queue(c, id)
    }

    private var queueKey = ""
    /** The next songs, when the music app shares its list. */
    private fun queue(c: MediaController, now: String) {
        val q = c.queue.orEmpty(); val at = q.indexOfFirst { it.queueId == c.playbackState?.activeQueueItemId }; val rest = if (at < 0) emptyList() else q.drop(at + 1).take(SLOTS - 1); val key = now + rest.joinToString { "${it.queueId}${it.description.title}" }; if (key == queueKey) return; queueKey = key; if (rest.isEmpty()) { Music.coming(emptyList()); return }
        val items = rest.map { it.queueId to it.description }
        Music.work.execute { val list = items.mapNotNull { (id, d) -> val t = d.title?.toString().orEmpty(); val b = d.iconBitmap?.let { Music.square(it) } ?: d.iconUri?.let { Music.load(it.toString()) }; if (t.isEmpty()) null else Track(t, d.subtitle?.toString().orEmpty(), cover = b ?: Music.drawn(t), hasArt = b != null, queue = id) }; Music.main.post { if (queueKey == key) Music.coming(list) } }
    }

    companion object {
        private val APPS = setOfNotNull(Music.SPOTIFY, Music.YTMUSIC, Music.YOUTUBE, if (BuildConfig.DEBUG) "app.moonsleeve.player" else null)
        private val known = HashMap<String, Boolean>(); private val asking = HashSet<String>()
        fun allowed(c: Context) = android.provider.Settings.Secure.getString(c.contentResolver, "enabled_notification_listeners").orEmpty().split(":").any { ComponentName.unflattenFromString(it) == ComponentName(c, MusicEars::class.java) }
    }
}
