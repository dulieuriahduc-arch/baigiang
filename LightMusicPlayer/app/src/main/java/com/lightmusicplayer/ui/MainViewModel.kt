package com.lightmusicplayer.ui

import android.app.Application
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.OpenableColumns
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.Player
import com.lightmusicplayer.data.LibraryStore
import com.lightmusicplayer.data.PlaylistGroup
import com.lightmusicplayer.data.SongItem
import com.lightmusicplayer.player.PlayerController
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class MainViewModel(application: Application) : AndroidViewModel(application) {
    data class UiState(
        val groups: List<PlaylistGroup> = emptyList(),
        val selectedGroupId: String = DEFAULT_GROUP_ID,
        val sortOption: SortOption = SortOption.TITLE_ASC,
        val songs: List<SongItem> = emptyList(),
        val currentSongId: String? = null,
        val isPlaying: Boolean = false,
        val durationMs: Long = 0L,
        val positionMs: Long = 0L,
        val repeatMode: Int = Player.REPEAT_MODE_OFF
    )

    private val store = LibraryStore(application)
    private val player = PlayerController(application)

    private val allSongs = mutableListOf<SongItem>()
    private val allGroups = mutableListOf<PlaylistGroup>()

    private val _uiState = MutableStateFlow(UiState())
    val uiState: StateFlow<UiState> = _uiState.asStateFlow()

    init {
        loadData()
        player.onStateChanged = { songId, isPlaying, duration ->
            _uiState.value = _uiState.value.copy(
                currentSongId = songId,
                isPlaying = isPlaying,
                durationMs = duration,
                repeatMode = player.getRepeatMode()
            )
        }

        viewModelScope.launch {
            while (true) {
                delay(400)
                _uiState.value = _uiState.value.copy(positionMs = player.currentPosition())
            }
        }
    }

    fun importSongs(uris: List<Uri>) {
        if (uris.isEmpty()) return

        val app = getApplication<Application>()
        val resolver = app.contentResolver
        val selectedGroupId = _uiState.value.selectedGroupId
        val now = System.currentTimeMillis()

        var changed = false
        uris.forEach { uri ->
            try {
                resolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (_: Exception) {
            }

            val uriStr = uri.toString()
            if (allSongs.any { it.uri == uriStr }) return@forEach

            val (title, durationMs) = readMetadata(uri)
            allSongs.add(
                SongItem(
                    id = uriStr,
                    uri = uriStr,
                    title = title,
                    durationMs = durationMs,
                    dateAddedMs = now,
                    groupId = selectedGroupId
                )
            )
            changed = true
        }

        if (changed) {
            store.saveSongs(allSongs)
            refreshSongs()
        }
    }

    fun createGroup(name: String) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        if (allGroups.any { it.name.equals(clean, ignoreCase = true) }) return

        val group = PlaylistGroup(
            id = "g_${System.currentTimeMillis()}",
            name = clean
        )
        allGroups.add(group)
        store.saveGroups(allGroups)

        _uiState.value = _uiState.value.copy(
            groups = allGroups.toList(),
            selectedGroupId = group.id
        )
        refreshSongs()
    }

    fun selectGroup(groupId: String) {
        _uiState.value = _uiState.value.copy(selectedGroupId = groupId)
        refreshSongs()
    }

    fun setSortOption(option: SortOption) {
        _uiState.value = _uiState.value.copy(sortOption = option)
        refreshSongs()
    }

    fun onSongTap(songId: String) {
        val state = _uiState.value
        if (state.currentSongId == songId) {
            player.togglePlayPause()
            _uiState.value = state.copy(isPlaying = player.isPlaying())
            return
        }

        val queue = filteredAndSortedSongs()
        val index = queue.indexOfFirst { it.id == songId }
        if (index == -1) return

        player.setQueue(queue, index)
        player.play()

        _uiState.value = _uiState.value.copy(
            currentSongId = songId,
            isPlaying = true,
            durationMs = player.duration(),
            positionMs = 0L
        )
    }

    fun togglePlayPause() {
        if (!player.hasQueue()) {
            val queue = filteredAndSortedSongs()
            if (queue.isEmpty()) return
            player.setQueue(queue, 0)
            player.play()
            _uiState.value = _uiState.value.copy(
                currentSongId = queue.first().id,
                isPlaying = true,
                durationMs = player.duration(),
                positionMs = 0L
            )
            return
        }

        player.togglePlayPause()
        _uiState.value = _uiState.value.copy(isPlaying = player.isPlaying())
    }

    fun next() {
        player.next()
        _uiState.value = _uiState.value.copy(
            currentSongId = player.currentSongId(),
            isPlaying = player.isPlaying(),
            durationMs = player.duration()
        )
    }

    fun previous() {
        player.previous()
        _uiState.value = _uiState.value.copy(
            currentSongId = player.currentSongId(),
            isPlaying = player.isPlaying(),
            durationMs = player.duration()
        )
    }

    fun seekTo(positionMs: Long) {
        player.seekTo(positionMs)
        _uiState.value = _uiState.value.copy(positionMs = positionMs)
    }

    fun cycleRepeatMode() {
        val mode = player.cycleRepeatMode()
        _uiState.value = _uiState.value.copy(repeatMode = mode)
    }

    fun repeatLabel(): String {
        return when (_uiState.value.repeatMode) {
            Player.REPEAT_MODE_ONE -> "Lap 1"
            Player.REPEAT_MODE_ALL -> "Lap tat ca"
            else -> "Khong lap"
        }
    }

    override fun onCleared() {
        player.release()
        super.onCleared()
    }

    private fun loadData() {
        allSongs.clear()
        allSongs.addAll(store.loadSongs())

        allGroups.clear()
        allGroups.addAll(store.loadGroups())
        if (allGroups.none { it.id == DEFAULT_GROUP_ID }) {
            allGroups.add(0, PlaylistGroup(DEFAULT_GROUP_ID, "Mac dinh"))
            store.saveGroups(allGroups)
        }

        _uiState.value = _uiState.value.copy(
            groups = allGroups.toList(),
            selectedGroupId = _uiState.value.selectedGroupId.takeIf { id -> allGroups.any { it.id == id } }
                ?: DEFAULT_GROUP_ID
        )
        refreshSongs()
    }

    private fun refreshSongs() {
        _uiState.value = _uiState.value.copy(songs = filteredAndSortedSongs())
    }

    private fun filteredAndSortedSongs(): List<SongItem> {
        val state = _uiState.value
        val base = allSongs.filter { it.groupId == state.selectedGroupId }

        return when (state.sortOption) {
            SortOption.TITLE_ASC -> base.sortedBy { it.title.lowercase() }
            SortOption.TITLE_DESC -> base.sortedByDescending { it.title.lowercase() }
            SortOption.DATE_ASC -> base.sortedBy { it.dateAddedMs }
            SortOption.DATE_DESC -> base.sortedByDescending { it.dateAddedMs }
            SortOption.DURATION_ASC -> base.sortedBy { it.durationMs }
            SortOption.DURATION_DESC -> base.sortedByDescending { it.durationMs }
        }
    }

    private fun readMetadata(uri: Uri): Pair<String, Long> {
        val app = getApplication<Application>()
        val resolver = app.contentResolver

        var title = "Unknown"
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && cursor.moveToFirst()) {
                title = cursor.getString(idx) ?: title
            }
        }

        var duration = 0L
        val mmr = MediaMetadataRetriever()
        try {
            mmr.setDataSource(app, uri)
            duration = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            val mediaTitle = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
            if (!mediaTitle.isNullOrBlank()) {
                title = mediaTitle
            }
        } catch (_: Exception) {
        } finally {
            mmr.release()
        }

        return title to duration
    }

    companion object {
        const val DEFAULT_GROUP_ID = "default"
    }
}
