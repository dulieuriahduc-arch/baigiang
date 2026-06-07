package com.lightmusicplayer.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class LibraryStore(context: Context) {
    private val prefs = context.getSharedPreferences("light_music_store", Context.MODE_PRIVATE)

    fun loadSongs(): MutableList<SongItem> {
        val raw = prefs.getString(KEY_SONGS, "[]") ?: "[]"
        val arr = JSONArray(raw)
        val result = mutableListOf<SongItem>()
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            result.add(
                SongItem(
                    id = obj.getString("id"),
                    uri = obj.getString("uri"),
                    title = obj.getString("title"),
                    durationMs = obj.getLong("durationMs"),
                    dateAddedMs = obj.getLong("dateAddedMs"),
                    groupId = obj.getString("groupId")
                )
            )
        }
        return result
    }

    fun saveSongs(songs: List<SongItem>) {
        val arr = JSONArray()
        songs.forEach { song ->
            arr.put(
                JSONObject()
                    .put("id", song.id)
                    .put("uri", song.uri)
                    .put("title", song.title)
                    .put("durationMs", song.durationMs)
                    .put("dateAddedMs", song.dateAddedMs)
                    .put("groupId", song.groupId)
            )
        }
        prefs.edit().putString(KEY_SONGS, arr.toString()).apply()
    }

    fun loadGroups(): MutableList<PlaylistGroup> {
        val raw = prefs.getString(KEY_GROUPS, "[]") ?: "[]"
        val arr = JSONArray(raw)
        val result = mutableListOf<PlaylistGroup>()
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            result.add(
                PlaylistGroup(
                    id = obj.getString("id"),
                    name = obj.getString("name")
                )
            )
        }
        return result
    }

    fun saveGroups(groups: List<PlaylistGroup>) {
        val arr = JSONArray()
        groups.forEach { group ->
            arr.put(
                JSONObject()
                    .put("id", group.id)
                    .put("name", group.name)
            )
        }
        prefs.edit().putString(KEY_GROUPS, arr.toString()).apply()
    }

    companion object {
        private const val KEY_SONGS = "songs"
        private const val KEY_GROUPS = "groups"
    }
}
