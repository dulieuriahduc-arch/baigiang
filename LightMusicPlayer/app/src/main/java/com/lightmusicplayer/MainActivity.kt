package com.lightmusicplayer

import android.os.Bundle
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.SeekBar
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import com.lightmusicplayer.databinding.ActivityMainBinding
import com.lightmusicplayer.ui.MainViewModel
import com.lightmusicplayer.ui.SongAdapter
import com.lightmusicplayer.ui.SortOption
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {
    private lateinit var binding: ActivityMainBinding
    private val viewModel: MainViewModel by viewModels()

    private lateinit var songAdapter: SongAdapter

    private var selectingGroupProgrammatically = false
    private var selectingSortProgrammatically = false

    private val pickAudioLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        viewModel.importSongs(uris)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setupUi()
        observeUiState()
    }

    private fun setupUi() {
        songAdapter = SongAdapter { song ->
            viewModel.onSongTap(song.id)
        }

        binding.rvSongs.layoutManager = LinearLayoutManager(this)
        binding.rvSongs.adapter = songAdapter

        binding.btnImport.setOnClickListener {
            pickAudioLauncher.launch(arrayOf("audio/*"))
        }

        binding.btnCreateGroup.setOnClickListener {
            showCreateGroupDialog()
        }

        binding.btnPlayPause.setOnClickListener {
            viewModel.togglePlayPause()
        }

        binding.btnNext.setOnClickListener {
            viewModel.next()
        }

        binding.btnPrev.setOnClickListener {
            viewModel.previous()
        }

        binding.btnRepeat.setOnClickListener {
            viewModel.cycleRepeatMode()
            binding.btnRepeat.text = viewModel.repeatLabel()
        }

        binding.seekBar.setOnSeekBarChangeListener(
            object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                    if (fromUser) {
                        binding.tvPosition.text = formatMs(progress.toLong())
                    }
                }

                override fun onStartTrackingTouch(seekBar: SeekBar?) = Unit

                override fun onStopTrackingTouch(seekBar: SeekBar?) {
                    val progress = seekBar?.progress ?: 0
                    viewModel.seekTo(progress.toLong())
                }
            }
        )

        binding.spinnerGroup.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (selectingGroupProgrammatically) return
                val groups = viewModel.uiState.value.groups
                if (position in groups.indices) {
                    viewModel.selectGroup(groups[position].id)
                }
            }

            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }

        binding.spinnerSort.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (selectingSortProgrammatically) return
                val option = SortOption.entries.getOrNull(position) ?: return
                viewModel.setSortOption(option)
            }

            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }
    }

    private fun observeUiState() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                viewModel.uiState.collect { state ->
                    val groupNames = state.groups.map { it.name }
                    val groupAdapter = ArrayAdapter(
                        this@MainActivity,
                        android.R.layout.simple_spinner_item,
                        groupNames
                    ).also { it.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item) }
                    binding.spinnerGroup.adapter = groupAdapter

                    val selectedGroupIndex = state.groups.indexOfFirst { it.id == state.selectedGroupId }.coerceAtLeast(0)
                    selectingGroupProgrammatically = true
                    binding.spinnerGroup.setSelection(selectedGroupIndex, false)
                    selectingGroupProgrammatically = false

                    val sortAdapter = ArrayAdapter(
                        this@MainActivity,
                        android.R.layout.simple_spinner_item,
                        SortOption.entries.map { it.label }
                    ).also { it.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item) }
                    binding.spinnerSort.adapter = sortAdapter

                    selectingSortProgrammatically = true
                    binding.spinnerSort.setSelection(state.sortOption.ordinal, false)
                    selectingSortProgrammatically = false

                    songAdapter.currentSongId = state.currentSongId
                    songAdapter.submitList(state.songs)

                    binding.btnPlayPause.text = if (state.isPlaying) "Tam dung" else "Phat"
                    binding.btnRepeat.text = viewModel.repeatLabel()
                    binding.tvNowPlaying.text = state.songs.firstOrNull { it.id == state.currentSongId }?.title ?: "Chua chon bai"

                    val duration = state.durationMs.coerceAtLeast(0L)
                    val position = state.positionMs.coerceIn(0L, duration)

                    binding.seekBar.max = duration.toInt()
                    binding.seekBar.progress = position.toInt()
                    binding.tvPosition.text = formatMs(position)
                    binding.tvDuration.text = formatMs(duration)
                }
            }
        }
    }

    private fun showCreateGroupDialog() {
        val input = EditText(this)
        AlertDialog.Builder(this)
            .setTitle("Tao nhom bai")
            .setView(input)
            .setPositiveButton("Tao") { _, _ ->
                viewModel.createGroup(input.text?.toString().orEmpty())
            }
            .setNegativeButton("Huy", null)
            .show()
    }

    private fun formatMs(ms: Long): String {
        val totalSec = (ms / 1000).toInt()
        val m = totalSec / 60
        val s = totalSec % 60
        return "%02d:%02d".format(m, s)
    }
}
