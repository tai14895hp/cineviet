import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:cineviet/services/aff_seed_service.dart';
import 'package:cineviet/services/backend_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    AffSeedService.resetForTesting();
  });

  test('does not fire when seeder is disabled on backend', () async {
    final opened = <Uri>[];
    AffSeedService.setLauncherForTesting((uri) async {
      opened.add(uri);
      return true;
    });
    BackendService.setClientForTesting(MockClient((req) async {
      return http.Response(
        json.encode({'status': true, 'data': {'enabled': false}}),
        200,
      );
    }));

    final result = await AffSeedService.maybeSeed(sub: 'app-detail', path: '/phim/test');
    expect(result, isFalse);
    expect(opened, isEmpty);
  });

  test('opens Shopee tracking link once, logs hit, and respects cap_hours', () async {
    final opened = <Uri>[];
    final hits = <Map<String, dynamic>>[];

    AffSeedService.setLauncherForTesting((uri) async {
      opened.add(uri);
      return true;
    });

    BackendService.setClientForTesting(MockClient((req) async {
      if (req.url.path.endsWith('/api/aff-seed')) {
        return http.Response(
          json.encode({
            'status': true,
            'data': {
              'enabled': true,
              'link': 'https://s.shopee.vn/1W1WK10j5E',
              'idx': 3,
              'total': 40,
              'cap_hours': 12,
              'sub': 'app-detail',
            },
          }),
          200,
        );
      }
      if (req.url.path.endsWith('/api/aff-seed/hit')) {
        hits.add(json.decode(req.body) as Map<String, dynamic>);
        return http.Response(json.encode({'status': true}), 200);
      }
      return http.Response(json.encode({'status': false}), 404);
    }));

    final first = await AffSeedService.maybeSeed(sub: 'app-detail', path: '/phim/test-1');
    await Future<void>.delayed(const Duration(milliseconds: 20));

    expect(first, isTrue);
    expect(opened.length, 1);
    expect(opened.first.toString(), 'https://s.shopee.vn/1W1WK10j5E');
    expect(hits.length, 1);
    expect(hits.first['sub'], 'app-detail');
    expect(hits.first['idx'], 3);
    expect(hits.first['m'], 'm');

    // Simulate app relaunch within 12h cap: must NOT fire again.
    AffSeedService.resetForTesting();
    AffSeedService.setLauncherForTesting((uri) async {
      opened.add(uri);
      return true;
    });
    final second = await AffSeedService.maybeSeed(sub: 'app-catalog', path: '/kham-pha');
    expect(second, isFalse);
    expect(opened.length, 1);
  });
}
