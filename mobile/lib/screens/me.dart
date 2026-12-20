import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../widgets.dart';

/// The learner's credential with its QR code and share link, learning progress, and sign out.
class MeScreen extends StatelessWidget {
  const MeScreen({super.key, required this.onSignOut});
  final Future<void> Function() onSignOut;

  Future<Map<String, dynamic>> _load() async {
    final results = await Future.wait([Api.instance.get('/credentials/me'), Api.instance.get('/learning/progress/me')]);
    return {'cred': results[0], 'progress': results[1]};
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Me', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: Loader<Map<String, dynamic>>(
        load: _load,
        builder: (context, d, _) {
          final data = d['cred'] as Map<String, dynamic>;
          final cred = data['credential'] as Map<String, dynamic>?;
          final proven = data['proven'] as Map<String, dynamic>;
          final canIssue = data['canIssue'] as Map<String, dynamic>;
          final progress = d['progress'] as Map<String, dynamic>;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            children: [
              if (cred == null)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('No credential yet', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                        const SizedBox(height: 6),
                        Text(
                          canIssue['ok'] == true
                              ? 'You can claim your credential on the website now.'
                              : '${canIssue['reason'] ?? 'Prove at least one skill at Working level to earn one.'}',
                        ),
                        const SizedBox(height: 6),
                        Text('${proven['count']} of ${proven['required']} required skills proven', style: const TextStyle(color: Colors.black54)),
                      ],
                    ),
                  ),
                )
              else
                _CredentialCard(cred: cred),
              const Section('Learning'),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.school_outlined, color: brandBlue),
                  title: Text('${progress['completed']} of ${progress['total']} topics done'),
                  subtitle: Text('${progress['studying']} being studied'),
                  trailing: Text('${progress['percent']}%', style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              ),
              const Section('Account'),
              Card(
                child: Column(
                  children: [
                    ListTile(
                      leading: const Icon(Icons.open_in_browser),
                      title: const Text('Open the website'),
                      subtitle: const Text('Challenges, projects and your profile'),
                      onTap: () => launchUrl(Uri.parse(siteOrigin), mode: LaunchMode.externalApplication),
                    ),
                    const Divider(height: 1),
                    ListTile(leading: const Icon(Icons.logout), title: const Text('Sign out'), onTap: onSignOut),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Connected to $siteOrigin',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: Colors.black38),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _CredentialCard extends StatelessWidget {
  const _CredentialCard({required this.cred});
  final Map<String, dynamic> cred;

  @override
  Widget build(BuildContext context) {
    final payload = cred['payload'] as Map<String, dynamic>;
    final skills = (payload['skills'] as List).cast<Map<String, dynamic>>();
    final active = cred['status'] == 'active';
    final shareUrl = '$siteOrigin${cred['shareUrl']}';
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(active ? Icons.verified : Icons.block, color: active ? brandBlue : Colors.redAccent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text('${(payload['role'] as Map)['title']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                ),
                Pill(active ? 'Active' : 'Revoked', filled: active, color: active ? brandBlue : Colors.redAccent),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              '${cred['id']} · ${(payload['holder'] as Map)['pseudonym']} · issued ${shortDate(cred['issuedAt'] as String?)}',
              style: const TextStyle(color: Colors.black54, fontSize: 13),
            ),
            const SizedBox(height: 12),
            Center(
              child: Image.network(
                '$siteOrigin${cred['qrUrl']}',
                headers: Api.instance.authHeaders,
                width: 180,
                height: 180,
                errorBuilder: (_, _, _) => const SizedBox(height: 60, child: Center(child: Text('QR code could not load'))),
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Anyone can scan this to check the credential is genuine.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: Colors.black54),
            ),
            const Section('Proven skills'),
            for (final s in skills)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Expanded(child: Text(loc(s['name']))),
                    LevelBars(level: (s['level'] as num).toInt()),
                    const SizedBox(width: 8),
                    SizedBox(
                      width: 64,
                      child: Text('${s['levelLabel']}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => SharePlus.instance.share(ShareParams(text: 'My verified skills on Udyog Setu: $shareUrl')),
                    icon: const Icon(Icons.share),
                    label: const Text('Share'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => launchUrl(Uri.parse(shareUrl), mode: LaunchMode.externalApplication),
                    icon: const Icon(Icons.open_in_new),
                    label: const Text('Verify page'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
