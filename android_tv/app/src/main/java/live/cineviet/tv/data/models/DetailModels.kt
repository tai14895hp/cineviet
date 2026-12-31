package live.cineviet.tv.data.models

import com.google.gson.annotations.SerializedName
import java.net.URLEncoder

data class MovieDetailData(
    @SerializedName("movie") val movie: MovieDetail = MovieDetail(),
    @SerializedName("episodes") val episodes: List<EpisodeServer> = emptyList(),
    @SerializedName("inWatchlist") val inWatchlist: Boolean = false,
    @SerializedName("watchedHistory") val watchedHistory: WatchHistoryItem? = null
)

data class MovieDetail(
    @SerializedName("id") val id: String? = null,
    @SerializedName("name") val name: String = "",
    @SerializedName("slug") val slug: String = "",
    @SerializedName("origin_name") val originName: String? = null,
    @SerializedName("content") val content: String? = null,
    @SerializedName("type") val type: String? = null,
    @SerializedName("status") val status: String? = null,
    @SerializedName("thumb_url") val thumbUrl: String? = null,
    @SerializedName("poster_url") val posterUrl: String? = null,
    @SerializedName("trailer_url") val trailerUrl: String? = null,
    @SerializedName("time") val time: String? = null,
    @SerializedName("episode_current") val episodeCurrent: String? = null,
    @SerializedName("episode_total") val episodeTotal: String? = null,
    @SerializedName("quality") val quality: String? = null,
    @SerializedName("lang") val lang: String? = null,
    @SerializedName("year") val year: Any? = null,
    @SerializedName("view") val view: Any? = null,
    @SerializedName("actor") val actor: List<String>? = emptyList(),
    @SerializedName("director") val director: List<String>? = emptyList(),
    @SerializedName("category") val category: List<CategoryItem>? = emptyList(),
    @SerializedName("country") val country: List<CountryItem>? = emptyList(),
    @SerializedName("tmdb_cast") val tmdbCast: List<TmdbCast>? = emptyList(),
    @SerializedName("tmdb_directors") val tmdbDirectors: List<TmdbDirector>? = emptyList(),
    @SerializedName("credits") val credits: CreditsData? = null
) {
    val allCast: List<TmdbCast>
        get() = if (!tmdbCast.isNullOrEmpty()) tmdbCast else (credits?.cast ?: emptyList())

    val allDirectors: List<TmdbDirector>
        get() = if (!tmdbDirectors.isNullOrEmpty()) tmdbDirectors else (credits?.directors ?: emptyList())

    fun getBackdrop(): String {
        val candidate = thumbUrl ?: posterUrl ?: ""
        if (candidate.startsWith("http://") || candidate.startsWith("https://")) return candidate
        if (candidate.isNotBlank()) return "https://phimimg.com/$candidate"
        return ""
    }

    fun getPoster(): String {
        val candidate = posterUrl ?: thumbUrl ?: ""
        if (candidate.startsWith("http://") || candidate.startsWith("https://")) return candidate
        if (candidate.isNotBlank()) return "https://phimimg.com/$candidate"
        return ""
    }
}

data class CategoryItem(
    @SerializedName("id") val id: String? = null,
    @SerializedName("name") val name: String = "",
    @SerializedName("slug") val slug: String = ""
)

data class CountryItem(
    @SerializedName("id") val id: String? = null,
    @SerializedName("name") val name: String = "",
    @SerializedName("slug") val slug: String = ""
)

data class TmdbCast(
    @SerializedName("id") val id: Any? = null,
    @SerializedName("name") val name: String = "",
    @SerializedName("character") val character: String? = null,
    @SerializedName("profile_path") val profilePath: String? = null,
    @SerializedName("avatar") val avatar: String? = null
) {
    val portraitUrl: String
        get() {
            if (!avatar.isNullOrBlank() && !avatar.contains("/api/person/avatar")) {
                if (avatar.startsWith("http://") || avatar.startsWith("https://")) return avatar
                return "https://image.tmdb.org/t/p/w185$avatar"
            }
            if (!profilePath.isNullOrBlank()) {
                if (profilePath.startsWith("http://") || profilePath.startsWith("https://")) return profilePath
                return "https://image.tmdb.org/t/p/w185$profilePath"
            }
            if (name.isNotBlank()) {
                val encoded = try { URLEncoder.encode(name, "UTF-8") } catch (_: Exception) { name }
                return "https://ui-avatars.com/api/?name=$encoded&background=1d1f29&color=e50914&size=256&bold=true"
            }
            return ""
        }
}

