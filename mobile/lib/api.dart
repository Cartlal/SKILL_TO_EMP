import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

/// The deployed backend. Override for a local server with
/// `flutter run --dart-define=API_BASE=http://10.0.2.2:5000/api` (10.0.2.2 is the PC from an Android emulator).
const String apiBase = String.fromEnvironment('API_BASE', defaultValue: 'https://udyogsetu.nivasetu.info/api');

/// The site the API belongs to, for share links and server-relative paths such as `/api/credentials/x/qr.png`.
final String siteOrigin = Uri.parse(apiBase).replace(path: '').toString().replaceAll(RegExp(r'/$'), '');

class ApiException implements Exception {
  ApiException(this.status, this.code, this.message, {this.cause});
  final int status;
  final String code;
  final String message;

  /// The underlying network error, for debugging. Not shown to the learner.
  final Object? cause;
  @override
  String toString() => message;
}

/// One client for the whole app. The server signs in with an httpOnly session cookie; a browser keeps it
/// automatically, so here we read it from the login response, keep it in the phone's secure storage and send it back.
class Api {
  Api._();
  static final Api instance = Api._();

  static const _storage = FlutterSecureStorage();
  static const _key = 'session_cookie';
  String? _cookie;

  /// Called when the server says the session is gone, so the app can return to sign in.
  void Function()? onSignedOut;

  Future<bool> restore() async {
    _cookie = await _storage.read(key: _key);
    return _cookie != null;
  }

  bool get signedIn => _cookie != null;

  Map<String, String> get authHeaders => {'cookie': ?_cookie};

  Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await _network(
      () => http.post(
        Uri.parse('$apiBase/auth/login'),
        headers: {'content-type': 'application/json'},
        body: jsonEncode({'email': email.trim(), 'password': password, 'role': 'learner', 'keepSignedIn': true}),
      ),
    );
    final data = _unwrap(res) as Map<String, dynamic>;
    final setCookie = res.headers['set-cookie'];
    if (setCookie == null) throw ApiException(500, 'NO_SESSION', 'The server did not start a session');
    _cookie = setCookie.split(';').first;
    await _storage.write(key: _key, value: _cookie);
    return data['user'] as Map<String, dynamic>;
  }

  Future<void> logout() async {
    try {
      await post('/auth/logout');
    } catch (_) {
      // Signing out locally still works when the server cannot be reached.
    }
    await _forget();
  }

  Future<void> _forget() async {
    _cookie = null;
    await _storage.delete(key: _key);
  }

  Future<dynamic> get(String path) async => _send(() => http.get(Uri.parse('$apiBase$path'), headers: authHeaders));

  Future<dynamic> post(String path, [Object? body]) async =>
      _send(() => http.post(Uri.parse('$apiBase$path'), headers: {...authHeaders, 'content-type': 'application/json'}, body: jsonEncode(body ?? {})));

  Future<dynamic> _send(Future<http.Response> Function() call) async {
    final res = await _network(call);
    if (res.statusCode == 401 && _cookie != null) {
      await _forget();
      onSignedOut?.call();
    }
    return _unwrap(res);
  }

  /// Runs the request and turns each kind of network failure into a message the learner can act on.
  /// The original error is kept on the exception and printed in debug builds, so a failure can be traced.
  Future<http.Response> _network(Future<http.Response> Function() call) async {
    try {
      return await call().timeout(const Duration(seconds: 25));
    } on TimeoutException catch (e) {
      throw _offline('TIMEOUT', 'The server took too long to answer. Try again.', e);
    } on HandshakeException catch (e) {
      throw _offline('TLS', 'Could not make a secure connection to the server. Check the phone date and time.', e);
    } on SocketException catch (e) {
      throw _offline('OFFLINE', 'Could not reach the server. Check your connection and try again.', e);
    } on http.ClientException catch (e) {
      throw _offline('OFFLINE', 'Could not reach the server. Check your connection and try again.', e);
    }
  }

  ApiException _offline(String code, String message, Object cause) {
    if (kDebugMode) debugPrint('Network error on $apiBase: $cause');
    // Release builds print no logs, so the reason is added to the message: it is what tells a DNS failure, a
    // blocked network and a bad certificate apart when a learner reports "cannot connect".
    final reason = '$cause'.replaceAll(RegExp(r'\s+'), ' ');
    final short = reason.length > 110 ? '${reason.substring(0, 110)}…' : reason;
    return ApiException(0, code, '$message\n($short)', cause: cause);
  }

  /// Every response is `{ success, data }` or `{ success: false, error: { code, message } }`.
  dynamic _unwrap(http.Response res) {
    Map<String, dynamic> json;
    try {
      json = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {
      throw ApiException(res.statusCode, 'BAD_RESPONSE', 'Unexpected reply from the server (${res.statusCode})');
    }
    if (res.statusCode >= 200 && res.statusCode < 300 && json['success'] == true) return json['data'];
    final err = (json['error'] as Map<String, dynamic>?) ?? {};
    throw ApiException(res.statusCode, '${err['code'] ?? 'ERROR'}', '${err['message'] ?? 'Something went wrong'}');
  }
}

/// Skill names come as `{ en, kn?, hi?, mr? }`. The app text is English for now; names show in the learner's language when one exists.
String loc(dynamic name, [String lang = 'en']) {
  if (name is Map) return (name[lang] ?? name['en'] ?? '').toString();
  return name?.toString() ?? '';
}

String shortDate(String? iso) {
  if (iso == null) return '';
  final d = DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${d.day} ${m[d.month - 1]} ${d.year}';
}

const levelLabels = ['None', 'Beginner', 'Working', 'Strong'];
