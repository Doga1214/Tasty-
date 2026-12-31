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
  runApp(const TastyRiderApp());
}

class TastyRiderApp extends StatelessWidget {
  const TastyRiderApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Tasty Rider',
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
      home: const RiderHomeShell(),
    );
  }
}

class RiderHomeShell extends StatefulWidget {
  const RiderHomeShell({super.key});

  @override
  State<RiderHomeShell> createState() => _RiderHomeShellState();
}

class _RiderHomeShellState extends State<RiderHomeShell> {
  int _tab = 0;
  bool _isOnline = false;
  final TextEditingController _pickupOtpCtrl = TextEditingController();
  final TextEditingController _dropOtpCtrl = TextEditingController();
  String _lastGpsNote = 'Chakdaha Hub • 23.0803, 88.5236';

  @override
  void dispose() {
    _pickupOtpCtrl.dispose();
    _dropOtpCtrl.dispose();
    super.dispose();
  }

  Future<void> _openUrl(String url) async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final pages = [_buildJobsTab(), _buildActiveTab(), _buildEarningsTab()];
    return Scaffold(
      backgroundColor: kWarmIvory,
      appBar: AppBar(
        backgroundColor: kBurgundy,
        foregroundColor: kSoftGold,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('TASTY RIDER', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, letterSpacing: 0.8)),
            Text('Chakdaha 18 km Delivery Fleet', style: TextStyle(fontSize: 11, color: kChampagneGold)),
          ],
        ),
        actions: [
          Row(
            children: [
              Text(_isOnline ? 'ONLINE' : 'OFFLINE', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: kSoftGold)),
              Switch(
                value: _isOnline,
                onChanged: (v) => setState(() => _isOnline = v),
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
      body: pages[_tab],
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: kChampagneGold, width: 1)),
        ),
        child: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.assignment_outlined), selectedIcon: Icon(Icons.assignment), label: 'Jobs'),
            NavigationDestination(icon: Icon(Icons.delivery_dining_outlined), selectedIcon: Icon(Icons.delivery_dining), label: 'Active'),
            NavigationDestination(icon: Icon(Icons.currency_rupee_outlined), selectedIcon: Icon(Icons.currency_rupee), label: 'Earnings'),
          ],
        ),
      ),
    );
  }

  Widget _buildJobsTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: _isOnline ? kDeepWine : Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: _isOnline ? kChampagneGold : kLightBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _isOnline ? 'You are ONLINE in Chakdaha Zone' : 'Go ONLINE to receive delivery jobs',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: _isOnline ? kSoftGold : kBurgundy),
              ),
              const SizedBox(height: 4),
              Text(
                'Orders within 18 km of Chakdaha appear here with pickup distance, delivery earning, and COD alert.',
                style: TextStyle(fontSize: 12, color: _isOnline ? Colors.white70 : kMutedGrey),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        const Text('Chakdaha Zone Rate Card', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kBurgundy)),
        const SizedBox(height: 8),
        _infoTile('Standard Order (< ₹399)', '₹5/km customer delivery charge • Min order ₹99 (0–5 km)'),
        _infoTile('Large Order (₹399+)', 'First 5 km free promo + ₹4/km beyond 5 km'),
        _infoTile('Long Distance (10–18 km)', 'Protected by ₹499 min order guardrail'),
        const SizedBox(height: 10),
        ElevatedButton.icon(
          onPressed: () => _openUrl(kApiBaseUrl),
          icon: const Icon(Icons.open_in_new),
          label: const Text('Open Fleet Hub', style: TextStyle(fontWeight: FontWeight.w800)),
          style: ElevatedButton.styleFrom(
            backgroundColor: kCoralOrange,
            foregroundColor: Colors.white,
            minimumSize: const Size.fromHeight(48),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          ),
        ),
      ],
    );
  }

  Widget _buildActiveTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _infoTile('Live GPS Status', _lastGpsNote),
        const SizedBox(height: 6),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(
            foregroundColor: kBurgundy,
            side: const BorderSide(color: kChampagneGold),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          ),
          onPressed: () {
            setState(() {
              _lastGpsNote = 'Updated ping @ ${DateTime.now().toIso8601String().substring(11, 19)} UTC (Chakdaha)';
            });
          },
          icon: const Icon(Icons.my_location),
          label: const Text('Send Chakdaha GPS Ping', style: TextStyle(fontWeight: FontWeight.w700)),
        ),
        const SizedBox(height: 16),
        const Text('OTP-Verified Handoff', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kBurgundy)),
        const SizedBox(height: 10),
        TextField(
          controller: _pickupOtpCtrl,
          keyboardType: TextInputType.number,
          maxLength: 4,
          decoration: InputDecoration(
            labelText: '4-Digit Pickup OTP (From Restaurant)',
            filled: true,
            fillColor: Colors.white,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kLightBorder)),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kLightBorder)),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kChampagneGold, width: 1.5)),
          ),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _dropOtpCtrl,
          keyboardType: TextInputType.number,
          maxLength: 4,
          decoration: InputDecoration(
            labelText: '4-Digit Drop OTP (From Customer)',
            filled: true,
            fillColor: Colors.white,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kLightBorder)),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kLightBorder)),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kChampagneGold, width: 1.5)),
          ),
        ),
        const SizedBox(height: 6),
        const Text(
          'Note: Backend verifies Pickup OTP at /api/rider/jobs/:id/pickup and Drop OTP at /api/rider/jobs/:id/deliver.',
          style: TextStyle(fontSize: 11, color: kMutedGrey),
        ),
      ],
    );
  }

  Widget _buildEarningsTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _infoTile('COD Cash-in-Hand Tracking', 'Collected COD cash is logged per delivery and cleared by Admin settlement.'),
        _infoTile('KYC Documents Needed', 'Driving License, Aadhaar/PAN, Vehicle RC & UPI/Bank Payout Details.'),
        _infoTile('Play Store Location Notice', 'Background GPS permission will be added before Play Store upload with a short review demo video.'),
        const SizedBox(height: 10),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/privacy-policy'),
          child: const Text('Rider Privacy Policy', style: TextStyle(color: kBurgundy, fontWeight: FontWeight.w700)),
        ),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/delete-account'),
          child: const Text('Delete Account & Data', style: TextStyle(color: kBurgundy, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }

  Widget _infoTile(String title, String body) {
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
          const SizedBox(height: 3),
          Text(body, style: const TextStyle(fontSize: 12, color: kMutedGrey)),
        ],
      ),
    );
  }
}