data class TmdbDirector(
    @SerializedName("id") val id: Any? = null,
    @SerializedName("name") val name: String = "",
    @SerializedName("job") val job: String? = null,
    @SerializedName("profile_path") val profilePath: String? = null,
    @SerializedName("avatar") val avatar: String? = null
) {
    val portraitUrl: String
        get() {
            if (!avatar.isNullOrBlank() && !avatar.contains("/api/person/avatar")) {
                if (avatar.startsWith("http://") || avatar.startsWith("https://")) return avatar
                return "https://image.tmdb.org/t/p/w185$avatar"
            }
            if (!profilePath.isNullOrBlank()) {
                if (profilePath.startsWith("http://") || profilePath.startsWith("https://")) return profilePath
                return "https://image.tmdb.org/t/p/w185$profilePath"
            }
            if (name.isNotBlank()) {
                val encoded = try { URLEncoder.encode(name, "UTF-8") } catch (_: Exception) { name }
                return "https://ui-avatars.com/api/?name=$encoded&background=1d1f29&color=f59e0b&size=256&bold=true"
            }
            return ""
        }
}

data class CreditsData(
    @SerializedName("cast") val cast: List<TmdbCast>? = emptyList(),
    @SerializedName("directors") val directors: List<TmdbDirector>? = emptyList()
)

data class EpisodeServer(
    @SerializedName("server_name") val serverName: String = "",
    @SerializedName("server_data") val serverData: List<EpisodeItem> = emptyList()
)

data class EpisodeItem(
    @SerializedName("name") val name: String = "",
    @SerializedName("slug") val slug: String = "",
    @SerializedName("filename") val filename: String? = null,
    @SerializedName("link_embed") val linkEmbed: String? = null,
    @SerializedName("link_m3u8") val linkM3u8: String? = null
) {
    fun resolveHlsUrl(): String {
        val m3u8 = linkM3u8?.trim() ?: ""
        if (m3u8.isNotBlank()) {
            // Backend emits relative resolver endpoints (e.g. /api/stream/nguonc?...)
            // for NguonC; ExoPlayer needs an absolute media URL.
            if (m3u8.startsWith("/")) return "https://cineviet.live$m3u8"
            return m3u8
        }
        val embed = linkEmbed?.trim() ?: ""
        if (embed.isBlank()) return ""

        val vicdnMatch = Regex("/embed/vicdn/([^/?#]+)").find(embed)?.groupValues?.getOrNull(1)
        if (!vicdnMatch.isNullOrBlank()) {
            return "https://cineviet.live/api/stream/vicdn/$vicdnMatch/master.m3u8"
        }

        val urlMatch = Regex("(?:url|file)=([^&]+)").find(embed)?.groupValues?.getOrNull(1)
        if (!urlMatch.isNullOrBlank()) {
            return try {
                java.net.URLDecoder.decode(urlMatch, "UTF-8")
            } catch (_: Exception) {
                ""
            }
        }
        return ""
    }

    fun resolveWebEmbedUrl(): String {
        val raw = linkEmbed?.trim() ?: ""
        if (raw.isBlank()) return ""
        // streamc embed is behind a Cloudflare WAF that blocks TV networks;
        // NguonC now plays through resolveHlsUrl(), so never fall back to it.
        if (raw.contains("streamc.xyz", ignoreCase = true)) return ""
        if (raw.startsWith("/")) return "https://cineviet.live$raw"
        if (raw.startsWith("http://cineviet.live")) {
            return raw.replace("http://cineviet.live", "https://cineviet.live")
        }
        return raw
    }
}

fun selectTvPlayableServers(rawEpisodes: List<EpisodeServer>): List<EpisodeServer> {
    if (rawEpisodes.isEmpty()) return emptyList()
    val kkphimHls = mutableListOf<EpisodeServer>()
    val otherHls = mutableListOf<EpisodeServer>()
    val embedOnly = mutableListOf<EpisodeServer>()

    for (srv in rawEpisodes) {
        val hasHls = srv.serverData.any { it.resolveHlsUrl().isNotBlank() }
        val hasEmbed = srv.serverData.any { it.resolveWebEmbedUrl().isNotBlank() }
        val name = srv.serverName.lowercase()
        val isSecondary = name.contains("nc") || name.contains("nguonc") || name.contains("song ngữ") ||
            name.contains("vicdn") || name.contains("vp") || name.contains("vodphim")
        when {
            hasHls && !isSecondary -> kkphimHls.add(srv)
            hasHls -> otherHls.add(srv)
            hasEmbed -> embedOnly.add(srv)
        }
    }
    val ordered = kkphimHls + otherHls + embedOnly
    return ordered.ifEmpty { rawEpisodes }
}
