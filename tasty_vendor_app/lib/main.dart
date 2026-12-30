import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

const String kApiBaseUrl = String.fromEnvironment(
  'TASTY_API_URL',
  defaultValue: 'https://tasty-app-987225304322.asia-southeast1.run.app',
);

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
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0F766E),
          brightness: Brightness.light,
        ),
        useMaterial3: true,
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
      backgroundColor: const Color(0xFFF5F5F4),
      appBar: AppBar(
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Tasty Vendor', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            Text('0% Commission Kitchen Hub • Chakdaha', style: TextStyle(fontSize: 11, color: Color(0xFFCCFBF1))),
          ],
        ),
        actions: [
          Row(
            children: [
              Text(_storeOpen ? 'OPEN' : 'PAUSED', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
              Switch(
                value: _storeOpen,
                onChanged: (v) => setState(() => _storeOpen = v),
                activeThumbColor: const Color(0xFF34D399),
              ),
            ],
          ),
        ],
      ),
      body: RefreshIndicator(onRefresh: _loadPublicOverview, child: pages[_tab]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.restaurant_menu_outlined), selectedIcon: Icon(Icons.restaurant_menu), label: 'Menu'),
          NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), selectedIcon: Icon(Icons.account_balance_wallet), label: 'Payouts'),
        ],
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
          color: _storeOpen ? const Color(0xFFECFDF5) : const Color(0xFFFEF2F2),
          border: _storeOpen ? const Color(0xFFA7F3D0) : const Color(0xFFFECACA),
        ),
        const SizedBox(height: 14),
        if (_loading)
          const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
        else ...[
          const Text('Partner Workflow', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 10),
          _stepTile('1. Accept Order', 'Review items & cooking notes, tap Accept with prep time.'),
          _stepTile('2. Prepare & Mark Ready', 'Food packed? Tap Ready to alert nearby Tasty Riders.'),
          _stepTile('3. Share Pickup OTP', 'Verify the 4-digit Pickup OTP with the rider before handoff.'),
          const SizedBox(height: 12),
          ElevatedButton.icon(
            onPressed: () => _openUrl(kApiBaseUrl),
            icon: const Icon(Icons.login),
            label: const Text('Open Partner Sign-In Portal', style: TextStyle(fontWeight: FontWeight.w700)),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF0F766E),
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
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
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
        ),
        const SizedBox(height: 10),
        if (_restaurants.isEmpty)
          _statusCard(
            title: 'No approved restaurants yet',
            subtitle: 'Add restaurants in the Tasty Admin Console to see them synced here.',
            color: Colors.white,
            border: const Color(0xFFE7E5E4),
          )
        else
          ..._restaurants.map((r) => Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFE7E5E4)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (r['name'] ?? 'Kitchen').toString(),
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                          ),
                          Text(
                            '${r['cuisine'] ?? ''} • ${r['city'] ?? 'Chakdaha'}',
                            style: const TextStyle(fontSize: 12, color: Color(0xFF57534E)),
                          ),
                          Text(
                            'FSSAI: ${r['fssaiNumber'] ?? 'Pending'}',
                            style: const TextStyle(fontSize: 11, color: Color(0xFF78716C)),
                          ),
                        ],
                      ),
                    ),
                    Chip(
                      label: Text(r['isOpen'] == false ? 'Paused' : 'Open', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                      backgroundColor: r['isOpen'] == false ? const Color(0xFFF5F5F4) : const Color(0xFFECFDF5),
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
          color: const Color(0xFFCCFBF1),
          border: const Color(0xFF5EEAD4),
        ),
        const SizedBox(height: 16),
        const Text('Sponsored Growth Plans (Optional)', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 10),
        ...plans.entries.map((entry) {
          final p = entry.value as Map<String, dynamic>;
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFFDBA74)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text((p['label'] ?? entry.key).toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                      const Text('30-day slot • Clearly labeled Sponsored', style: TextStyle(fontSize: 12, color: Color(0xFF78716C))),
                    ],
                  ),
                ),
                Text('₹${p['feeInr']}/mo', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: Color(0xFFEA580C))),
              ],
            ),
          );
        }),
        const SizedBox(height: 10),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/terms'),
          child: const Text('View Partner & Consumer Terms'),
        ),
      ],
    );
  }

  Widget _statusCard({
    required String title,
    required String subtitle,
    required Color color,
    required Color border,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
          const SizedBox(height: 4),
          Text(subtitle, style: const TextStyle(fontSize: 13, color: Color(0xFF44403C))),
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
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE7E5E4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(body, style: const TextStyle(fontSize: 12, color: Color(0xFF57534E))),
        ],
      ),
    );
  }
}
