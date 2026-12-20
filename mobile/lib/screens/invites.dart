import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';

/// Invites from verified employers. Accepting shares the listed details with that employer only.
class InvitesScreen extends StatelessWidget {
  const InvitesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Invites', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: Loader<Map<String, dynamic>>(
        load: () async => (await Api.instance.get('/invites/me')) as Map<String, dynamic>,
        builder: (context, d, reload) {
          final items = (d['items'] as List).cast<Map<String, dynamic>>();
          if (items.isEmpty) {
            return ListView(
              children: const [
                Padding(
                  padding: EdgeInsets.all(32),
                  child: Text('No invites yet. Employers find you by your proven skills, never by name, college or gender.', textAlign: TextAlign.center),
                ),
              ],
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (_, _) => const SizedBox(height: 10),
            itemBuilder: (context, i) => _InviteCard(invite: items[i], onChanged: reload),
          );
        },
      ),
    );
  }
}

class _InviteCard extends StatefulWidget {
  const _InviteCard({required this.invite, required this.onChanged});
  final Map<String, dynamic> invite;
  final Future<void> Function() onChanged;

  @override
  State<_InviteCard> createState() => _InviteCardState();
}

class _InviteCardState extends State<_InviteCard> {
  bool _busy = false;

  Future<void> _respond(bool accept) async {
    final share = (widget.invite['willShare'] as List).join(' and ');
    if (accept) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Accept this invite?'),
          content: Text('${widget.invite['from']} will see your $share for this job.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Not yet')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Accept')),
          ],
        ),
      );
      if (ok != true) return;
    }
    setState(() => _busy = true);
    try {
      await Api.instance.post('/invites/${widget.invite['id']}/respond', {'accept': accept});
      await widget.onChanged();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.invite;
    final status = '${v['status']}';
    final skills = (v['skills'] as List).cast<Map<String, dynamic>>();
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text('${v['jobTitle']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                ),
                Pill(
                  status == 'pending'
                      ? 'New'
                      : status == 'accepted'
                      ? 'Accepted'
                      : 'Declined',
                  filled: status == 'accepted',
                ),
              ],
            ),
            Text('${v['from']} · ${shortDate(v['sentAt'] as String?)}', style: const TextStyle(color: Colors.black54)),
            if ('${v['message']}'.isNotEmpty) ...[const SizedBox(height: 10), Text('${v['message']}')],
            const SizedBox(height: 10),
            Wrap(spacing: 6, runSpacing: 6, children: [for (final s in skills) Pill(loc(s['name']))]),
            if (status == 'pending') ...[
              const SizedBox(height: 10),
              Text('If you accept, they will see your ${(v['willShare'] as List).join(' and ')}.', style: const TextStyle(fontSize: 13, color: Colors.black54)),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(onPressed: _busy ? null : () => _respond(false), child: const Text('Decline')),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(onPressed: _busy ? null : () => _respond(true), child: const Text('Accept')),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
