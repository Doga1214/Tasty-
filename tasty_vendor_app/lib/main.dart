import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

const String kApiBaseUrl = String.fromEnvironment(
  'TASTY_API_URL',
  defaultValue: 'https://tasty-app-987225304322.asia-southeast1.run.app',
);

const Color kPrimaryOrange = Color(0xFFFC8019);
const Color kOrangeDark = Color(0xFFE06B0D);
const Color kOrangeSoft = Color(0xFFFFF3E8);
const Color kOrangeBorder = Color(0xFFFFD6B5);
const Color kCanvas = Color(0xFFF8F9FB);
const Color kInk = Color(0xFF1C1C1C);
const Color kSlate = Color(0xFF282C3F);
const Color kMutedGrey = Color(0xFF686B78);
const Color kLightBorder = Color(0xFFEAECEF);
const Color kVegGreen = Color(0xFF1BA672);
const Color kVegSoft = Color(0xFFE8F7F1);
const Color kVegBorder = Color(0xFFB7E4D0);
const Color kNonVegRed = Color(0xFFE23744);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const TastyVendorApp());
}

class TastyVendorApp extends StatelessWidget {
  const TastyVendorApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Tasty Vendor',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: const ColorScheme.light(
          primary: kPrimaryOrange,
          onPrimary: Colors.white,
          secondary: kVegGreen,
          onSecondary: Colors.white,
          tertiary: kSlate,
          surface: Colors.white,
          onSurface: kInk,
        ),
        scaffoldBackgroundColor: kCanvas,
        navigationBarTheme: NavigationBarThemeData(
          backgroundColor: Colors.white,
          indicatorColor: kOrangeSoft,
          surfaceTintColor: Colors.transparent,
          height: 66,
          iconTheme: WidgetStateProperty.resolveWith((states) =>
              IconThemeData(color: states.contains(WidgetState.selected) ? kPrimaryOrange : kMutedGrey)),
          labelTextStyle: WidgetStateProperty.resolveWith((states) => TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: states.contains(WidgetState.selected) ? kPrimaryOrange : kMutedGrey,
              )),
        ),
      ),
      home: const VendorHomeShell(),
    );
  }
}

class VendorHomeShell extends StatefulWidget {
  const VendorHomeShell({super.key});

  @override
  State<VendorHomeShell> createState() => _VendorHomeShellState();
}

class _VendorHomeShellState extends State<VendorHomeShell> {
  int _tab = 0;
  bool _storeOpen = true;
  bool _loading = false;
  List<Map<String, dynamic>> _restaurants = const [];
  Map<String, dynamic> _config = const {};

  @override
  void initState() {
    super.initState();
    _loadPublicOverview();
  }

