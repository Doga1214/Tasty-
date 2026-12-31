import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

const String kApiBaseUrl = String.fromEnvironment(
  'TASTY_API_URL',
  defaultValue: 'https://tasty-app-987225304322.asia-southeast1.run.app',
);

const Color kBurgundy = Color(0xFF4A0712);
const Color kDeepWine = Color(0xFF30040B);
const Color kChampagneGold = Color(0xFFD8B66B);
const Color kSoftGold = Color(0xFFF0D9A0);
const Color kWarmIvory = Color(0xFFF7F3EA);
const Color kCoralOrange = Color(0xFFF36B21);
const Color kCharcoal = Color(0xFF292525);
const Color kMutedGrey = Color(0xFF89817E);
const Color kLightBorder = Color(0xFFE9E1D8);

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
          primary: kBurgundy,
          onPrimary: kSoftGold,
          secondary: kChampagneGold,
          onSecondary: kDeepWine,
          tertiary: kCoralOrange,
          surface: Colors.white,
          onSurface: kCharcoal,
        ),
        scaffoldBackgroundColor: kWarmIvory,
        navigationBarTheme: NavigationBarThemeData(
          backgroundColor: Colors.white,
          indicatorColor: kBurgundy,
          iconTheme: WidgetStateProperty.resolveWith((states) =>
              IconThemeData(color: states.contains(WidgetState.selected) ? kSoftGold : kMutedGrey)),
          labelTextStyle: WidgetStateProperty.resolveWith((states) => TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                color: states.contains(WidgetState.selected) ? kBurgundy : kMutedGrey,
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
      backgroundColor: kWarmIvory,
      appBar: AppBar(
        backgroundColor: kBurgundy,
        foregroundColor: kSoftGold,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('TASTY VENDOR', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, letterSpacing: 0.8)),
            Text('0% Commission Kitchen Hub • Chakdaha', style: TextStyle(fontSize: 11, color: kChampagneGold)),
          ],
        ),
        actions: [
          Row(
            children: [
              Text(_storeOpen ? 'OPEN' : 'PAUSED', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: kSoftGold)),
              Switch(
                value: _storeOpen,
                onChanged: (v) => setState(() => _storeOpen = v),
                activeThumbColor: kChampagneGold,
                activeTrackColor: kDeepWine,
              ),
            ],
          ),
        ],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1.5),
          child: ColoredBox(color: kChampagneGold, child: SizedBox(height: 1.5, width: double.infinity)),
        ),
      ),
      body: RefreshIndicator(color: kBurgundy, onRefresh: _loadPublicOverview, child: pages[_tab]),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: kChampagneGold, width: 1)),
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
          color: _storeOpen ? kDeepWine : const Color(0xFFFEF2F2),
          border: _storeOpen ? kChampagneGold : const Color(0xFFFECACA),
          dark: _storeOpen,
        ),
        const SizedBox(height: 14),
        if (_loading)
          const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator(color: kBurgundy)))
        else ...[
          const Text('Partner Workflow', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kBurgundy)),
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
              backgroundColor: kCoralOrange,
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
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: kBurgundy),
        ),
        const SizedBox(height: 10),
        if (_restaurants.isEmpty)
          _statusCard(
            title: 'No approved restaurants yet',
            subtitle: 'Add restaurants in the Tasty Admin Console to see them synced here.',
            color: Colors.white,
            border: kLightBorder,
          )
        else
          ..._restaurants.map((r) => Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: kLightBorder),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (r['name'] ?? 'Kitchen').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kCharcoal),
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
                          fontWeight: FontWeight.w700,
                          color: r['isOpen'] == false ? kMutedGrey : kSoftGold,
                        ),
                      ),
                      backgroundColor: r['isOpen'] == false ? kWarmIvory : kBurgundy,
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
          color: kDeepWine,
          border: kChampagneGold,
          dark: true,
        ),
        const SizedBox(height: 16),
        const Text('Sponsored Growth Plans (Optional)', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kBurgundy)),
        const SizedBox(height: 10),
        ...plans.entries.map((entry) {
          final p = entry.value as Map<String, dynamic>;
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: kChampagneGold),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text((p['label'] ?? entry.key).toString(), style: const TextStyle(fontWeight: FontWeight.w800, color: kCharcoal)),
                      const Text('30-day slot • Clearly labeled Sponsored', style: TextStyle(fontSize: 12, color: kMutedGrey)),
                    ],
                  ),
                ),
                Text('₹${p['feeInr']}/mo', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kCoralOrange)),
              ],
            ),
          );
        }),
        const SizedBox(height: 10),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/terms'),
          child: const Text('View Partner & Consumer Terms', style: TextStyle(color: kBurgundy, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }

  Widget _statusCard({
    required String title,
    required String subtitle,
    required Color color,
    required Color border,
    bool dark = false,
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
          Text(title, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: dark ? kSoftGold : kCharcoal)),
          const SizedBox(height: 4),
          Text(subtitle, style: TextStyle(fontSize: 13, color: dark ? Colors.white70 : kMutedGrey)),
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
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kBurgundy)),
          const SizedBox(height: 2),
          Text(body, style: const TextStyle(fontSize: 12, color: kMutedGrey)),
        ],
      ),
    );
  }
}
