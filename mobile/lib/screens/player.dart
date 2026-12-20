import 'dart:async';

import 'package:flutter/material.dart';
import 'package:youtube_player_iframe/youtube_player_iframe.dart';

import '../api.dart';
import '../widgets.dart';

/// Plays one lesson video and pauses at each question's time, as the web player does.
/// A question you jump past by seeking is not forced on you; it is listed as skipped so you can answer it later.
class PlayerScreen extends StatefulWidget {
  const PlayerScreen({super.key, required this.video});
  final Map<String, dynamic> video;

  @override
  State<PlayerScreen> createState() => _PlayerScreenState();
}

class _PlayerScreenState extends State<PlayerScreen> {
  late final YoutubePlayerController _yt;
  late final List<Map<String, dynamic>> _questions;
  Timer? _tick;
  double _last = 0;
  bool _asking = false;
  final Set<String> _skipped = {};

  /// A jump forward bigger than this between two ticks is a seek, not normal playback.
  static const _seekGap = 6.0;

  @override
  void initState() {
    super.initState();
    _questions = (widget.video['questions'] as List).cast<Map<String, dynamic>>().toList()
      ..sort((a, b) => (a['atSeconds'] as num).compareTo(b['atSeconds'] as num));
    _yt = YoutubePlayerController.fromVideoId(
      videoId: '${widget.video['videoId']}',
      autoPlay: true,
      params: const YoutubePlayerParams(showFullscreenButton: true, strictRelatedVideos: true),
    );
    if (_questions.isNotEmpty) _tick = Timer.periodic(const Duration(milliseconds: 500), (_) => _check());
  }

  @override
  void dispose() {
    _tick?.cancel();
    _yt.close();
    super.dispose();
  }

  Iterable<Map<String, dynamic>> get _open => _questions.where((q) => q['answered'] == null);

  Future<void> _check() async {
    if (_asking) return;
    final double now;
    try {
      now = await _yt.currentTime;
    } catch (_) {
      return;
    }
    final prev = _last;
    _last = now;
    if (now <= prev) return; // paused, or seeking backwards
    final passed = _open.where((q) => (q['atSeconds'] as num) > prev && (q['atSeconds'] as num) <= now).toList();
    if (passed.isEmpty) return;
    if (now - prev > _seekGap) {
      setState(() => _skipped.addAll(passed.map((q) => '${q['id']}')));
      return;
    }
    await _ask(passed.first);
  }

  Future<void> _ask(Map<String, dynamic> q) async {
    _asking = true;
    await _yt.pauseVideo();
    if (!mounted) return;
    final result = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      builder: (_) => _QuestionSheet(question: q),
    );
    if (result != null) {
      setState(() {
        q['answered'] = result;
        _skipped.remove('${q['id']}');
      });
    } else {
      setState(() => _skipped.add('${q['id']}'));
    }
    _asking = false;
    await _yt.playVideo();
  }

  String _clock(num s) => '${s ~/ 60}:${(s % 60).toInt().toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final answered = _questions.where((q) => q['answered'] != null).toList();
    final right = answered.where((q) => (q['answered'] as Map)['correct'] == true).length;
    final skipped = _questions.where((q) => _skipped.contains('${q['id']}') && q['answered'] == null).toList();

    final player = YoutubePlayer(controller: _yt, aspectRatio: 16 / 9);
    return Scaffold(
      appBar: AppBar(title: Text('${widget.video['title']}', maxLines: 1, overflow: TextOverflow.ellipsis)),
      body: ListView(
        children: [
          player,
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${widget.video['title']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                const SizedBox(height: 4),
                Text('${widget.video['channel']} · ${widget.video['duration']}', style: const TextStyle(color: Colors.black54)),
                const SizedBox(height: 16),
                if (_questions.isEmpty)
                  const Text('No questions for this video yet.', style: TextStyle(color: Colors.black54))
                else ...[
                  Text('The video pauses ${_questions.length} times to ask a question.', style: const TextStyle(color: Colors.black87)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [Pill('${answered.length} of ${_questions.length} answered'), if (answered.isNotEmpty) Pill('$right right', filled: true)],
                  ),
                  const Section('Questions'),
                  for (final q in _questions)
                    Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: ListTile(
                        leading: Text(_clock(q['atSeconds'] as num), style: const TextStyle(fontFeatures: [FontFeature.tabularFigures()])),
                        title: Text(
                          q['answered'] == null ? 'Question at ${_clock(q['atSeconds'] as num)}' : '${q['text']}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        trailing: q['answered'] != null
                            ? Icon(
                                (q['answered'] as Map)['correct'] == true ? Icons.check_circle : Icons.cancel,
                                color: (q['answered'] as Map)['correct'] == true ? Colors.green : Colors.redAccent,
                              )
                            : skipped.contains(q)
                            ? TextButton(onPressed: () => _ask(q), child: const Text('Answer'))
                            : const Icon(Icons.lock_clock, color: Colors.black26),
                      ),
                    ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The question, four options, and after answering the right one with the explanation. The first answer counts.
class _QuestionSheet extends StatefulWidget {
  const _QuestionSheet({required this.question});
  final Map<String, dynamic> question;

  @override
  State<_QuestionSheet> createState() => _QuestionSheetState();
}

class _QuestionSheetState extends State<_QuestionSheet> {
  Map<String, dynamic>? _result;
  int? _picked;
  bool _busy = false;
  String? _error;

  Future<void> _answer(int i) async {
    setState(() {
      _picked = i;
      _busy = true;
      _error = null;
    });
    try {
      final r = await Api.instance.post('/learning/video-questions/${widget.question['id']}/answer', {'chosenIndex': i});
      setState(() => _result = r as Map<String, dynamic>);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final options = (widget.question['options'] as List).cast<String>();
    final r = _result;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'QUICK CHECK',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Colors.black54),
            ),
            const SizedBox(height: 8),
            Text('${widget.question['text']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            const SizedBox(height: 16),
            for (var i = 0; i < options.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    alignment: Alignment.centerLeft,
                    padding: const EdgeInsets.all(14),
                    backgroundColor: r == null
                        ? (i == _picked ? brandSoft : null)
                        : i == r['correctIndex']
                        ? Colors.green.withValues(alpha: 0.12)
                        : i == r['chosenIndex']
                        ? Colors.red.withValues(alpha: 0.10)
                        : null,
                  ),
                  onPressed: r != null || _busy ? null : () => _answer(i),
                  child: Text('${String.fromCharCode(65 + i)}.  ${options[i]}', style: const TextStyle(color: Colors.black87)),
                ),
              ),
            if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            if (r != null) ...[
              const SizedBox(height: 4),
              Text(
                r['correct'] == true ? 'Right.' : 'Not quite. The answer is ${String.fromCharCode(65 + (r['correctIndex'] as int))}.',
                style: TextStyle(fontWeight: FontWeight.w700, color: r['correct'] == true ? Colors.green[800] : Colors.red[800]),
              ),
              if ('${r['explanation']}'.isNotEmpty) ...[const SizedBox(height: 4), Text('${r['explanation']}')],
              const SizedBox(height: 12),
              FilledButton(onPressed: () => Navigator.of(context).pop(r), child: const Text('Continue the video')),
            ] else
              TextButton(onPressed: _busy ? null : () => Navigator.of(context).pop(), child: const Text('Skip for now')),
          ],
        ),
      ),
    );
  }
}
