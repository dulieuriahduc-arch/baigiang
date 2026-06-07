package com.lightmusicplayer.ui

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.lightmusicplayer.R
import com.lightmusicplayer.data.SongItem

class SongAdapter(
    private val onClick: (SongItem) -> Unit
) : ListAdapter<SongItem, SongAdapter.SongViewHolder>(Diff) {

    var currentSongId: String? = null

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): SongViewHolder {
        val view = LayoutInflater.from(parent.context).inflate(R.layout.item_song, parent, false)
        return SongViewHolder(view)
    }

    override fun onBindViewHolder(holder: SongViewHolder, position: Int) {
        val item = getItem(position)
        holder.bind(item, item.id == currentSongId)
        holder.itemView.setOnClickListener { onClick(item) }
    }

    class SongViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        private val title: TextView = itemView.findViewById(R.id.tvTitle)
        private val subtitle: TextView = itemView.findViewById(R.id.tvSubtitle)

        fun bind(item: SongItem, isPlaying: Boolean) {
            title.text = if (isPlaying) "▶ ${item.title}" else item.title
            subtitle.text = formatMs(item.durationMs)
        }

        private fun formatMs(ms: Long): String {
            val totalSec = (ms / 1000).toInt()
            val m = totalSec / 60
            val s = totalSec % 60
            return "%02d:%02d".format(m, s)
        }
    }

    private object Diff : DiffUtil.ItemCallback<SongItem>() {
        override fun areItemsTheSame(oldItem: SongItem, newItem: SongItem): Boolean = oldItem.id == newItem.id
        override fun areContentsTheSame(oldItem: SongItem, newItem: SongItem): Boolean = oldItem == newItem
    }
}
