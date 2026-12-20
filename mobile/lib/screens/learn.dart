import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';
import 'player.dart';

/// The library: learning areas, then topics, then a topic's videos. Search works across all topics.
class LearnScreen extends StatefulWidget {
  const LearnScreen({super.key});

  @override
  State<LearnScreen> createState() => _LearnScreenState();
}

class _LearnScreenState extends State<LearnScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _q = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () => setState(() => _q = v.trim()));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Learn', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: TextField(
              controller: _search,
              onChanged: _onSearch,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Search topics',
                prefixIcon: const Icon(Icons.search),
                isDense: true,
                suffixIcon: _q.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(Icons.close),
                        onPressed: () {
                          _search.clear();
                          setState(() => _q = '');
                        },
                      ),
              ),
            ),
          ),
          Expanded(
            child: _q.isEmpty ? const _Areas() : _TopicList(key: ValueKey('q:$_q'), query: 'q=${Uri.encodeQueryComponent(_q)}'),
          ),
        ],
      ),
    );
  }
}

class _Areas extends StatelessWidget {
  const _Areas();

  @override
  Widget build(BuildContext context) {
    return Loader<Map<String, dynamic>>(
      load: () async => (await Api.instance.get('/learning/categories')) as Map<String, dynamic>,
      builder: (context, d, _) {
        final cats = (d['categories'] as List).cast<Map<String, dynamic>>();
        final totals = d['totals'] as Map<String, dynamic>;
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            const RecommendedVideos(),
            Section('Areas', trailing: '${totals['completed']} of ${totals['topics']} topics done'),
            for (final c in cats)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    title: Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: LinearProgressIndicator(
                      value: (c['topics'] as num) == 0 ? 0 : (c['completed'] as num) / (c['topics'] as num),
                      backgroundColor: brandSoft,
                      minHeight: 4,
                    ),
                    trailing: Text('${c['completed']}/${c['topics']}', style: const TextStyle(color: Colors.black54)),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => Scaffold(
                          appBar: AppBar(title: Text('${c['name']}')),
                          body: _TopicList(query: 'category=${Uri.encodeQueryComponent('${c['slug']}')}'),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

String _statusLabel(String s) => switch (s) {
  'completed' => 'Done',
  'studying' => 'Studying',
  'ready' => 'Check ready',
  _ => 'New',
};

class _TopicList extends StatelessWidget {
  const _TopicList({super.key, required this.query});
  final String query;

  @override
  Widget build(BuildContext context) {
    return Loader<List<Map<String, dynamic>>>(
      load: () async =>
          ((await Api.instance.get('/learning/topics?$query')) as Map<String, dynamic>)['items'].cast<Map<String, dynamic>>() as List<Map<String, dynamic>>,
      builder: (context, items, reload) {
        if (items.isEmpty) {
          return ListView(
            children: const [
              Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: Text('No topics found')),
              ),
            ],
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final t = items[i];
            final status = '${t['status']}';
            return Card(
              child: ListTile(
                title: Text('${t['title']}'),
                subtitle: Text('${t['category']} · ${t['videoCount']} video${t['videoCount'] == 1 ? '' : 's'}'),
                trailing: Pill(_statusLabel(status), filled: status == 'completed'),
                onTap: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => TopicScreen(slug: '${t['slug']}', title: '${t['title']}'),
                    ),
                  );
                  await reload();
                },
              ),
            );
          },
        );
      },
    );
  }
}

