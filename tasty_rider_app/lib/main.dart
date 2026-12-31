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
      backgroundColor: kCanvas,
      appBar: AppBar(
        backgroundColor: kPrimaryOrange,
        foregroundColor: Colors.white,
        elevation: 0,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('TASTY RIDER', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, letterSpacing: 0.6)),
            Text('Chakdaha 18 km Delivery Fleet', style: TextStyle(fontSize: 11, color: Color(0xFFFFEEDD))),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 6),
            child: Row(
              children: [
                Text(_isOnline ? 'ONLINE' : 'OFFLINE', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white)),
                Switch(
                  value: _isOnline,
                  onChanged: (v) => setState(() => _isOnline = v),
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
      body: pages[_tab],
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
            color: _isOnline ? kVegSoft : Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: _isOnline ? kVegBorder : kLightBorder),
            boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2))],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: _isOnline ? kVegGreen : kMutedGrey,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _isOnline ? 'You are ONLINE in Chakdaha Zone' : 'Go ONLINE to receive delivery jobs',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: _isOnline ? kVegGreen : kInk),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              const Text(
                'Orders within 18 km of Chakdaha appear here with pickup distance, delivery earning, and COD alert.',
                style: TextStyle(fontSize: 12, color: kMutedGrey),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const Text('Chakdaha Zone Rate Card', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kInk)),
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
            backgroundColor: kPrimaryOrange,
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
            foregroundColor: kPrimaryOrange,
            side: const BorderSide(color: kOrangeBorder, width: 1.4),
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
        const Text('OTP-Verified Handoff', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kInk)),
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
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kPrimaryOrange, width: 1.5)),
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
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: kPrimaryOrange, width: 1.5)),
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
          child: const Text('Rider Privacy Policy', style: TextStyle(color: kPrimaryOrange, fontWeight: FontWeight.w700)),
        ),
        TextButton(
          onPressed: () => _openUrl('$kApiBaseUrl/delete-account'),
          child: const Text('Delete Account & Data', style: TextStyle(color: kPrimaryOrange, fontWeight: FontWeight.w700)),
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
        boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kOrangeDark)),
          const SizedBox(height: 3),
          Text(body, style: const TextStyle(fontSize: 12, color: kMutedGrey)),
        ],
      ),
    );
  }
}
