package live.cineviet.tv.ui.theme

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

// CineViet Tết Đinh Mùi 2027 Cinema Edition Palette (Unified across Web, Mobile & TV)
val CineVietRed = Color(0xFFD91E2A)      // Tết Crimson
val CineVietRedLight = Color(0xFFB91C1C) // Deep Crimson
val CineVietRedDark = Color(0xFF7A0C1A)

// Deep Crimson-Black Lacquer Surfaces
val TvBackground = Color(0xFF160407)       // Crimson-Black Canvas
val TvSurface = Color(0xFF1E070C)          // Crimson Rail
val TvSurfaceLow = Color(0xFF270A10)       // Lacquer Low
val TvSurfaceContainer = Color(0xFF310D14) // Lacquer Elevated
val TvSurfaceHigh = Color(0xFF3D111A)      // Lacquer Modal
val TvSurfaceHighest = Color(0xFF4B1621)
val TvFrostBorder = Color(0x38F5C542)      // Subtle Gold Hairline

// Text Colors
val TvOnSurface = Color(0xFFFFF6E0)
val TvOnSurfaceVariant = Color(0xFFF5DFB0)
val TvOnSurfaceMuted = Color(0xFFD8BC94)

// Festive Accents
val TvGold = Color(0xFFF5C542)             // Tết Gold
val CineVietGold = TvGold
val GoldRating = TvGold
val TvAmberGlow = Color(0xFFF59E0B)
val EmeraldGreen = Color(0xFF10B981)       // Jade Accent
val TvFrostCyan = Color(0xFFF5C542)        // Gold Highlight (legacy alias)
val TvSurfaceContainerHighest = TvSurfaceHighest
val TvFocusBorder = TvGold                 // High-contrast Gold D-Pad Ring
val TvFocusGlow = Color(0x66F5C542)

// Brand & Holiday Gradients
val PrimaryRedGradient = Brush.horizontalGradient(listOf(CineVietRed, CineVietRedLight))
val CardSurfaceGradient = Brush.verticalGradient(listOf(TvSurfaceContainer, TvSurfaceLow))
val ScrimDarkGradient = Brush.verticalGradient(listOf(Color.Transparent, Color(0x99160407), Color(0xFF160407)))
val HolidayLightBarGradient = Brush.horizontalGradient(listOf(CineVietRedDark, TvGold, CineVietRed, TvGold, CineVietRedDark))
