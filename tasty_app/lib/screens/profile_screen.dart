import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../state/cart_controller.dart';
import '../theme/tasty_theme.dart';
import 'whatsapp_login_screen.dart';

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
      backgroundColor: TastyColors.canvas,
      appBar: AppBar(
        backgroundColor: TastyColors.white,
        foregroundColor: TastyColors.ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Profile & Account', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            Text('WhatsApp Login, Support & Legal', style: TextStyle(fontSize: 11, color: TastyColors.mutedGrey)),
          ],
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: ColoredBox(
            color: TastyColors.lightBorder,
            child: SizedBox(height: 1, width: double.infinity),
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [TastyColors.primaryOrange, TastyColors.orangeDeep],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(18),
              boxShadow: const [
                BoxShadow(color: Color(0x28FC8019), blurRadius: 14, offset: Offset(0, 4)),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Quick Sign-In',
                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Login fast using WhatsApp or Gmail OTP — no password needed.',
                  style: TextStyle(color: Color(0xFFFFEEDD), fontSize: 12),
                ),
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => WhatsAppLoginScreen(
                          brandName: cfg.brandName,
                          launchCity: cfg.launchCity,
                        ),
                      ),
                    );
                  },
                  icon: const Icon(Icons.chat_bubble_outline, size: 18),
                  label: const Text('Login with WhatsApp / Gmail OTP'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: TastyColors.primaryOrange,
                    minimumSize: const Size.fromHeight(46),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: TastyColors.lightBorder),
              boxShadow: const [
                BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2)),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Grievance Officer & Support',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: TastyColors.ink),
                ),
                const SizedBox(height: 6),
                Text(cfg.grievanceOfficerName, style: const TextStyle(color: TastyColors.ink, fontWeight: FontWeight.w600)),
                Text(
                  cfg.grievanceOfficerEmail,
                  style: const TextStyle(color: TastyColors.mutedGrey, fontSize: 13),
                ),
                Text(
                  cfg.grievanceOfficerPhone,
                  style: const TextStyle(color: TastyColors.mutedGrey, fontSize: 13),
                ),
                const SizedBox(height: 8),
                Text(
                  'FSSAI: ${cfg.fssaiCentralLicense}  •  GSTIN: ${cfg.gstin}',
                  style: const TextStyle(
                    fontSize: 11,
                    color: TastyColors.mutedGrey,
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
            color: danger ? const Color(0xFFFECACA) : TastyColors.lightBorder,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Icon(
            icon,
            color: danger ? TastyColors.nonVegRed : TastyColors.primaryOrange,
          ),
          title: Text(
            title,
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: danger ? TastyColors.nonVegRed : TastyColors.ink,
            ),
          ),
          trailing: const Icon(Icons.open_in_new, size: 18, color: TastyColors.mutedGrey),
          onTap: () => _open(url),
        ),
      ),
    );
  }
}
