import 'package:flutter/material.dart';

import 'api.dart';
import 'screens/home.dart';
import 'screens/invites.dart';
import 'screens/jobs.dart';
import 'screens/learn.dart';
import 'screens/login.dart';
import 'screens/me.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final signedIn = await Api.instance.restore();
  runApp(UdyogSetuApp(signedIn: signedIn));
}

class UdyogSetuApp extends StatefulWidget {
  const UdyogSetuApp({super.key, required this.signedIn});
  final bool signedIn;

  @override
  State<UdyogSetuApp> createState() => _UdyogSetuAppState();
}

class _UdyogSetuAppState extends State<UdyogSetuApp> {
  late bool _signedIn = widget.signedIn;
  final _messenger = GlobalKey<ScaffoldMessengerState>();

  @override
  void initState() {
    super.initState();
    Api.instance.onSignedOut = () {
      if (!mounted || !_signedIn) return;
      setState(() => _signedIn = false);
      _messenger.currentState?.showSnackBar(const SnackBar(content: Text('Your session ended. Please sign in again.')));
    };
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Udyog Setu',
    debugShowCheckedModeBanner: false,
    theme: appTheme(),
    scaffoldMessengerKey: _messenger,
    home: _signedIn
        ? Shell(
            onSignOut: () async {
              await Api.instance.logout();
              if (mounted) setState(() => _signedIn = false);
            },
          )
        : LoginScreen(onSignedIn: () => setState(() => _signedIn = true)),
  );
}

/// The five tabs. Each keeps its own state while you switch between them.
class Shell extends StatefulWidget {
  const Shell({super.key, required this.onSignOut});
  final Future<void> Function() onSignOut;

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      HomeScreen(onOpenTab: (i) => setState(() => _tab = i)),
      const LearnScreen(),
      const JobsScreen(),
      const InvitesScreen(),
      MeScreen(onSignOut: widget.onSignOut),
    ];
    return Scaffold(
      body: IndexedStack(index: _tab, children: pages),
      extendBody: false,
      bottomNavigationBar: Padding(
        padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(28),
          child: ColoredBox(
            color: brandBlue,
            child: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.play_circle_outline), selectedIcon: Icon(Icons.play_circle), label: 'Learn'),
          NavigationDestination(icon: Icon(Icons.work_outline), selectedIcon: Icon(Icons.work), label: 'Jobs'),
          NavigationDestination(icon: Icon(Icons.mail_outline), selectedIcon: Icon(Icons.mail), label: 'Invites'),
          NavigationDestination(icon: Icon(Icons.verified_outlined), selectedIcon: Icon(Icons.verified), label: 'Me'),
        ],
            ),
          ),
        ),
      ),
    );
  }
}
