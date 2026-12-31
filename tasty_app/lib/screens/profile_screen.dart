import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../state/cart_controller.dart';

class ProfileScreen extends StatelessWidget {
  final CartController cart;

  const ProfileScreen({super.key, required this.cart});

  Future<void> _open(String url) async {
    final uri = Uri.parse(url);
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final cfg = cart.config;
    return Scaffold(
      backgroundColor: const Color(0xFFF7F3EA),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF292525),
        elevation: 0,
        title: const Text(
          'Profile & Legal',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE9E1D8)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Grievance Officer & Support',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                ),
                const SizedBox(height: 6),
                Text(cfg.grievanceOfficerName),
                Text(
                  cfg.grievanceOfficerEmail,
                  style: const TextStyle(color: Color(0xFF57534E), fontSize: 13),
                ),
                Text(
                  cfg.grievanceOfficerPhone,
                  style: const TextStyle(color: Color(0xFF57534E), fontSize: 13),
                ),
                const SizedBox(height: 8),
                Text(
                  'FSSAI: ${cfg.fssaiCentralLicense}  •  GSTIN: ${cfg.gstin}',
                  style: const TextStyle(
                    fontSize: 11,
                    color: Color(0xFF89817E),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          _linkTile(Icons.privacy_tip_outlined, 'Privacy Policy',
              AppConfig.privacyPolicyUrl),
          _linkTile(Icons.description_outlined, 'Terms & Conditions',
              AppConfig.termsUrl),
          _linkTile(Icons.currency_rupee_outlined,
              'Refund & Cancellation Policy', AppConfig.refundPolicyUrl),
          _linkTile(Icons.delete_forever_outlined, 'Delete Account & Data',
              AppConfig.deleteAccountUrl,
              danger: true),
        ],
      ),
    );
  }

  Widget _linkTile(IconData icon, String title, String url,
      {bool danger = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
            color: danger ? const Color(0xFFFECACA) : const Color(0xFFE9E1D8),
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Icon(
            icon,
            color: danger ? const Color(0xFFDC2626) : const Color(0xFF4A0712),
          ),
          title: Text(
            title,
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: danger ? const Color(0xFF991B1B) : const Color(0xFF292525),
            ),
          ),
          trailing: const Icon(Icons.open_in_new, size: 18),
          onTap: () => _open(url),
        ),
      ),
    );
  }
}
