import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';

/// Notices from employers (stage changes, interviews, offers, messages) and reminders.
class NotificationsScreen extends StatelessWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications', style: TextStyle(fontWeight: FontWeight.w800))),
      body: Loader<Map<String, dynamic>>(
        load: () async => (await Api.instance.get('/notifications')) as Map<String, dynamic>,
        builder: (context, d, reload) {
          final items = (d['items'] as List).cast<Map<String, dynamic>>();
          final unread = (d['unread'] as num).toInt();
          if (items.isEmpty) {
            return ListView(children: const [Padding(padding: EdgeInsets.all(32), child: Center(child: Text('No notifications yet')))]);
          }
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (unread > 0)
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: () async {
                        try {
                          await Api.instance.post('/notifications/read', {'all': true});
                          await reload();
                        } on ApiException catch (e) {
                          if (context.mounted) toast(context, e.message);
                        }
                      },
                      child: Text('Mark all as read ($unread)'),
                    ),
                  ),
                for (final n in items)
                  Card(
                    child: ListTile(
                      title: Text('${n['title']}', style: TextStyle(fontWeight: n['read'] == true ? FontWeight.w500 : FontWeight.w800)),
                      subtitle: Text([if ('${n['body']}'.isNotEmpty) '${n['body']}', shortDate(n['at'] as String?)].join('\n')),
                      isThreeLine: '${n['body']}'.isNotEmpty,
                      trailing: n['read'] == true ? null : const Pill('New', filled: true),
                      onTap: () async {
                        if (n['read'] == true) return;
                        try {
                          await Api.instance.post('/notifications/read', {'ids': [n['id']]});
                          await reload();
                        } on ApiException catch (_) {}
                      },
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// The bell for an app bar; it shows the unread count and opens the list.
class BellButton extends StatefulWidget {
  const BellButton({super.key});

  @override
  State<BellButton> createState() => _BellButtonState();
}

class _BellButtonState extends State<BellButton> {
  int _unread = 0;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    try {
      final d = (await Api.instance.get('/notifications?unread=true')) as Map<String, dynamic>;
      if (mounted) setState(() => _unread = (d['unread'] as num).toInt());
    } on ApiException catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Notifications',
      icon: Badge(isLabelVisible: _unread > 0, label: Text('$_unread'), child: const Icon(Icons.notifications_outlined)),
      onPressed: () async {
        await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const NotificationsScreen()));
        await _refresh();
      },
    );
  }
}
