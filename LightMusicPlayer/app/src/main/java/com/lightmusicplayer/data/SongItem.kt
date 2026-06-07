package com.lightmusicplayer.data

data class SongItem(
    val id: String,
    val uri: String,
    val title: String,
    val durationMs: Long,
    val dateAddedMs: Long,
    val groupId: String
)
