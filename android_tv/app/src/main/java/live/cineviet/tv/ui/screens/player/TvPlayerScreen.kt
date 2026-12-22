package live.cineviet.tv.ui.screens.player

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Message
import android.view.KeyEvent
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.animation.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import kotlinx.coroutines.*
import kotlinx.coroutines.delay
import androidx.media3.common.PlaybackException
import live.cineviet.tv.data.models.EpisodeItem
import live.cineviet.tv.data.models.EpisodeServer
import live.cineviet.tv.data.models.MovieDetailData
import live.cineviet.tv.data.models.selectTvPlayableServers
import live.cineviet.tv.data.repository.MovieRepository
import live.cineviet.tv.ui.components.TvLoadingSpinner
import live.cineviet.tv.ui.theme.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(UnstableApi::class)
@Composable
fun TvPlayerScreen(
    slug: String,
    initialEpisodeSlug: String?,
    serverIndex: Int,
    startPositionMs: Long = 0L,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val repository = remember { MovieRepository() }
    val scope = rememberCoroutineScope()

    var detailData by remember { mutableStateOf<MovieDetailData?>(null) }
    var activeServer by remember { mutableStateOf<EpisodeServer?>(null) }
    var currentEpisode by remember { mutableStateOf<EpisodeItem?>(null) }
    var isLoadingMovie by remember { mutableStateOf(true) }
    var playbackError by remember { mutableStateOf<String?>(null) }
    var embedUrl by remember { mutableStateOf<String?>(null) }
    var embedInitialSeekSec by remember { mutableStateOf(0L) }
    var isWebInteractive by remember { mutableStateOf(false) }
    var activeWebView by remember { mutableStateOf<WebView?>(null) }

    // Resume playback state
    var pendingSeekMs by remember { mutableStateOf(startPositionMs) }
    var resumeNoticeText by remember { mutableStateOf<String?>(null) }

    // ExoPlayer state
    var isPlaying by remember { mutableStateOf(true) }
    var isBuffering by remember { mutableStateOf(true) }
    var currentPosition by remember { mutableStateOf(0L) }
    var duration by remember { mutableStateOf(0L) }
    var bufferedPosition by remember { mutableStateOf(0L) }

    // Controls and Episode Drawer Visibility
    var showControls by remember { mutableStateOf(true) }
    var showEpisodeDrawer by remember { mutableStateOf(false) }

    // Continuous seek state
    var isSeekingContinuous by remember { mutableStateOf(false) }
    var continuousSeekDelta by remember { mutableStateOf(0L) }

    // Current clock time string
    var currentTimeString by remember {
        mutableStateOf(SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date()))
    }

    val playerFocusRequester = remember { FocusRequester() }
    val playFocusRequester = remember { FocusRequester() }
    val epsFocusRequester = remember { FocusRequester() }
    val webFocusRequester = remember { FocusRequester() }
    val drawerFocusRequester = remember { FocusRequester() }

    // Native Media3 ExoPlayer instance
    val exoPlayer = remember {
        ExoPlayer.Builder(context).build().apply {
            playWhenReady = true
            repeatMode = Player.REPEAT_MODE_OFF
            setWakeMode(C.WAKE_MODE_NETWORK)
            addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    isBuffering = (state == Player.STATE_BUFFERING)
                    if (state == Player.STATE_READY) {
                        duration = this@apply.duration.coerceAtLeast(0L)
                        if (pendingSeekMs > 0L) {
                            val target = pendingSeekMs
                            pendingSeekMs = 0L
                            if (Math.abs(this@apply.currentPosition - target) > 1500L) {
                                this@apply.seekTo(target)
                            }
                            resumeNoticeText = "Tiếp tục xem từ ${formatPlayerTime(target)}"
                        }
                    }
                }

                override fun onIsPlayingChanged(playing: Boolean) {
                    isPlaying = playing
                }

                override fun onPlayerError(error: PlaybackException) {
                    val fallbackEmbed = currentEpisode?.resolveWebEmbedUrl()?.takeIf { it.isNotBlank() }
                        ?: detailData?.episodes?.asSequence()
                            ?.flatMap { it.serverData.asSequence() }
                            ?.firstOrNull {
                                it.slug == currentEpisode?.slug && it.resolveWebEmbedUrl().isNotBlank()
                            }
                            ?.resolveWebEmbedUrl()
                    if (!fallbackEmbed.isNullOrBlank() && embedUrl == null) {
                        val resumeSec = (this@apply.currentPosition.coerceAtLeast(0L) / 1000L)
                            .coerceAtLeast(pendingSeekMs / 1000L)
                        this@apply.stop()
                        embedInitialSeekSec = resumeSec
                        isWebInteractive = false
                        playbackError = null
                        isBuffering = true
                        embedUrl = fallbackEmbed
                    } else {
                        isBuffering = false
                        playbackError = "Không phát được nguồn video này (${error.errorCodeName}). Vui lòng chọn tập hoặc server khác."
                    }
                }
            })
        }
    }

    DisposableEffect(exoPlayer) {
        onDispose {
            val curr = if (embedUrl != null) currentPosition / 1000L else exoPlayer.currentPosition / 1000L
            val rawDur = if (embedUrl != null) (duration / 1000L) else (exoPlayer.duration.coerceAtLeast(0L) / 1000L)
            val dur = if (rawDur > 0) rawDur else (duration / 1000L)
            val ep = currentEpisode
            val detail = detailData
            if (dur > 0 && curr > 0 && detail != null && ep != null) {
                kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
                    repository.saveHistory(
                        movieSlug = slug,
                        movieName = detail.movie.name.ifBlank { slug },
                        posterUrl = detail.movie.getPoster(),
                        thumbUrl = detail.movie.getBackdrop(),
                        episodeName = ep.name,
                        episodeSlug = ep.slug,
                        currentTime = curr,
                        duration = dur,
                        type = detail.movie.type ?: "single",
                        originName = detail.movie.originName,
                        serverName = activeServer?.serverName ?: "KKPhim"
                    )
                }
            }
            activeWebView?.let { webView ->
                runCatching {
                    webView.stopLoading()
                    webView.loadUrl("about:blank")
                    webView.destroy()
                }
            }
            activeWebView = null
            exoPlayer.release()
        }
    }

    // Keep TV screen awake during playback, buffering, or initial load to prevent OS dim / screensaver
    val keepScreenAwake = isPlaying || isBuffering || isLoadingMovie
    val activity = remember(context) { context.findActivity() }
    DisposableEffect(activity, keepScreenAwake) {
        val window = activity?.window
        if (keepScreenAwake) {
            window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        onDispose {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    // Periodic history progress tracking every 12 seconds
    LaunchedEffect(isPlaying) {
        if (isPlaying) {
            while (true) {
                delay(12000)
                if (duration > 0 && currentPosition > 0 && detailData != null && currentEpisode != null) {
                    repository.saveHistory(
                        movieSlug = slug,
                        movieName = detailData!!.movie.name.ifBlank { slug },
                        posterUrl = detailData!!.movie.getPoster(),
                        thumbUrl = detailData!!.movie.getBackdrop(),
                        episodeName = currentEpisode!!.name,
                        episodeSlug = currentEpisode!!.slug,
                        currentTime = currentPosition / 1000L,
                        duration = duration / 1000L,
                        type = detailData!!.movie.type ?: "single",
                        originName = detailData!!.movie.originName,
                        serverName = activeServer?.serverName ?: "KKPhim"
                    )
                }
            }
        }
    }

    fun toggleActivePlayback() {
        val webView = activeWebView
        if (embedUrl != null && webView != null) {
            webView.evaluateJavascript("window.__cinevietToggle && window.__cinevietToggle();", null)
        } else {
            if (isPlaying) exoPlayer.pause() else exoPlayer.play()
        }
    }

    fun seekActiveByDelta(deltaSec: Long) {
        val webView = activeWebView
        if (embedUrl != null && webView != null) {
            webView.evaluateJavascript("window.__cinevietSeek && window.__cinevietSeek($deltaSec);", null)
            if (duration > 0L) {
                currentPosition = (currentPosition + deltaSec * 1000L).coerceIn(0L, duration)
            }
        } else {
            val target = (currentPosition + deltaSec * 1000L).coerceIn(0L, duration)
            exoPlayer.seekTo(target)
        }
    }

    // Function to play episode directly with HLS (KKPhim / ViCDN) or WebView embed fallback
    fun playEpisode(ep: EpisodeItem, initialSeekMs: Long = 0L) {
        playbackError = null
        isWebInteractive = false
        currentEpisode = ep
        if (initialSeekMs > 0L) {
            pendingSeekMs = initialSeekMs
        }
        var targetEpisode = ep
        var streamUrl = ep.resolveHlsUrl()
        val preferSelectedEmbedOnly = activeServer?.let { srv ->
            srv.serverData.none { it.resolveHlsUrl().isNotBlank() } && srv.serverData.any { it.resolveWebEmbedUrl().isNotBlank() }
        } == true

        if (streamUrl.isBlank() && !preferSelectedEmbedOnly) {
            val allServers = detailData?.episodes ?: emptyList()
            for (srv in allServers) {
                val match = srv.serverData.find { it.slug == ep.slug && it.resolveHlsUrl().isNotBlank() }
                if (match != null) {
                    activeServer = srv
                    targetEpisode = match
                    currentEpisode = match
                    streamUrl = match.resolveHlsUrl()
                    break
                }
            }
        }

        if (streamUrl.isNotBlank()) {
            embedUrl = null
            embedInitialSeekSec = 0L
            isBuffering = true
            val mediaItem = MediaItem.fromUri(streamUrl)
            if (initialSeekMs > 0L) {
                exoPlayer.setMediaItem(mediaItem, initialSeekMs)
            } else {
                exoPlayer.setMediaItem(mediaItem)
            }
            exoPlayer.prepare()
            exoPlayer.play()
        } else {
            var webFallbackUrl = targetEpisode.resolveWebEmbedUrl()
            if (webFallbackUrl.isBlank()) {
                val allServers = detailData?.episodes ?: emptyList()
                for (srv in allServers) {
                    val match = srv.serverData.find { it.slug == ep.slug && it.resolveWebEmbedUrl().isNotBlank() }
                        ?: srv.serverData.firstOrNull { it.resolveWebEmbedUrl().isNotBlank() }
                    if (match != null) {
                        activeServer = srv
                        targetEpisode = match
                        currentEpisode = match
                        webFallbackUrl = match.resolveWebEmbedUrl()
                        break
                    }
                }
            }

            if (webFallbackUrl.isNotBlank()) {
                exoPlayer.stop()
                exoPlayer.clearMediaItems()
                embedInitialSeekSec = (initialSeekMs / 1000L).coerceAtLeast(0L)
                currentPosition = initialSeekMs.coerceAtLeast(0L)
                duration = 0L
                bufferedPosition = 0L
                isPlaying = true
                isBuffering = true
                embedUrl = webFallbackUrl
            } else {
                embedUrl = null
                isBuffering = false
                playbackError = "Tập phim này chưa có luồng phát tương thích trên TV."
            }
        }
    }

    // Load movie details & pick playable episode matching serverIndex
    LaunchedEffect(slug) {
        isLoadingMovie = true
        playbackError = null
        val result = repository.getMovieDetail(slug)
        result.onSuccess { data ->
            detailData = data
            isLoadingMovie = false

            val rawEpisodes = data.episodes
            val requestedServer = rawEpisodes.getOrNull(serverIndex)
            val targetServer = if (requestedServer != null && requestedServer.serverData.any { it.resolveHlsUrl().isNotBlank() || it.resolveWebEmbedUrl().isNotBlank() }) {
                requestedServer
            } else {
                selectTvPlayableServers(rawEpisodes).firstOrNull() ?: requestedServer ?: rawEpisodes.firstOrNull()
            }
            activeServer = targetServer

            val watchedHist = data.watchedHistory
            var resumeSeekMs = if (startPositionMs > 0L) startPositionMs else 0L

            val targetEpSlug = if (!initialEpisodeSlug.isNullOrBlank()) {
                initialEpisodeSlug
            } else if (watchedHist != null && !watchedHist.episodeSlug.isNullOrBlank()) {
                watchedHist.episodeSlug
            } else null

            val ep = if (!targetEpSlug.isNullOrBlank()) {
                targetServer?.serverData?.find { it.slug == targetEpSlug } ?: targetServer?.serverData?.firstOrNull()
            } else {
                targetServer?.serverData?.firstOrNull()
            }

            if (resumeSeekMs <= 0L && watchedHist != null && ep != null) {
                val isMatchingEp = watchedHist.episodeSlug.isNullOrBlank() || watchedHist.episodeSlug == ep.slug
                val histSec = watchedHist.currentTimeSeconds
                if (isMatchingEp && histSec > 10L && watchedHist.progressRatio < 0.95f) {
                    resumeSeekMs = watchedHist.currentTimeMs
                }
            }

            if (ep != null) {
                playEpisode(ep, initialSeekMs = resumeSeekMs)
            } else {
                isBuffering = false
            }
        }.onFailure {
            isLoadingMovie = false
            isBuffering = false
        }
    }

    // Periodic time tracker & clock update (every 500ms)
    LaunchedEffect(exoPlayer, embedUrl) {
        while (true) {
            if (embedUrl == null && exoPlayer.isPlaying) {
                currentPosition = exoPlayer.currentPosition.coerceAtLeast(0L)
                duration = exoPlayer.duration.coerceAtLeast(0L)
                bufferedPosition = exoPlayer.bufferedPosition.coerceAtLeast(0L)
            }
            currentTimeString = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
            delay(500)
        }
    }

    // Auto-dismiss resume notification after 4s
    LaunchedEffect(resumeNoticeText) {
        if (resumeNoticeText != null) {
            delay(4000)
            resumeNoticeText = null
        }
    }

    // Auto-hide controls after 4 seconds of inactivity if drawer is not open
    LaunchedEffect(showControls, isPlaying, showEpisodeDrawer, isWebInteractive) {
        if (showControls && !showEpisodeDrawer && !isSeekingContinuous && !isWebInteractive) {
            delay(4000)
            showControls = false
        }
    }

    // Handle TV remote focus transitions
    LaunchedEffect(showControls, showEpisodeDrawer, isWebInteractive) {
        if (showEpisodeDrawer) {
            delay(150)
            try { drawerFocusRequester.requestFocus() } catch (_: Exception) {}
        } else if (isWebInteractive) {
            delay(100)
            activeWebView?.requestFocus()
        } else if (showControls) {
            delay(100)
            try { playFocusRequester.requestFocus() } catch (_: Exception) {}
        } else {
            try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
        }
    }

    // Auto-focus player view to capture TV remote D-pad events
    LaunchedEffect(Unit) {
        delay(200)
        try {
            playerFocusRequester.requestFocus()
        } catch (_: Exception) {}
    }

    // Resolve active server episodes for next episode and drawer
    val rawEpisodes = detailData?.episodes ?: emptyList()
    val kkphimServer = activeServer ?: selectTvPlayableServers(rawEpisodes).firstOrNull() ?: rawEpisodes.firstOrNull()

    val currentEpisodes = kkphimServer?.serverData ?: emptyList()
    val currentEpIndex = currentEpisodes.indexOfFirst { it.slug == currentEpisode?.slug }
    val nextEpisode = if (currentEpIndex != -1 && currentEpIndex + 1 < currentEpisodes.size) {
        currentEpisodes[currentEpIndex + 1]
    } else null

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.Black)
            .focusRequester(playerFocusRequester)
            .focusable()
            .onKeyEvent { keyEvent ->
                if (keyEvent.type == KeyEventType.KeyDown) {
                    if (isWebInteractive) {
                        if (keyEvent.nativeKeyEvent.keyCode == KeyEvent.KEYCODE_BACK ||
                            keyEvent.nativeKeyEvent.keyCode == KeyEvent.KEYCODE_ESCAPE
                        ) {
                            isWebInteractive = false
                            showControls = true
                            try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
                            return@onKeyEvent true
                        }
                        return@onKeyEvent false
                    }

                    when (keyEvent.nativeKeyEvent.keyCode) {
                        KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_ESCAPE -> {
                            if (showEpisodeDrawer) {
                                showEpisodeDrawer = false
                                try { playFocusRequester.requestFocus() } catch (_: Exception) {}
                                return@onKeyEvent true
                            }
                            if (showControls) {
                                showControls = false
                                return@onKeyEvent true
                            }
                            onBack()
                            return@onKeyEvent true
                        }

                        KeyEvent.KEYCODE_DPAD_DOWN -> {
                            if (!showEpisodeDrawer) {
                                showControls = true
                                if (currentEpisodes.size > 1) {
                                    showEpisodeDrawer = true
                                }
                                return@onKeyEvent true
                            }
                        }

                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                            showControls = true
                            toggleActivePlayback()
                            return@onKeyEvent true
                        }

                        KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> {
                            if (!showControls && !showEpisodeDrawer) {
                                showControls = true
                                return@onKeyEvent true
                            }
                        }

                        KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                            if (!showEpisodeDrawer) {
                                showControls = true
                                isSeekingContinuous = true
                                continuousSeekDelta += 10L
                                return@onKeyEvent true
                            }
                        }

                        KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND -> {
                            if (!showEpisodeDrawer) {
                                showControls = true
                                isSeekingContinuous = true
                                continuousSeekDelta -= 10L
                                return@onKeyEvent true
                            }
                        }

                        KeyEvent.KEYCODE_DPAD_UP -> {
                            if (!showEpisodeDrawer) {
                                if (!showControls) {
                                    showControls = true
                                } else {
                                    showControls = false
                                    try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
                                }
                                return@onKeyEvent true
                            }
                        }
                    }
                } else if (keyEvent.type == KeyEventType.KeyUp) {
                    if (isSeekingContinuous && continuousSeekDelta != 0L) {
                        seekActiveByDelta(continuousSeekDelta)
                        isSeekingContinuous = false
                        continuousSeekDelta = 0L
                        return@onKeyEvent true
                    }
                }
                false
            }
    ) {
        // 1. NATIVE EXOPLAYER VIDEO CANVAS OR WEB EMBED FALLBACK
        val currentEmbedUrl = embedUrl
        if (currentEmbedUrl != null) {
            TvEmbedWebPlayer(
                embedUrl = currentEmbedUrl,
                initialSeekSec = embedInitialSeekSec,
                isInteractive = isWebInteractive,
                keepScreenAwake = keepScreenAwake,
                onWebViewReady = { webView -> activeWebView = webView },
                onLoadingChanged = { loading -> isBuffering = loading },
                onPlaybackState = { posMs, durMs, playing ->
                    if (posMs >= 0L) currentPosition = posMs
                    if (durMs > 0L) {
                        duration = durMs
                        isBuffering = false
                    }
                    isPlaying = playing
                },
                onPageFailed = { msg ->
                    isBuffering = false
                    playbackError = msg
                },
                onDisposeWebView = { webView ->
                    if (activeWebView === webView) {
                        activeWebView = null
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        player = exoPlayer
                        useController = false
                        keepScreenOn = keepScreenAwake
                        layoutParams = FrameLayout.LayoutParams(
                            android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                            android.view.ViewGroup.LayoutParams.MATCH_PARENT
                        )
                    }
                },
                update = { playerView ->
                    if (playerView.keepScreenOn != keepScreenAwake) {
                        playerView.keepScreenOn = keepScreenAwake
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        // Buffering Spinner with CineViet Red Theme
        if (isBuffering && playbackError == null) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .background(TvBackground.copy(alpha = 0.85f), RoundedCornerShape(16.dp))
                        .padding(horizontal = 28.dp, vertical = 20.dp)
                ) {
                    TvLoadingSpinner(color = CineVietRed)
                    Spacer(modifier = Modifier.height(14.dp))
                    Text(
                        text = if (embedUrl != null) "Đang tải trình phát Web..." else "Đang tải luồng phát chuẩn rạp...",
                        color = Color.White,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        if (playbackError != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(TvBackground.copy(alpha = 0.92f)),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .padding(32.dp)
                        .background(TvSurface, RoundedCornerShape(16.dp))
                        .border(1.dp, CineVietRed.copy(alpha = 0.5f), RoundedCornerShape(16.dp))
                        .padding(28.dp)
                ) {
                    Text(
                        text = playbackError!!,
                        color = Color.White,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(modifier = Modifier.height(18.dp))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(CineVietRed)
                            .focusable()
                            .clickable { onBack() }
                            .padding(horizontal = 24.dp, vertical = 10.dp)
                    ) {
                        Text(
                            text = "Quay lại",
                            color = Color.White,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // Auto-Resume Toast Notification Pill
        AnimatedVisibility(
            visible = resumeNoticeText != null,
            enter = fadeIn() + slideInVertically { -40 },
            exit = fadeOut() + slideOutVertically { -40 },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 28.dp)
        ) {
            if (resumeNoticeText != null) {
                Box(
                    modifier = Modifier
                        .background(TvSurfaceContainerHighest.copy(alpha = 0.95f), RoundedCornerShape(20.dp))
                        .border(1.5.dp, CineVietRed, RoundedCornerShape(20.dp))
                        .padding(horizontal = 24.dp, vertical = 10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.PlayArrow,
                            contentDescription = null,
                            tint = CineVietRed,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = resumeNoticeText!!,
                            color = Color.White,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // Continuous Seek Feedback Overlay (holding left/right D-pad)
        if (continuousSeekDelta != 0L) {
            val isFwd = continuousSeekDelta > 0
            val targetTime = (currentPosition + continuousSeekDelta * 1000L).coerceIn(0L, duration)
            Box(
                modifier = Modifier
                    .align(Alignment.Center)
                    .background(TvBackground.copy(alpha = 0.92f), RoundedCornerShape(20.dp))
                    .border(1.5.dp, CineVietRed.copy(alpha = 0.6f), RoundedCornerShape(20.dp))
                    .padding(horizontal = 36.dp, vertical = 24.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        imageVector = if (isFwd) Icons.Default.FastForward else Icons.Default.FastRewind,
                        contentDescription = "Tua",
                        tint = CineVietRedLight,
                        modifier = Modifier.size(48.dp)
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "${if (isFwd) "+" else ""}${continuousSeekDelta}s",
                        color = Color.White,
                        fontSize = 32.sp,
                        fontWeight = FontWeight.Black
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Chuyển đến: ${formatPlayerTime(targetTime)}",
                        color = TvOnSurfaceVariant,
                        fontSize = 14.sp
                    )
                }
            }
        }

        // Interactive Web Mode Banner (press BACK to return control to TV remote HUD)
        if (embedUrl != null && isWebInteractive && !showEpisodeDrawer) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 20.dp)
                    .background(TvSurfaceContainerHighest.copy(alpha = 0.92f), RoundedCornerShape(20.dp))
                    .border(1.dp, CineVietRedLight.copy(alpha = 0.7f), RoundedCornerShape(20.dp))
                    .padding(horizontal = 20.dp, vertical = 8.dp)
            ) {
                Text(
                    text = "Đang điều khiển trình phát Web • Nhấn BACK để quay lại điều khiển TV",
                    color = Color.White,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        // 2. NOCTURNE CINEMA TV PLAYER HUD OVERLAY (Unified CineViet Red Theme)
        AnimatedVisibility(
            visible = showControls && !isWebInteractive,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize()
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                TvBackground.copy(alpha = 0.92f),
                                TvBackground.copy(alpha = 0.40f),
                                Color.Transparent,
                                TvBackground.copy(alpha = 0.60f),
                                TvBackground.copy(alpha = 0.96f)
                            )
                        )
                    )
                    .padding(start = 48.dp, end = 48.dp, top = 36.dp, bottom = 28.dp)
            ) {
                // TOP BAR: Metadata & Hardware Stream Diagnostics
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.TopCenter),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    // Left: Back button & Title block
                    Row(verticalAlignment = Alignment.Top) {
                        val backSource = remember { MutableInteractionSource() }
                        val isBackFocused by backSource.collectIsFocusedAsState()

                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(if (isBackFocused) CineVietRed else TvSurfaceHigh.copy(alpha = 0.8f))
                                .border(
                                    width = if (isBackFocused) 2.dp else 1.dp,
                                    color = if (isBackFocused) Color.White else Color.White.copy(alpha = 0.2f),
                                    shape = CircleShape
                                )
                                .clickable(indication = null, interactionSource = remember { MutableInteractionSource() }) { onBack() },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Quay lại",
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }

                        Spacer(modifier = Modifier.width(20.dp))

                        Column {
                            // Main Title
                            Text(
                                text = detailData?.movie?.name ?: "Đang phát...",
                                color = Color.White,
                                fontSize = 24.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )

                            val currentEpName = currentEpisode?.name ?: ""
                            val quality = detailData?.movie?.quality ?: "HD"
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (currentEpName.isNotBlank()) {
                                    Text(
                                        text = currentEpName,
                                        color = CineVietRedLight,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .background(TvSurfaceHighest.copy(alpha = 0.8f), RoundedCornerShape(4.dp))
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = quality,
                                        color = Color.White,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                        }
                    }

                    // Right: Subtle Clock
                    Box(
                        modifier = Modifier
                            .background(TvSurfaceHigh.copy(alpha = 0.7f), RoundedCornerShape(20.dp))
                            .padding(horizontal = 14.dp, vertical = 6.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.Schedule,
                                contentDescription = "Giờ",
                                tint = CineVietRedLight,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = currentTimeString,
                                color = Color.White,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                // BOTTOM SECTION: Scrubber Bar & Media3 Command Bar
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.BottomCenter)
                ) {
                    // 1. Time markers row
                    val remainingMs = (duration - currentPosition).coerceAtLeast(0L)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = formatPlayerTime(currentPosition),
                                color = Color.White,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = " / ",
                                color = TvOnSurfaceVariant,
                                fontSize = 15.sp
                            )
                            Text(
                                text = formatPlayerTime(duration),
                                color = TvOnSurfaceVariant,
                                fontSize = 15.sp
                            )
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.HourglassEmpty,
                                contentDescription = "Thời gian còn lại",
                                tint = TvOnSurfaceVariant,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = "-${formatPlayerTime(remainingMs)} còn lại",
                                color = TvOnSurfaceVariant,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // 2. Scrubber Timeline with CineViet Red Gradient
                    val playheadFraction = if (duration > 0) (currentPosition.toFloat() / duration).coerceIn(0f, 1f) else 0f
                    val bufferFraction = if (duration > 0) (bufferedPosition.toFloat() / duration).coerceIn(0f, 1f) else 0f

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(16.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        // Inactive track
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                                .background(TvSurfaceHighest.copy(alpha = 0.8f))
                        )

                        // Buffered track
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(bufferFraction)
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                                .background(Color.White.copy(alpha = 0.25f))
                        )

                        // Active Playhead Gradient
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(playheadFraction)
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(CineVietRed, CineVietRedLight)
                                    )
                                )
                        )

                        // Glowing Pin Pointer
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(playheadFraction)
                                .wrapContentWidth(Alignment.End)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(16.dp)
                                    .clip(CircleShape)
                                    .background(Color.White)
                                    .border(3.dp, CineVietRed, CircleShape)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // 3. Command Action Bar (Clean & Focused)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // PRIMARY FOCUSED PLAY/PAUSE PILL
                        val playSource = remember { MutableInteractionSource() }
                        val isPlayFocused by playSource.collectIsFocusedAsState()
                        val playScale by animateFloatAsState(
                            targetValue = if (isPlayFocused) 1.10f else 1.0f,
                            animationSpec = tween(150),
                            label = "playBtnScale"
                        )

                        Box(
                            modifier = Modifier
                                .focusRequester(playFocusRequester)
                                .scale(playScale)
                                .height(56.dp)
                                .clip(RoundedCornerShape(28.dp))
                                .background(
                                    if (isPlayFocused) {
                                        Brush.horizontalGradient(listOf(CineVietRed, CineVietRedLight))
                                    } else {
                                        Brush.horizontalGradient(listOf(CineVietRedDark, CineVietRed))
                                    }
                                )
                                .border(
                                    width = if (isPlayFocused) 2.5.dp else 0.dp,
                                    color = if (isPlayFocused) Color.White else Color.Transparent,
                                    shape = RoundedCornerShape(28.dp)
                                )
                                .padding(horizontal = 30.dp)
                                .focusable(interactionSource = playSource)
                                .onKeyEvent { keyEvent ->
                                    if (keyEvent.type == KeyEventType.KeyDown) {
                                        when (keyEvent.nativeKeyEvent.keyCode) {
                                            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND -> {
                                                isSeekingContinuous = true
                                                continuousSeekDelta -= 10L
                                                return@onKeyEvent true
                                            }
                                            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                                                if (embedUrl != null) {
                                                    try { webFocusRequester.requestFocus() } catch (_: Exception) {}
                                                } else if (currentEpisodes.size > 1) {
                                                    try { epsFocusRequester.requestFocus() } catch (_: Exception) {}
                                                } else {
                                                    isSeekingContinuous = true
                                                    continuousSeekDelta += 10L
                                                }
                                                return@onKeyEvent true
                                            }
                                            KeyEvent.KEYCODE_DPAD_DOWN -> {
                                                if (currentEpisodes.size > 1) {
                                                    showEpisodeDrawer = true
                                                }
                                                return@onKeyEvent true
                                            }
                                            KeyEvent.KEYCODE_DPAD_UP -> {
                                                showControls = false
                                                try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
                                                return@onKeyEvent true
                                            }
                                        }
                                    } else if (keyEvent.type == KeyEventType.KeyUp) {
                                        when (keyEvent.nativeKeyEvent.keyCode) {
                                            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND,
                                            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                                                if (isSeekingContinuous && continuousSeekDelta != 0L) {
                                                    seekActiveByDelta(continuousSeekDelta)
                                                    isSeekingContinuous = false
                                                    continuousSeekDelta = 0L
                                                    return@onKeyEvent true
                                                }
                                            }
                                        }
                                    }
                                    false
                                }
                                .clickable(interactionSource = playSource, indication = null) {
                                    toggleActivePlayback()
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                    contentDescription = "Play/Pause",
                                    tint = Color.White,
                                    modifier = Modifier.size(26.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (isPlaying) "TẠM DỪNG" else "TIẾP TỤC",
                                    color = Color.White,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    letterSpacing = 1.sp
                                )
                            }
                        }

                        // Middle/Right buttons row
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            if (embedUrl != null) {
                                val webSource = remember { MutableInteractionSource() }
                                val isWebFocused by webSource.collectIsFocusedAsState()

                                Box(
                                    modifier = Modifier
                                        .focusRequester(webFocusRequester)
                                        .height(48.dp)
                                        .clip(RoundedCornerShape(24.dp))
                                        .background(if (isWebFocused) CineVietRed else TvSurfaceHigh.copy(alpha = 0.7f))
                                        .border(
                                            width = if (isWebFocused) 2.dp else 1.dp,
                                            color = if (isWebFocused) Color.White else Color.White.copy(alpha = 0.15f),
                                            shape = RoundedCornerShape(24.dp)
                                        )
                                        .padding(horizontal = 18.dp)
                                        .focusable(interactionSource = webSource)
                                        .onKeyEvent { event ->
                                            if (event.type == KeyEventType.KeyDown) {
                                                when (event.nativeKeyEvent.keyCode) {
                                                    KeyEvent.KEYCODE_DPAD_LEFT -> {
                                                        try { playFocusRequester.requestFocus() } catch (_: Exception) {}
                                                        true
                                                    }
                                                    KeyEvent.KEYCODE_DPAD_RIGHT -> {
                                                        if (currentEpisodes.size > 1) {
                                                            try { epsFocusRequester.requestFocus() } catch (_: Exception) {}
                                                            true
                                                        } else false
                                                    }
                                                    KeyEvent.KEYCODE_DPAD_DOWN -> {
                                                        if (currentEpisodes.size > 1) {
                                                            showEpisodeDrawer = true
                                                            true
                                                        } else false
                                                    }
                                                    KeyEvent.KEYCODE_DPAD_UP -> {
                                                        showControls = false
                                                        try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
                                                        true
                                                    }
                                                    else -> false
                                                }
                                            } else false
                                        }
                                        .clickable(interactionSource = webSource, indication = null) {
                                            showControls = false
                                            isWebInteractive = true
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            imageVector = Icons.Default.OpenInBrowser,
                                            contentDescription = "Điều khiển Web",
                                            tint = Color.White,
                                            modifier = Modifier.size(19.dp)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Điều Khiển Web",
                                            color = Color.White,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                }
                            }

                            // Right: Episode list toggle button (Only when series / multiple episodes)
                            if (currentEpisodes.size > 1) {
                                val epsSource = remember { MutableInteractionSource() }
                                val isEpsFocused by epsSource.collectIsFocusedAsState()

                                Box(
                                    modifier = Modifier
                                        .focusRequester(epsFocusRequester)
                                        .height(48.dp)
                                        .clip(RoundedCornerShape(24.dp))
                                        .background(
                                            when {
                                                isEpsFocused -> CineVietRed
                                                showEpisodeDrawer -> TvSurfaceHighest
                                                else -> TvSurfaceHigh.copy(alpha = 0.7f)
                                            }
                                        )
                                        .border(
                                            width = if (isEpsFocused || showEpisodeDrawer) 2.dp else 1.dp,
                                            color = if (isEpsFocused || showEpisodeDrawer) CineVietRedLight else Color.White.copy(alpha = 0.15f),
                                            shape = RoundedCornerShape(24.dp)
                                        )
                                        .padding(horizontal = 18.dp)
                                        .focusable(interactionSource = epsSource)
                                        .onKeyEvent { event ->
                                            if (event.type == KeyEventType.KeyDown) {
                                                when (event.nativeKeyEvent.keyCode) {
                                                    KeyEvent.KEYCODE_DPAD_LEFT -> {
                                                        val target = if (embedUrl != null) webFocusRequester else playFocusRequester
                                                        try { target.requestFocus() } catch (_: Exception) {}
                                                        true
                                                    }
                                                    KeyEvent.KEYCODE_DPAD_UP -> {
                                                        showControls = false
                                                        try { playerFocusRequester.requestFocus() } catch (_: Exception) {}
                                                        true
                                                    }
                                                    else -> false
                                                }
                                            } else false
                                        }
                                        .clickable(interactionSource = epsSource, indication = null) {
                                            showEpisodeDrawer = !showEpisodeDrawer
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            imageVector = Icons.Default.ViewAgenda,
                                            contentDescription = "Danh sách tập",
                                            tint = if (showEpisodeDrawer) CineVietRedLight else Color.White,
                                            modifier = Modifier.size(19.dp)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Danh Sách Tập (Nhấn ↓)",
                                            color = if (showEpisodeDrawer) CineVietRedLight else Color.White,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // 4. TV Living Room Remote Legend (Clean & Minimal)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(20.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "◀ / ▶ Tua ±10s",
                                color = TvOnSurfaceVariant,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                text = "OK Tạm dừng / Phát",
                                color = TvOnSurfaceVariant,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            if (currentEpisodes.size > 1) {
                                Text(
                                    text = "▼ Danh sách tập",
                                    color = TvOnSurfaceVariant,
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                            Text(
                                text = "BACK Thu gọn",
                                color = TvOnSurfaceVariant,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }

        // 3. CENTER-RIGHT EPISODES DRAWER MODAL (Opens on DPAD_DOWN or Episodes click)
        AnimatedVisibility(
            visible = showEpisodeDrawer,
            enter = fadeIn() + slideInHorizontally { it / 2 },
            exit = fadeOut() + slideOutHorizontally { it / 2 },
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .fillMaxHeight()
                .width(420.dp)
                .padding(top = 28.dp, bottom = 28.dp, end = 32.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clip(RoundedCornerShape(24.dp))
                    .background(TvSurfaceContainer.copy(alpha = 0.96f))
                    .border(1.5.dp, CineVietRed.copy(alpha = 0.4f), RoundedCornerShape(24.dp))
                    .padding(24.dp)
            ) {
                Column(modifier = Modifier.fillMaxSize()) {
                    // Header
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.ViewAgenda,
                                contentDescription = "Tập phim",
                                tint = CineVietRedLight,
                                modifier = Modifier.size(24.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = "Danh Sách Tập Phim",
                                color = Color.White,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        val closeSource = remember { MutableInteractionSource() }
                        val isCloseFocused by closeSource.collectIsFocusedAsState()
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .background(if (isCloseFocused) CineVietRed else TvSurfaceHigh)
                                .focusable(interactionSource = closeSource)
                                .clickable(interactionSource = closeSource, indication = null) {
                                    showEpisodeDrawer = false
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Close,
                                contentDescription = "Đóng",
                                tint = Color.White,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    val drawerServerLabel = (activeServer?.serverName ?: "KKPHIM").uppercase(Locale.getDefault())
                    Text(
                        text = "TỔNG CỘNG: ${currentEpisodes.size} TẬP · $drawerServerLabel",
                        color = CineVietRedLight,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    // Episodes Column
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        items(currentEpisodes) { ep ->
                            val isCurrent = ep.slug == currentEpisode?.slug
                            val isInitialFocusTarget = isCurrent || (currentEpisode == null && ep == currentEpisodes.firstOrNull())
                            val epSource = remember { MutableInteractionSource() }
                            val isEpFocused by epSource.collectIsFocusedAsState()

                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .then(if (isInitialFocusTarget) Modifier.focusRequester(drawerFocusRequester) else Modifier)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(
                                        when {
                                            isEpFocused -> CineVietRed
                                            isCurrent -> CineVietRed.copy(alpha = 0.35f)
                                            else -> TvSurfaceHigh.copy(alpha = 0.6f)
                                        }
                                    )
                                    .border(
                                        width = if (isEpFocused) 2.5.dp else if (isCurrent) 1.5.dp else 1.dp,
                                        color = if (isEpFocused || isCurrent) CineVietRedLight else Color.White.copy(alpha = 0.08f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                    .padding(horizontal = 16.dp, vertical = 12.dp)
                                    .focusable(interactionSource = epSource)
                                    .onKeyEvent { event ->
                                        if (event.type == androidx.compose.ui.input.key.KeyEventType.KeyDown) {
                                            if (event.nativeKeyEvent.keyCode == KeyEvent.KEYCODE_DPAD_LEFT ||
                                                event.nativeKeyEvent.keyCode == KeyEvent.KEYCODE_BACK) {
                                                showEpisodeDrawer = false
                                                try { playFocusRequester.requestFocus() } catch (_: Exception) {}
                                                true
                                            } else false
                                        } else false
                                    }
                                    .clickable(interactionSource = epSource, indication = null) {
                                        playEpisode(ep)
                                        showEpisodeDrawer = false
                                        try { playFocusRequester.requestFocus() } catch (_: Exception) {}
                                    }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(
                                                text = ep.name,
                                                color = Color.White,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            if (isCurrent) {
                                                Spacer(modifier = Modifier.width(8.dp))
                                                Box(
                                                    modifier = Modifier
                                                        .background(CineVietRed, RoundedCornerShape(4.dp))
                                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                                ) {
                                                    Text(
                                                        text = "ĐANG PHÁT",
                                                        color = Color.White,
                                                        fontSize = 9.sp,
                                                        fontWeight = FontWeight.Black
                                                    )
                                                }
                                            }
                                        }

                                        val filename = ep.filename ?: ""
                                        if (filename.isNotBlank()) {
                                            Spacer(modifier = Modifier.height(2.dp))
                                            Text(
                                                text = filename,
                                                color = TvOnSurfaceVariant,
                                                fontSize = 11.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }

                                    Icon(
                                        imageVector = if (isCurrent) Icons.Default.GraphicEq else Icons.Default.PlayCircle,
                                        contentDescription = null,
                                        tint = if (isCurrent) CineVietRedLight else Color.White.copy(alpha = 0.6f),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Text(
                        text = "Phím D-PAD để chọn tập • BACK để đóng",
                        color = TvOnSurfaceVariant,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
        }
    }
}

private fun formatPlayerTime(timeMs: Long): String {
    val totalSeconds = (timeMs / 1000).coerceAtLeast(0L)
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val seconds = totalSeconds % 60
    return if (hours > 0) {
        String.format("%02d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format("%02d:%02d", minutes, seconds)
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

private val TRUSTED_EMBED_HOST_SUFFIXES = listOf(
    "cineviet.live",
    "phimapi.com",
    "kkphim.com",
    "kkphimplayer",
    "nguonc.com",
    "streamc.xyz",
    "vicdn.cc",
    "vodphim",
    "playembed",
    "opstream",
    "hydrax",
    "cloudflare.com",
    "challenges.cloudflare.com",
    "jwpcdn.com",
    "byteark.com",
    "akamaized.net",
    "googleapis.com",
    "gstatic.com",
    "vimeo.com",
    "dailymotion.com",
    "youtube.com",
    "youtube-nocookie.com"
)

private fun buildEmbedHeaders(embedUrl: String): Map<String, String> {
    val lower = embedUrl.lowercase(Locale.US)
    val referer = when {
        lower.contains("streamc.xyz") || lower.contains("nguonc.com") -> "https://phim.nguonc.com/"
        lower.contains("playembed.vip") || lower.contains("vodphim.com") -> "https://vodphim.com/"
        else -> "https://cineviet.live/"
    }
    return mapOf("Referer" to referer)
}

private fun isTrustedEmbedHost(host: String): Boolean {
    val clean = host.lowercase(Locale.US)
    return TRUSTED_EMBED_HOST_SUFFIXES.any { suffix ->
        if (suffix.contains('.')) {
            clean == suffix || clean.endsWith(".$suffix")
        } else {
            clean.contains(suffix)
        }
    }
}

private fun isAllowedEmbedNavigation(uri: Uri?, initialHost: String): Boolean {
    if (uri == null) return false
    val scheme = uri.scheme?.lowercase(Locale.US) ?: return false
    if (scheme == "about" || scheme == "blob" || scheme == "data") return true
    if (scheme != "http" && scheme != "https") return false
    val host = uri.host?.lowercase(Locale.US) ?: return false
    if (initialHost.isNotBlank() && (host == initialHost || host.endsWith(".$initialHost") || initialHost.endsWith(".$host"))) {
        return true
    }
    return isTrustedEmbedHost(host)
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun TvEmbedWebPlayer(
    embedUrl: String,
    initialSeekSec: Long,
    isInteractive: Boolean,
    keepScreenAwake: Boolean,
    onWebViewReady: (WebView) -> Unit,
    onLoadingChanged: (Boolean) -> Unit,
    onPlaybackState: (Long, Long, Boolean) -> Unit,
    onPageFailed: (String) -> Unit,
    onDisposeWebView: (WebView) -> Unit,
    modifier: Modifier = Modifier
) {
    val initialHost = remember(embedUrl) {
        runCatching { Uri.parse(embedUrl).host?.lowercase(Locale.US) ?: "" }.getOrDefault("")
    }
    var loadedUrl by remember { mutableStateOf("") }
    var lastInteractive by remember { mutableStateOf(isInteractive) }

    val latestCallbacks = rememberUpdatedState(
        Triple(onLoadingChanged, onPlaybackState, onPageFailed)
    )
    val latestInitialSeekSec = rememberUpdatedState(initialSeekSec)
    val latestEmbedUrl = rememberUpdatedState(embedUrl)

    AndroidView(
        factory = { ctx ->
            lateinit var webView: WebView
            val bridge = object {
                @JavascriptInterface
                fun onState(posSec: Double, durSec: Double, playing: Boolean) {
                    val posMs = if (posSec.isFinite() && posSec >= 0) (posSec * 1000.0).toLong() else -1L
                    val durMs = if (durSec.isFinite() && durSec > 0) (durSec * 1000.0).toLong() else 0L
                    webView.post {
                        latestCallbacks.value.second(posMs, durMs, playing)
                    }
                }

                @JavascriptInterface
                fun onBlocked(host: String?) {
                    val targetHost = host?.takeIf { it.isNotBlank() } ?: initialHost.ifBlank { "nguồn phát" }
                    webView.post {
                        latestCallbacks.value.first(false)
                        latestCallbacks.value.third(
                            "Nguồn phát Web ($targetHost) đang chặn truy cập từ thiết bị hoặc mạng hiện tại. Vui lòng chọn server hoặc tập khác."
                        )
                    }
                }
            }

            webView = WebView(ctx).apply {
                layoutParams = FrameLayout.LayoutParams(
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT
                )
                setBackgroundColor(AndroidColor.BLACK)
                keepScreenOn = keepScreenAwake
                isFocusable = isInteractive
                isFocusableInTouchMode = isInteractive
                descendantFocusability = if (isInteractive) {
                    android.view.ViewGroup.FOCUS_AFTER_DESCENDANTS
                } else {
                    android.view.ViewGroup.FOCUS_BLOCK_DESCENDANTS
                }

                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    databaseEnabled = true
                    mediaPlaybackRequiresUserGesture = false
                    loadWithOverviewMode = true
                    useWideViewPort = true
                    setSupportZoom(false)
                    builtInZoomControls = false
                    setSupportMultipleWindows(true)
                    javaScriptCanOpenWindowsAutomatically = false
                    mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                    // Keep the device's real Android Chrome WebView UA (strip only the "; wv" WebView marker)
                    // so TLS/JA3 fingerprint matches navigator/UA and avoids Cloudflare WAF blocks.
                    val defaultUa = userAgentString ?: ""
                    if (defaultUa.isNotBlank()) {
                        userAgentString = defaultUa.replace("; wv)", ")").replace("; wv;", ";")
                    }
                }

                runCatching {
                    val cookieManager = CookieManager.getInstance()
                    cookieManager.setAcceptCookie(true)
                    cookieManager.setAcceptThirdPartyCookies(this, true)
                }

                addJavascriptInterface(bridge, "CineVietTvBridge")

                webChromeClient = object : WebChromeClient() {
                    override fun onCreateWindow(
                        view: WebView?,
                        isDialog: Boolean,
                        isUserGesture: Boolean,
                        resultMsg: Message?
                    ): Boolean {
                        return false
                    }
                }

                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView?,
                        request: WebResourceRequest?
                    ): Boolean {
                        if (request?.isForMainFrame == false) return false
                        val uri = request?.url ?: return true
                        return !isAllowedEmbedNavigation(uri, initialHost)
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        latestCallbacks.value.first(false)
                        val seekInit = latestInitialSeekSec.value.coerceAtLeast(0L)
                        view?.evaluateJavascript(
                            """
                            (function() {
                              var bodyText = (document.body && document.body.innerText) || '';
                              var titleText = document.title || '';
                              if (
                                bodyText.indexOf('Sorry, you have been blocked') !== -1 ||
                                bodyText.indexOf('You are unable to access') !== -1 ||
                                titleText.indexOf('Attention Required!') !== -1
                              ) {
                                if (window.CineVietTvBridge && window.CineVietTvBridge.onBlocked) {
                                  window.CineVietTvBridge.onBlocked(location.hostname || '');
                                }
                                return;
                              }
                              if (window.__cinevietTvInstalled) return;
                              window.__cinevietTvInstalled = true;
                              var initialSeek = $seekInit;
                              var seekApplied = false;
                              function findVideo() {
                                return document.querySelector('video');
                              }
                              function notifyState() {
                                var v = findVideo();
                                if (!v || !window.CineVietTvBridge) return;
                                if (initialSeek > 5 && !seekApplied && v.readyState >= 1 && v.duration > initialSeek) {
                                  seekApplied = true;
                                  try { v.currentTime = initialSeek; } catch (e) {}
                                }
                                try {
                                  window.CineVietTvBridge.onState(
                                    Number(v.currentTime || 0),
                                    Number(v.duration || 0),
                                    Boolean(!v.paused && !v.ended)
                                  );
                                } catch (e) {}
                              }
                              window.__cinevietToggle = function() {
                                var v = findVideo();
                                if (v) {
                                  if (v.paused) { v.play().catch(function(){}); } else { v.pause(); }
                                  notifyState();
                                  return true;
                                }
                                var btn = document.querySelector('.jw-display-icon-container, .vjs-big-play-button, button[aria-label*="Play"], .play-button');
                                if (btn) { btn.click(); return true; }
                                return false;
                              };
                              window.__cinevietSeek = function(deltaSec) {
                                var v = findVideo();
                                if (!v || !isFinite(v.duration)) return false;
                                v.currentTime = Math.max(0, Math.min(v.duration, (v.currentTime || 0) + Number(deltaSec || 0)));
                                notifyState();
                                return true;
                              };
                              setInterval(notifyState, 1500);
                              notifyState();
                            })();
                            """.trimIndent(),
                            null
                        )
                    }

                    override fun onReceivedError(
                        view: WebView?,
                        errorCode: Int,
                        description: String?,
                        failingUrl: String?
                    ) {
                        if (failingUrl == null || failingUrl == latestEmbedUrl.value) {
                            latestCallbacks.value.third("Không tải được trình phát Web ($description). Vui lòng chọn tập hoặc server khác.")
                        }
                    }
                }

                loadedUrl = embedUrl
                loadUrl(embedUrl, buildEmbedHeaders(embedUrl))
            }
            onWebViewReady(webView)
            webView
        },
        update = { webView ->
            if (webView.keepScreenOn != keepScreenAwake) {
                webView.keepScreenOn = keepScreenAwake
            }
            if (lastInteractive != isInteractive) {
                lastInteractive = isInteractive
                webView.isFocusable = isInteractive
                webView.isFocusableInTouchMode = isInteractive
                webView.descendantFocusability = if (isInteractive) {
                    android.view.ViewGroup.FOCUS_AFTER_DESCENDANTS
                } else {
                    android.view.ViewGroup.FOCUS_BLOCK_DESCENDANTS
                }
                if (isInteractive) {
                    webView.requestFocus()
                }
            }
            if (loadedUrl != embedUrl) {
                loadedUrl = embedUrl
                onLoadingChanged(true)
                webView.loadUrl(embedUrl, buildEmbedHeaders(embedUrl))
            }
        },
        onRelease = { webView ->
            onDisposeWebView(webView)
            runCatching {
                webView.stopLoading()
                webView.loadUrl("about:blank")
                webView.removeJavascriptInterface("CineVietTvBridge")
                webView.destroy()
            }
        },
        modifier = modifier
    )
}
