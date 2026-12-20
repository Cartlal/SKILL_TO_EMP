import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';
import 'notifications.dart';

/// Readiness for the target role, proven skills against what the role needs, and the next step.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.onOpenTab});
  final void Function(int tab) onOpenTab;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Home', style: TextStyle(fontWeight: FontWeight.w800)),
        actions: const [BellButton()],
      ),
      body: Loader<Map<String, dynamic>>(
        load: () async => (await Api.instance.get('/learners/me/dashboard')) as Map<String, dynamic>,
        builder: (context, d, _) {
          final learner = d['learner'] as Map<String, dynamic>;
          final readiness = d['readiness'] as Map<String, dynamic>;
          final verified = d['verified'] as Map<String, dynamic>;
          final next = d['nextMilestone'] as Map<String, dynamic>?;
          final cred = d['activeCredential'] as Map<String, dynamic>?;
          final practice = (d['practice'] as Map<String, dynamic>?) ?? const {'answered': 0, 'correct': 0, 'today': 0};
          final skills = (d['skills'] as List).cast<Map<String, dynamic>>();
          final lang = '${learner['lang'] ?? 'en'}';
          final percent = (readiness['percent'] as num).round();

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            children: [
              Text('Hello, ${learner['displayName']}', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
              const SizedBox(height: 2),
              Text('${learner['pseudonym']} · ${(learner['role'] as Map)['title']}', style: const TextStyle(color: Colors.black54)),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 84,
                        height: 84,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            CircularProgressIndicator(value: percent / 100, strokeWidth: 8, backgroundColor: brandSoft),
                            Center(
                              child: Text('$percent%', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('Job ready', style: TextStyle(fontWeight: FontWeight.w700)),
                            const SizedBox(height: 4),
                            Text(
                              '${readiness['provenCount']} of ${readiness['requiredCount']} required skills proven',
                              style: const TextStyle(color: Colors.black54),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [Pill('${verified['challenge']} from challenges'), Pill('${verified['project']} from projects')],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const Section('Practice'),
              Row(
                children: [
                  for (final t in [('Answered', '${practice['answered']}'), ('Correct', '${practice['correct']}'), ('Today', '${practice['today']}')])
                    Expanded(
                      child: Card(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          child: Column(
                            children: [
                              Text(
                                t.$2,
                                style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: brandBlue),
                              ),
                              Text(t.$1, style: const TextStyle(fontSize: 12, color: Colors.black54)),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const Padding(
                padding: EdgeInsets.fromLTRB(4, 6, 4, 0),
                child: Text(
                  'Practice counts every graded answer. Skills below are proven by the checks.',
                  style: TextStyle(fontSize: 12, color: Colors.black45),
                ),
              ),
              if (next != null) ...[
                const Section('Next step'),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.flag_outlined, color: brandBlue),
                    title: Text('${next['title']}'),
                    subtitle: Text('Week ${next['week']} · about ${next['minutes']} min'),
                    trailing: Pill(next['state'] == 'ready' ? 'Ready' : 'Locked', filled: next['state'] == 'ready'),
                    onTap: () => onOpenTab(1),
                  ),
                ),
              ],
              const Section('Credential'),
              Card(
                child: ListTile(
                  leading: Icon(cred == null ? Icons.lock_outline : Icons.verified, color: cred == null ? Colors.black38 : brandBlue),
                  title: Text(cred == null ? 'No credential yet' : 'Credential ${cred['id']}'),
                  subtitle: Text(
                    cred == null
                        ? 'Prove one skill at Working level to earn one.'
                        : '${cred['status'] == 'active' ? 'Active' : 'Revoked'} · issued ${shortDate(cred['issuedAt'] as String?)}',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => onOpenTab(4),
                ),
              ),
              Section('Skills', trailing: 'proven / needed'),
              Card(
                child: Column(
                  children: [
                    for (final s in skills)
                      ListTile(
                        dense: true,
                        title: Text(loc(s['name'], lang)),
                        subtitle: Text(s['source'] == null ? 'Not proven yet' : '${s['levelLabel']} · ${'${s['source']}'.replaceAll('-', ' ')}'),
                        trailing: LevelBars(level: (s['level'] as num).toInt(), required: (s['requiredLevel'] as num).toInt()),
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
