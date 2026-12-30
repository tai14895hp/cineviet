package live.cineviet.tv.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.tv.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import live.cineviet.tv.R
import live.cineviet.tv.ui.theme.TvGold
import live.cineviet.tv.ui.theme.TvOnSurface

/**
 * Tết Đinh Mùi 2027 CineViet Logo lockup.
 */
@Composable
fun FestiveBrandLogo(
    width: Dp = 196.dp,
    modifier: Modifier = Modifier
) {
    val height = width * (72f / 238f)
    val iconSize = (height * 0.78f).coerceIn(26.dp, 46.dp)
    val fontSp = (height.value * 0.38f).coerceIn(16f, 26f).sp

    Row(
        modifier = modifier.width(width).height(height),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Image(
            painter = painterResource(id = R.drawable.logo_tet_2027),
            contentDescription = "CineViet Tết 2027",
            modifier = Modifier.size(iconSize),
            contentScale = ContentScale.Fit
        )
        Text(
            text = buildAnnotatedString {
                withStyle(SpanStyle(color = TvOnSurface, fontWeight = FontWeight.Black)) {
                    append("CINE")
                }
                withStyle(SpanStyle(color = TvGold, fontWeight = FontWeight.Black)) {
                    append("VIET")
                }
            },
            fontSize = fontSp,
            letterSpacing = 1.2.sp
        )
    }
}
