import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Signature 2px Tết Đinh Mùi 2027 crimson-gold gradient hairline
class HolidayStringLightBar extends StatelessWidget {
  final double height;

  const HolidayStringLightBar({super.key, this.height = 2.0});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      width: double.infinity,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [
            Color(0xFF7A0C1A),
            AppTheme.gold,
            AppTheme.primary,
            AppTheme.gold,
            Color(0xFF7A0C1A),
          ],
        ),
        boxShadow: [
          BoxShadow(
            color: Color(0x66F5C542),
            blurRadius: 10,
            offset: Offset(0, 1),
          ),
        ],
      ),
    );
  }
}

/// Tết Đinh Mùi 2027 "CINEVIET" brand logo lockup
class FestiveBrandLogo extends StatelessWidget {
  final double fontSize;

  const FestiveBrandLogo({super.key, this.fontSize = 21});

  @override
  Widget build(BuildContext context) {
    final double iconSize = (fontSize * 1.45).clamp(24.0, 38.0);
    return Semantics(
      label: 'CineViet',
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Image.asset(
            'assets/tet/logo-tet-2027.png',
            width: iconSize,
            height: iconSize,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => Container(
              width: iconSize,
              height: iconSize,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppTheme.primaryLight,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppTheme.gold, width: 1.4),
              ),
              child: Text(
                'C',
                style: TextStyle(
                  color: AppTheme.gold,
                  fontSize: fontSize * 0.85,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          RichText(
            text: TextSpan(
              style: TextStyle(
                fontSize: fontSize,
                fontWeight: FontWeight.w900,
                letterSpacing: 1.2,
                height: 1.0,
              ),
              children: const [
                TextSpan(
                  text: 'CINE',
                  style: TextStyle(color: AppTheme.textPrimary),
                ),
                TextSpan(
                  text: 'VIET',
                  style: TextStyle(
                    color: AppTheme.gold,
                    shadows: [
                      Shadow(color: Color(0x77F5C542), blurRadius: 10),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Subtle warm golden & crimson Tết bokeh accents tucked behind hero content (never interactive)
class WinterBackdropGlow extends StatelessWidget {
  const WinterBackdropGlow({super.key});

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Stack(
        children: [
          Positioned(
            top: -70,
            right: -40,
            child: Container(
              width: 240,
              height: 240,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    AppTheme.gold.withOpacity(0.14),
                    AppTheme.primary.withOpacity(0.08),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),
          const Positioned(
            top: 24,
            left: 22,
            child: _TetSparkDot(size: 5, opacity: 0.30),
          ),
          const Positioned(
            top: 66,
            right: 42,
            child: _TetSparkDot(size: 4, color: AppTheme.primary, opacity: 0.28),
          ),
          const Positioned(
            top: 118,
            left: 112,
            child: _TetSparkDot(size: 4, opacity: 0.22),
          ),
          const Positioned(
            top: 90,
            right: 120,
            child: _TetSparkDot(size: 5, color: AppTheme.gold, opacity: 0.24),
          ),
        ],
      ),
    );
  }
}

class _TetSparkDot extends StatelessWidget {
  final double size;
  final double opacity;
  final Color color;

  const _TetSparkDot({
    required this.size,
    required this.opacity,
    this.color = AppTheme.gold,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: color.withOpacity(opacity),
      ),
    );
  }
}