  Future<void> _loadPublicOverview() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        http.get(Uri.parse('$kApiBaseUrl/api/config')).timeout(const Duration(seconds: 10)),
        http.get(Uri.parse('$kApiBaseUrl/api/catalog/restaurants')).timeout(const Duration(seconds: 10)),
      ]);
      if (!mounted) return;
      if (results[0].statusCode == 200) {
        _config = jsonDecode(results[0].body) as Map<String, dynamic>;
      }
      if (results[1].statusCode == 200) {
        final d = jsonDecode(results[1].body) as Map<String, dynamic>;
        final list = (d['restaurants'] as List<dynamic>? ?? []);
        _restaurants = list.cast<Map<String, dynamic>>();
      }
    } catch (_) {
      // Offline preview state stays clean
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openUrl(String url) async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      _buildOrdersTab(),
      _buildMenuTab(),
      _buildPayoutsAndAdsTab(),
    ];
    return Scaffold(
      backgroundColor: kCanvas,
      appBar: AppBar(
        backgroundColor: kPrimaryOrange,
        foregroundColor: Colors.white,
        elevation: 0,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('TASTY VENDOR', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, letterSpacing: 0.6)),
            Text('0% Commission Kitchen Hub • Chakdaha', style: TextStyle(fontSize: 11, color: Color(0xFFFFEEDD))),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 6),
            child: Row(
              children: [
                Text(_storeOpen ? 'OPEN' : 'PAUSED', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white)),
                Switch(
                  value: _storeOpen,
                  onChanged: (v) => setState(() => _storeOpen = v),
                  activeThumbColor: Colors.white,
                  activeTrackColor: kVegGreen,
                  inactiveThumbColor: Colors.white,
                  inactiveTrackColor: Colors.black26,
                ),
              ],
            ),
          ),
        ],
      ),
      body: RefreshIndicator(color: kPrimaryOrange, onRefresh: _loadPublicOverview, child: pages[_tab]),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: kLightBorder, width: 1)),
          boxShadow: [BoxShadow(color: Color(0x10000000), blurRadius: 12, offset: Offset(0, -2))],
        ),
        child: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Orders'),
            NavigationDestination(icon: Icon(Icons.restaurant_menu_outlined), selectedIcon: Icon(Icons.restaurant_menu), label: 'Kitchens'),
            NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), selectedIcon: Icon(Icons.account_balance_wallet), label: 'Payouts'),
          ],
        ),
      ),
    );
  }

  Widget _buildOrdersTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _statusCard(
          title: _storeOpen ? 'Kitchen is Accepting Orders' : 'Kitchen is Paused',
          subtitle: _storeOpen
              ? 'Orders sync securely with Pickup OTP handoff. Sign in on the Partner Portal to manage live orders.'
              : 'Toggle OPEN above when ready to receive incoming Chakdaha orders.',
          color: _storeOpen ? kVegSoft : const Color(0xFFFEF2F2),
          border: _storeOpen ? kVegBorder : const Color(0xFFFECACA),
          titleColor: _storeOpen ? kVegGreen : kNonVegRed,
        ),
        const SizedBox(height: 16),
        if (_loading)
          const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator(color: kPrimaryOrange)))
        else ...[
          const Text('Partner Workflow', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kInk)),
          const SizedBox(height: 10),
          _stepTile('1. Accept Order', 'Review items & cooking notes, tap Accept with prep time.'),
          _stepTile('2. Prepare & Mark Ready', 'Food packed? Tap Ready to alert nearby Tasty Riders.'),
          _stepTile('3. Share Pickup OTP', 'Verify the 4-digit Pickup OTP with the rider before handoff.'),
          const SizedBox(height: 12),
          ElevatedButton.icon(
            onPressed: () => _openUrl(kApiBaseUrl),
            icon: const Icon(Icons.login),
            label: const Text('Open Partner Sign-In Portal', style: TextStyle(fontWeight: FontWeight.w800)),
            style: ElevatedButton.styleFrom(
              backgroundColor: kPrimaryOrange,
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildMenuTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Live Kitchens (${_restaurants.length})',
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kInk),
        ),
        const SizedBox(height: 10),
        if (_restaurants.isEmpty)
          _statusCard(
            title: 'No approved restaurants yet',
            subtitle: 'Add restaurants in the Tasty Admin Console to see them synced here.',
            color: Colors.white,
            border: kLightBorder,
            titleColor: kInk,
          )
        else
          ..._restaurants.map((r) => Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: kLightBorder),
                  boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2))],
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (r['name'] ?? 'Kitchen').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kInk),
                          ),
                          Text(
                            '${r['cuisine'] ?? ''} • ${r['city'] ?? 'Chakdaha'}',
                            style: const TextStyle(fontSize: 12, color: kMutedGrey),
                          ),
                          Text(
                            'FSSAI: ${r['fssaiNumber'] ?? 'Pending'}',
                            style: const TextStyle(fontSize: 11, color: kMutedGrey),
                          ),
                        ],
                      ),
                    ),
                    Chip(
                      label: Text(
                        r['isOpen'] == false ? 'Paused' : 'Open',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: r['isOpen'] == false ? kMutedGrey : kVegGreen,
                        ),
                      ),
                      side: BorderSide(color: r['isOpen'] == false ? kLightBorder : kVegBorder),
                      backgroundColor: r['isOpen'] == false ? kCanvas : kVegSoft,
                    ),
                  ],
                ),
              )),
      ],
    );
  }

  Widget _buildPayoutsAndAdsTab() {
    final plans = (_config['adPlans'] as Map<String, dynamic>?) ?? {
      'starter': {'label': 'Starter (Search Boost)', 'feeInr': 1499},
      'growth': {'label': 'Growth (Featured Card)', 'feeInr': 2499},
      'top_banner': {'label': 'Top Banner (Home + Search)', 'feeInr': 3999},
    };
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _statusCard(
          title: '0% Restaurant Commission Guarantee',
          subtitle: 'Keep 100% of your food sales on Tasty Chakdaha. GST u/s 9(5) is collected separately on the customer invoice.',
          color: kOrangeSoft,
          border: kOrangeBorder,
          titleColor: kOrangeDark,
        ),
        const SizedBox(height: 16),
        const Text('Sponsored Growth Plans (Optional)', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kInk)),
        const SizedBox(height: 10),
        ...plans.entries.map((entry) {
          final p = entry.value as Map<String, dynamic>;
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: kLightBorder),
              boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2))],
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text((p['label'] ?? entry.key).toString(), style: const TextStyle(fontWeight: FontWeight.w800, color: kInk)),
                      const Text('30-day slot • Clearly labeled Sponsored', style: TextStyle(fontSize: 12, color: kMutedGrey)),
                    ],
                  ),
                ),
                Text('₹${p['feeInr']}/mo', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kPrimaryOrange)),
              ],
            ),
          );
        }),
        const SizedBox(height: 10),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/terms'),
          child: const Text('View Partner & Consumer Terms', style: TextStyle(color: kPrimaryOrange, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }

  Widget _statusCard({
    required String title,
    required String subtitle,
    required Color color,
    required Color border,
    required Color titleColor,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: titleColor)),
          const SizedBox(height: 4),
          Text(subtitle, style: const TextStyle(fontSize: 13, color: kMutedGrey)),
        ],
      ),
    );
  }

  Widget _stepTile(String title, String body) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: kLightBorder),
        boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kOrangeDark)),
          const SizedBox(height: 2),
          Text(body, style: const TextStyle(fontSize: 12, color: kMutedGrey)),
        ],
      ),
    );
  }
}