/// A topic's lesson videos. Opening the first video marks the topic as being studied.
class TopicScreen extends StatelessWidget {
  const TopicScreen({super.key, required this.slug, required this.title});
  final String slug;
  final String title;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title, maxLines: 2)),
      body: Loader<Map<String, dynamic>>(
        load: () async => (await Api.instance.get('/learning/topics/$slug/videos')) as Map<String, dynamic>,
        builder: (context, d, reload) {
          final videos = (d['videos'] as List).cast<Map<String, dynamic>>();
          if (videos.isEmpty) {
            return ListView(
              children: const [
                Padding(
                  padding: EdgeInsets.all(32),
                  child: Center(child: Text('No videos for this topic yet')),
                ),
              ],
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: videos.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (context, i) {
              final v = videos[i];
              final qs = (v['questions'] as List).cast<Map<String, dynamic>>();
              final answered = qs.where((q) => q['answered'] != null).length;
              return Card(
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () async {
                    unawaited(Api.instance.post('/learning/topics/$slug/open').catchError((_) => null));
                    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => PlayerScreen(video: v)));
                    await reload();
                  },
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      AspectRatio(
                        aspectRatio: 16 / 9,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.network(
                              '${v['thumbnail']}',
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => Container(color: brandSoft),
                            ),
                            const Center(
                              child: CircleAvatar(
                                radius: 26,
                                backgroundColor: Colors.black54,
                                child: Icon(Icons.play_arrow, color: Colors.white, size: 32),
                              ),
                            ),
                            Positioned(
                              right: 8,
                              bottom: 8,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                color: Colors.black87,
                                child: Text('${v['duration']}', style: const TextStyle(color: Colors.white, fontSize: 12)),
                              ),
                            ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${v['title']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                            const SizedBox(height: 4),
                            Text('${v['channel']}', style: const TextStyle(color: Colors.black54, fontSize: 13)),
                            if (qs.isNotEmpty) ...[const SizedBox(height: 8), Pill('$answered of ${qs.length} questions answered')],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

const _levels = ['None', 'Beginner', 'Working', 'Strong'];

/// Videos ranked by the skills the learner's target role needs and they have not proven yet.
/// Shown first on the Learn tab; a failure here never hides the library below it.
class RecommendedVideos extends StatefulWidget {
  const RecommendedVideos({super.key});

  @override
  State<RecommendedVideos> createState() => _RecommendedVideosState();
}

class _RecommendedVideosState extends State<RecommendedVideos> {
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async => (await Api.instance.get('/learning/recommended?limit=12')) as Map<String, dynamic>;

  /// The ranked list carries no questions, so the topic's videos are fetched to play this one with its questions.
  Future<void> _open(Map<String, dynamic> v) async {
    try {
      unawaited(Api.instance.post('/learning/topics/${v['topicSlug']}/open').catchError((_) => null));
      final topic = (await Api.instance.get('/learning/topics/${v['topicSlug']}/videos')) as Map<String, dynamic>;
      final video = (topic['videos'] as List).cast<Map<String, dynamic>>().firstWhere((x) => x['videoId'] == v['videoId']);
      if (!mounted) return;
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => PlayerScreen(video: video)));
      setState(() {
        _future = _load();
      });
    } on ApiException catch (e) {
      if (mounted) toast(context, e.message);
    } on StateError {
      if (mounted) toast(context, 'That video is no longer in the library');
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        final d = snap.data;
        if (d == null) return const SizedBox.shrink();
        final gaps = (d['gaps'] as List).cast<Map<String, dynamic>>();
        final items = (d['items'] as List).cast<Map<String, dynamic>>();
        if (gaps.isEmpty) {
          return const Padding(
            padding: EdgeInsets.only(top: 12),
            child: Text('You have proven every skill your target role needs.', style: TextStyle(color: Colors.black54)),
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Section('Watch next for your role', trailing: '${gaps.length} skills to build'),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [for (final g in gaps) Pill('${loc(g['name'])}: ${_levels[g['level'] as int]} → ${_levels[g['requiredLevel'] as int]}')],
            ),
            const SizedBox(height: 10),
            SizedBox(
              height: 238,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: items.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (context, i) {
                  final v = items[i];
                  final skills = (v['forSkills'] as List).map((s) => loc((s as Map)['name'])).join(', ');
                  return SizedBox(
                    width: 240,
                    child: Card(
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => _open(v),
                        child: Opacity(
                          opacity: v['watched'] == true ? 0.6 : 1,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              AspectRatio(
                                aspectRatio: 16 / 9,
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    Image.network(
                                      '${v['thumbnail']}',
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, _, _) => Container(color: brandSoft),
                                    ),
                                    Positioned(
                                      left: 6,
                                      top: 6,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                        color: brandBlue,
                                        child: Text(
                                          '#${i + 1}',
                                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
                                        ),
                                      ),
                                    ),
                                    Positioned(
                                      right: 6,
                                      bottom: 6,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                        color: Colors.black87,
                                        child: Text('${v['duration']}', style: const TextStyle(color: Colors.white, fontSize: 11)),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Padding(
                                padding: const EdgeInsets.all(8),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${v['title']}',
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      'Helps with $skills',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12, color: Colors.black54),
                                    ),
                                    if (v['watched'] == true) const Text('Watched', style: TextStyle(fontSize: 12, color: Colors.black54)),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }
}
