import 'package:flutter/material.dart';

import 'api.dart';

import 'package:google_fonts/google_fonts.dart';

// Same palette as the website: white canvas, soft grey cards, black actions, orange highlights.
// The names are kept from the earlier blue theme so the screens did not need to change.
const brandBlue = Color(0xFF111111); // ink: primary actions, rail, filled badges
const brandSoft = Color(0xFFEFEFEF);
const brandAmber = Color(0xFFFF9A1F); // orange highlight
const paper = Color(0xFFFFFFFF);
const cardGrey = Color(0xFFF6F6F6);
const lineColor = Color(0xFFEBEBEB);

ThemeData appTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: brandBlue, brightness: Brightness.light).copyWith(
    primary: brandBlue,
    onPrimary: Colors.white,
    secondary: brandAmber,
    onSecondary: brandBlue,
    surface: paper,
    primaryContainer: brandSoft,
    onPrimaryContainer: brandBlue,
  );
  final base = ThemeData(colorScheme: scheme, useMaterial3: true, brightness: Brightness.light);
  const radius = 14.0;
  return base.copyWith(
    scaffoldBackgroundColor: paper,
    textTheme: GoogleFonts.poppinsTextTheme(base.textTheme).apply(bodyColor: brandBlue, displayColor: brandBlue),
    appBarTheme: AppBarTheme(
      backgroundColor: paper,
      foregroundColor: brandBlue,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: GoogleFonts.poppins(fontSize: 20, fontWeight: FontWeight.w700, color: brandBlue),
    ),
    cardTheme: CardThemeData(
      color: cardGrey,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: Color(0xFFD4D4D4))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: Color(0xFFD4D4D4))),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: brandBlue, width: 1.5)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 48),
        backgroundColor: brandBlue,
        foregroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
        textStyle: GoogleFonts.poppins(fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 48),
        foregroundColor: brandBlue,
        backgroundColor: Colors.white,
        side: const BorderSide(color: Color(0xFFD4D4D4)),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
        textStyle: GoogleFonts.poppins(fontWeight: FontWeight.w600),
      ),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: brandBlue)),
    chipTheme: base.chipTheme.copyWith(backgroundColor: Colors.white, side: const BorderSide(color: lineColor), shape: const StadiumBorder()),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: brandAmber, circularTrackColor: Colors.white),
    dividerTheme: const DividerThemeData(color: lineColor),
    snackBarTheme: SnackBarThemeData(backgroundColor: brandBlue, contentTextStyle: GoogleFonts.poppins(color: Colors.white), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius))),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.transparent,
      indicatorColor: Colors.white,
      indicatorShape: const CircleBorder(),
      height: 68,
      labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
      iconTheme: WidgetStateProperty.resolveWith((states) => IconThemeData(color: states.contains(WidgetState.selected) ? brandBlue : Colors.white)),
      labelTextStyle: WidgetStateProperty.resolveWith((states) => GoogleFonts.poppins(fontSize: 11, fontWeight: FontWeight.w600, color: states.contains(WidgetState.selected) ? Colors.white : Colors.white70)),
    ),
  );
}

/// Loads with [load], shows a spinner, an error with retry, or [builder]. Pull down to reload.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  late Future<T> _future = widget.load();

  Future<void> _reload() async {
    final next = widget.load();
    // A block body: an arrow `() => _future = next` would return the Future, and setState rejects that.
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<T>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
        if (snap.hasError) {
          return ErrorView(message: snap.error is ApiException ? '${snap.error}' : 'Something went wrong', onRetry: _reload);
        }
        return RefreshIndicator(onRefresh: _reload, child: widget.builder(context, snap.data as T, _reload));
      },
    );
  }
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off, size: 40, color: Colors.black45),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: const Text('Try again')),
        ],
      ),
    ),
  );
}

class Section extends StatelessWidget {
  const Section(this.title, {super.key, this.trailing});
  final String title;
  final String? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(4, 20, 4, 8),
    child: Row(
      children: [
        Expanded(
          child: Text(
            title.toUpperCase(),
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.8, color: Colors.black54),
          ),
        ),
        if (trailing != null) Text(trailing!, style: const TextStyle(fontSize: 12, color: Colors.black54)),
      ],
    ),
  );
}

class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.filled = false, this.color});
  final String text;
  final bool filled;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? brandBlue;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: filled ? c : c.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(20)),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: filled ? Colors.white : c),
      ),
    );
  }
}

/// A skill level 0..3 as four small bars, with the required level marked.
class LevelBars extends StatelessWidget {
  const LevelBars({super.key, required this.level, this.required});
  final int level;
  final int? required;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (var i = 1; i <= 3; i++)
        Container(
          width: 18,
          height: 8,
          margin: const EdgeInsets.only(right: 3),
          decoration: BoxDecoration(
            color: i <= level ? brandBlue : Colors.transparent,
            border: Border.all(color: required != null && i <= required! ? brandBlue : lineColor),
            borderRadius: BorderRadius.circular(2),
          ),
        ),
    ],
  );
}

void toast(BuildContext context, String message) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message), behavior: SnackBarBehavior.floating));
