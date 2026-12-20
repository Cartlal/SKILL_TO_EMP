import 'package:flutter_test/flutter_test.dart';
import 'package:udyog_setu/api.dart';

void main() {
  test('localized names fall back to English', () {
    expect(loc({'en': 'JavaScript', 'kn': 'ಜಾವಾಸ್ಕ್ರಿಪ್ಟ್'}, 'kn'), 'ಜಾವಾಸ್ಕ್ರಿಪ್ಟ್');
    expect(loc({'en': 'JavaScript'}, 'hi'), 'JavaScript');
    expect(loc(null), '');
  });

  test('site origin is the API base without /api', () {
    expect(siteOrigin.endsWith('/api'), isFalse);
    expect(apiBase.startsWith(siteOrigin), isTrue);
  });
}
