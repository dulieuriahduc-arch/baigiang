package com.lightmusicplayer.player

import android.content.Context
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.lightmusicplayer.data.SongItem

class PlayerController(context: Context) {
    private val player: ExoPlayer = ExoPlayer.Builder(context).build()

    var onStateChanged: ((String?, Boolean, Long) -> Unit)? = null

    init {
        player.addListener(
            object : Player.Listener {
                override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                    dispatchState()
                }

                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    dispatchState()
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    dispatchState()
                }
            }
        )
    }

    fun setQueue(songs: List<SongItem>, startIndex: Int) {
        val items = songs.map {
            MediaItem.Builder()
                .setMediaId(it.id)
                .setUri(it.uri)
                .build()
        }
        player.setMediaItems(items, startIndex, 0L)
        player.prepare()
        dispatchState()
    }

    fun hasQueue(): Boolean = player.mediaItemCount > 0

    fun play() {
        player.playWhenReady = true
        player.play()
        dispatchState()
    }

    fun pause() {
        player.pause()
        dispatchState()
    }

    fun togglePlayPause() {
        if (player.isPlaying) pause() else play()
    }

    fun next() {
        if (player.hasNextMediaItem()) {
            player.seekToNextMediaItem()
            player.play()
        }
        dispatchState()
    }

    fun previous() {
        if (player.hasPreviousMediaItem()) {
            player.seekToPreviousMediaItem()
        } else {
            player.seekTo(0L)
        }
        player.play()
        dispatchState()
    }

    fun seekTo(positionMs: Long) {
        player.seekTo(positionMs)
        dispatchState()
    }

    fun cycleRepeatMode(): Int {
        val nextMode = when (player.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ONE
            Player.REPEAT_MODE_ONE -> Player.REPEAT_MODE_ALL
            else -> Player.REPEAT_MODE_OFF
        }
        player.repeatMode = nextMode
        dispatchState()
        return nextMode
    }

    fun getRepeatMode(): Int = player.repeatMode

    fun isPlaying(): Boolean = player.isPlaying

    fun currentSongId(): String? = player.currentMediaItem?.mediaId

    fun currentPosition(): Long = player.currentPosition.coerceAtLeast(0L)

    fun duration(): Long = player.duration.coerceAtLeast(0L)

    fun release() {
        player.release()
    }

    private fun dispatchState() {
        onStateChanged?.invoke(currentSongId(), isPlaying(), duration())
    }
}
