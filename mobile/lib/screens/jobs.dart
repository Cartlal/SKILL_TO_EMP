import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';
import 'notifications.dart';

/// Open jobs from verified employers, ranked by fit from proven skills, and the learner's applications.
class JobsScreen extends StatelessWidget {
  const JobsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Jobs', style: TextStyle(fontWeight: FontWeight.w800)),
          actions: const [BellButton()],
          bottom: const TabBar(
            tabs: [
              Tab(text: 'For you'),
              Tab(text: 'Applications'),
              Tab(text: 'Interviews'),
            ],
          ),
        ),
        body: const TabBarView(children: [_Board(), _Applications(), _InterviewsAndOffers()]),
      ),
    );
  }
}

Color _stateColor(String s) => s == 'gap' ? Colors.deepOrange : brandBlue;

class _Board extends StatelessWidget {
  const _Board();

  @override
  Widget build(BuildContext context) {
    return Loader<Map<String, dynamic>>(
      load: () async => (await Api.instance.get('/jobs')) as Map<String, dynamic>,
      builder: (context, d, reload) {
        final items = (d['items'] as List).cast<Map<String, dynamic>>();
        if (items.isEmpty) {
          return ListView(
            children: const [
              Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: Text('No open jobs right now')),
              ),
            ],
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(height: 10),
          itemBuilder: (context, i) {
            final j = items[i];
            final skills = (j['skills'] as List).cast<Map<String, dynamic>>();
            final gaps = skills.where((s) => s['state'] == 'gap').length;
            return Card(
              child: InkWell(
                borderRadius: BorderRadius.circular(10),
                onTap: () async {
                  final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => JobScreen(job: j)));
                  if (changed == true) await reload();
                },
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${j['title']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                            const SizedBox(height: 2),
                            Text('${j['company']}', style: const TextStyle(color: Colors.black54)),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                Pill('${j['meetsMust']}/${j['mustTotal']} must-haves'),
                                if (gaps > 0) Pill('$gaps to learn', color: Colors.deepOrange),
                                if (j['applied'] != null) const Pill('Applied', filled: true),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Column(
                        children: [
                          Text(
                            '${j['fit']}%',
                            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: brandBlue),
                          ),
                          const Text('fit', style: TextStyle(fontSize: 12, color: Colors.black54)),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }
}

class JobScreen extends StatefulWidget {
  const JobScreen({super.key, required this.job});
  final Map<String, dynamic> job;

  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> {
  final _note = TextEditingController();
  bool _share = false;
  bool _busy = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _apply() async {
    setState(() => _busy = true);
    try {
      await Api.instance.post('/jobs/${widget.job['id']}/apply', {'note': _note.text.trim(), 'shareContact': true});
      if (!mounted) return;
      toast(context, 'Applied. You can follow it under My applications.');
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final j = widget.job;
    final skills = (j['skills'] as List).cast<Map<String, dynamic>>();
    final applied = j['applied'] != null;
    return Scaffold(
      appBar: AppBar(title: Text('${j['title']}')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${j['company']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
          Text('${j['roleTitle']} · ${j['openings']} opening${j['openings'] == 1 ? '' : 's'}', style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 12),
          Text('${j['description']}'),
          Section('Skills', trailing: 'you / needed'),
          Card(
            child: Column(
              children: [
                for (final s in skills)
                  ListTile(
                    dense: true,
                    title: Text(loc(s['name'])),
                    subtitle: Text('${s['must'] == true ? 'Must have' : 'Nice to have'} · needs ${levelLabels[(s['minLevel'] as num).toInt()]}'),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        LevelBars(level: (s['yourLevel'] as num).toInt(), required: (s['minLevel'] as num).toInt()),
                        const SizedBox(width: 8),
                        Pill(s['state'] == 'gap' ? 'Gap' : 'Met', color: _stateColor('${s['state']}')),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const Section('Apply'),
          if (applied)
            const Text('You have applied to this job.')
          else ...[
            TextField(
              controller: _note,
              maxLines: 3,
              maxLength: 600,
              decoration: const InputDecoration(labelText: 'A short note (optional)'),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _share,
              onChanged: (v) => setState(() => _share = v ?? false),
              title: const Text('Share my name and email with this employer, for this job only'),
              subtitle: const Text('Until you apply or accept an invite, employers only see your pseudonym and proven skills.'),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: _share && !_busy ? _apply : null, child: Text(_busy ? 'Sending…' : 'Apply')),
          ],
        ],
      ),
    );
  }
}

String _stageLabel(String s) => switch (s) {
  'applied' => 'Applied',
  'review' => 'Under review',
  'shortlisted' => 'Shortlisted',
  'invited' => 'Invited',
  'interviewing' => 'Interview scheduled',
  'interview_done' => 'Interview completed',
  'selected' => 'Selected',
  'offered' => 'Offer sent',
  'hired' => 'Hired',
  'rejected' => 'Not selected',
  'withdrawn' => 'Withdrawn',
  _ => s,
};

class _Applications extends StatelessWidget {
  const _Applications();

  @override
  Widget build(BuildContext context) {
    return Loader<List<Map<String, dynamic>>>(
      load: () async =>
          ((await Api.instance.get('/applications/me')) as Map<String, dynamic>)['items'].cast<Map<String, dynamic>>() as List<Map<String, dynamic>>,
      builder: (context, items, reload) {
        if (items.isEmpty) {
          return ListView(
            children: const [
              Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: Text('You have not applied to any job yet')),
              ),
            ],
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final a = items[i];
            final stage = '${a['stage']}';
            final canWithdraw = !['hired', 'rejected', 'withdrawn'].contains(stage);
            return Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text('${a['jobTitle']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                        ),
                        Pill(_stageLabel(stage), filled: stage == 'hired' || stage == 'offered'),
                      ],
                    ),
                    Text(
                      '${a['company']} · ${a['source'] == 'recruiter' ? 'invited' : 'applied'} ${shortDate(a['appliedAt'] as String?)}',
                      style: const TextStyle(color: Colors.black54),
                    ),
                    if ('${a['reason']}'.isNotEmpty) ...[const SizedBox(height: 6), Text('Reason: ${a['reason']}')],
                    if (canWithdraw)
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          onPressed: () async {
                            final ok = await showDialog<bool>(
                              context: context,
                              builder: (c) => AlertDialog(
                                title: const Text('Withdraw this application?'),
                                content: const Text('The employer will see that you withdrew.'),
                                actions: [
                                  TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep it')),
                                  FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Withdraw')),
                                ],
                              ),
                            );
                            if (ok != true) return;
                            try {
                              await Api.instance.post('/applications/${a['id']}/withdraw');
                              await reload();
                            } on ApiException catch (e) {
                              if (context.mounted) toast(context, e.message);
                            }
                          },
                          child: const Text('Withdraw'),
                        ),
                      ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}


String _when(String? iso) {
  if (iso == null) return '';
  final d = DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  String two(int n) => n.toString().padLeft(2, '0');
  return '${d.year}-${two(d.month)}-${two(d.day)} ${two(d.hour)}:${two(d.minute)}';
}

/// The learner's scheduled interviews and the offers waiting for an answer.
class _InterviewsAndOffers extends StatelessWidget {
  const _InterviewsAndOffers();

  Future<void> _answer(BuildContext context, Map<String, dynamic> o, bool accept, Future<void> Function() reload) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(accept ? 'Accept this offer?' : 'Decline this offer?'),
        content: Text(accept ? 'You will be marked as hired for ${o['jobTitle']}.' : 'This ends your application for ${o['jobTitle']}.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(accept ? 'Accept' : 'Decline')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await Api.instance.post('/offers/${o['id']}/respond', {'accept': accept});
      await reload();
    } on ApiException catch (e) {
      if (context.mounted) toast(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Loader<Map<String, List<Map<String, dynamic>>>>(
      load: () async {
        final iv = (await Api.instance.get('/interviews/me')) as Map<String, dynamic>;
        final of = (await Api.instance.get('/offers/me')) as Map<String, dynamic>;
        return {'interviews': (iv['items'] as List).cast<Map<String, dynamic>>(), 'offers': (of['items'] as List).cast<Map<String, dynamic>>()};
      },
      builder: (context, d, reload) {
        final interviews = d['interviews']!;
        final offers = d['offers']!;
        if (interviews.isEmpty && offers.isEmpty) {
          return ListView(children: const [Padding(padding: EdgeInsets.all(32), child: Center(child: Text('No interviews or offers yet')))]);
        }
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (offers.isNotEmpty) const Section('Offers'),
              for (final o in offers)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(children: [
                          Expanded(child: Text('${o['designation']}', style: const TextStyle(fontWeight: FontWeight.w700))),
                          Pill('${o['status']}', filled: o['status'] == 'sent'),
                        ]),
                        Text('${o['jobTitle']} · ${o['company']}', style: const TextStyle(color: Colors.black54)),
                        const SizedBox(height: 6),
                        Text('${o['currency']} ${o['salary']} per ${o['period']} · joining ${shortDate(o['joiningDate'] as String?)}'),
                        if (o['validUntil'] != null) Text('Answer by ${shortDate(o['validUntil'] as String?)}'),
                        if ('${o['conditions']}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${o['conditions']}')),
                        if (o['status'] == 'sent')
                          Align(
                            alignment: Alignment.centerRight,
                            child: Wrap(spacing: 8, children: [
                              TextButton(onPressed: () => _answer(context, o, false, reload), child: const Text('Decline')),
                              FilledButton(onPressed: () => _answer(context, o, true, reload), child: const Text('Accept')),
                            ]),
                          ),
                      ],
                    ),
                  ),
                ),
              if (interviews.isNotEmpty) const Section('Interviews'),
              for (final i in interviews)
                Card(
                  child: ListTile(
                    title: Text('${i['jobTitle']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text([
                      _when(i['scheduledAt'] as String?),
                      '${i['durationMin']} min · ${i['mode']}${'${i['location']}'.isNotEmpty ? ' · ${i['location']}' : ''}',
                      if ('${i['instructions']}'.isNotEmpty) '${i['instructions']}',
                    ].join('\n')),
                    isThreeLine: true,
                    trailing: Pill('${i['status']}', filled: i['status'] == 'scheduled'),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}
