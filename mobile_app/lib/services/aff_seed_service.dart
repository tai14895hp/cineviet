import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import 'backend_service.dart';

typedef AffSeedUrlLauncher = Future<bool> Function(Uri uri);

class AffSeedService {
  static const String _lastSeedKey = 'cv_aff_seed_last_ms';

  static bool _firedInSession = false;
  static bool _inFlight = false;
  static Map<String, dynamic>? _cachedConfig;
  static AffSeedUrlLauncher? _launcherOverride;

  @visibleForTesting
  static void resetForTesting() {
    _firedInSession = false;
    _inFlight = false;
    _cachedConfig = null;
    _launcherOverride = null;
  }

  @visibleForTesting
  static void setLauncherForTesting(AffSeedUrlLauncher? launcher) {
    _launcherOverride = launcher;
  }

  static Future<bool> _openExternal(Uri uri) async {
    if (_launcherOverride != null) {
      return _launcherOverride!(uri);
    }
    try {
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (launched) return true;
    } catch (_) {}
    try {
      return await launchUrl(uri, mode: LaunchMode.platformDefault);
    } catch (_) {
      return false;
    }
  }

  static Future<Map<String, dynamic>?> _fetchConfig(String sub) async {
    try {
      final res = await BackendService.request(
        '/api/aff-seed',
        query: {'sub': sub},
      );
      if (res != null &&
          res['status'] == true &&
          res['data'] is Map<String, dynamic>) {
        final data = Map<String, dynamic>.from(
          res['data'] as Map<String, dynamic>,
        );
        _cachedConfig = data;
        return data;
      }
    } catch (_) {}
    return null;
  }

  /// Preload affiliate seeder config in background during app startup.
  static Future<void> warmUp({String sub = 'app-home'}) async {
    if (_firedInSession) return;
    await _fetchConfig(sub);
  }

  /// Trigger Shopee affiliate seed at most once per [cap_hours] and once per session.
  /// Opens the Shopee tracking URL externally so iOS/Android jumps into the Shopee app.
  static Future<bool> maybeSeed({
    required String sub,
    String path = '/',
  }) async {
    if (_firedInSession || _inFlight) return false;
    _inFlight = true;
    try {
      final cfg = _cachedConfig ?? await _fetchConfig(sub);
      if (cfg == null || cfg['enabled'] != true) return false;

      final link = (cfg['link'] ?? '').toString().trim();
      final uri = Uri.tryParse(link);
      if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http')) {
        return false;
      }

      final capHoursRaw = cfg['cap_hours'];
      final capHours = (capHoursRaw is num && capHoursRaw > 0)
          ? capHoursRaw.toInt().clamp(1, 720)
          : 12;
      final capMs = capHours * 3600 * 1000;

      final prefs = await SharedPreferences.getInstance();
      final lastMs = prefs.getInt(_lastSeedKey) ?? 0;
      final nowMs = DateTime.now().millisecondsSinceEpoch;
      if (lastMs > 0 && nowMs - lastMs < capMs) {
        _firedInSession = true;
        return false;
      }

      // Mark before opening external app so a quick app switch cannot double-fire.
      _firedInSession = true;
      await prefs.setInt(_lastSeedKey, nowMs);

      final opened = await _openExternal(uri);
      if (!opened) return false;

      final idx = cfg['idx'] is num ? (cfg['idx'] as num).toInt() : 0;
      unawaited(
        BackendService.request(
          '/api/aff-seed/hit',
          body: <String, dynamic>{
            'idx': idx,
            'link': link,
            'path': path,
            'm': 'm',
            'sub': sub,
          },
        ),
      );
      return true;
    } catch (_) {
      return false;
    } finally {
      _inFlight = false;
    }
  }
}
