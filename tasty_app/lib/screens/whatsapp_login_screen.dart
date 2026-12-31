import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../services/api_service.dart';
import '../theme/tasty_theme.dart';

class WhatsAppLoginScreen extends StatefulWidget {
  final String brandName;
  final String launchCity;

  const WhatsAppLoginScreen({
    super.key,
    this.brandName = 'TASTY',
    this.launchCity = 'Chakdaha',
  });

  @override
  State<WhatsAppLoginScreen> createState() => _WhatsAppLoginScreenState();
}

class _WhatsAppLoginScreenState extends State<WhatsAppLoginScreen> {
  bool _useEmail = false; // false = WhatsApp OTP, true = Gmail/Email OTP
  final TextEditingController _phoneCtrl = TextEditingController();
  final TextEditingController _emailCtrl = TextEditingController();
  final TextEditingController _otpCtrl = TextEditingController();
  bool _otpStep = false;
  bool _loading = false;
  String? _error;
  String _maskedTarget = '';
  int _resendSec = 0;
  Timer? _resendTimer;

  @override
  void dispose() {
    _resendTimer?.cancel();
    _phoneCtrl.dispose();
    _emailCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  void _switchChannel(bool useEmail) {
    _resendTimer?.cancel();
    setState(() {
      _useEmail = useEmail;
      _otpStep = false;
      _error = null;
      _resendSec = 0;
      _otpCtrl.clear();
    });
  }

  void _startResendTimer(int seconds) {
    _resendTimer?.cancel();
    setState(() => _resendSec = seconds);
    _resendTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      if (_resendSec <= 1) {
        t.cancel();
        setState(() => _resendSec = 0);
      } else {
        setState(() => _resendSec -= 1);
      }
    });
  }

  Future<void> _sendOtp() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      Map<String, dynamic> res;
      if (_useEmail) {
        final email = _emailCtrl.text.trim();
        if (!email.contains('@') || !email.contains('.')) {
          setState(() {
            _loading = false;
            _error = 'Enter a valid Gmail / email address.';
          });
          return;
        }
        res = await ApiService.sendEmailOtp(email);
        _maskedTarget = (res['maskedEmail'] ?? email).toString();
      } else {
        final digits = _phoneCtrl.text.replaceAll(RegExp(r'\D'), '');
        if (digits.length != 10) {
          setState(() {
            _loading = false;
            _error = 'Enter a valid 10-digit Indian mobile number.';
          });
          return;
        }
        res = await ApiService.sendWhatsAppOtp(digits);
        _maskedTarget = (res['maskedPhone'] ?? '+91 ••••• •${digits.substring(6)}').toString();
      }
      if (!mounted) return;
      setState(() => _otpStep = true);
      _startResendTimer((res['resendAfterSec'] as num?)?.toInt() ?? 45);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyOtp() async {
    final otp = _otpCtrl.text.replaceAll(RegExp(r'\D'), '');
    if (otp.length != 6) {
      setState(() => _error = 'Enter the 6-digit OTP code.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_useEmail) {
        await ApiService.verifyEmailOtp(email: _emailCtrl.text.trim(), otp: otp);
      } else {
        await ApiService.verifyWhatsAppOtp(
          phone: _phoneCtrl.text.replaceAll(RegExp(r'\D'), ''),
          otp: otp,
        );
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: TastyColors.vegGreen,
          content: Text(
            '${_useEmail ? 'Gmail' : 'WhatsApp'} OTP verified! Native Firebase Auth activates after SDK setup.',
            style: const TextStyle(color: Colors.white),
          ),
        ),
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openWebLogin() async {
    await launchUrl(
      Uri.parse('${AppConfig.apiBaseUrl}/login'),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: TastyColors.canvas,
      appBar: AppBar(
        backgroundColor: TastyColors.white,
        foregroundColor: TastyColors.ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${widget.brandName.toUpperCase()} LOGIN',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, letterSpacing: 0.6),
            ),
            Text(
              'WhatsApp & Gmail OTP • ${widget.launchCity}',
              style: const TextStyle(fontSize: 11, color: TastyColors.mutedGrey),
            ),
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
        padding: const EdgeInsets.all(20),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [TastyColors.primaryOrange, TastyColors.orangeDeep],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(20),
              boxShadow: const [
                BoxShadow(color: Color(0x28FC8019), blurRadius: 14, offset: Offset(0, 4)),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      _useEmail ? Icons.mail_outline : Icons.chat_bubble_outline,
                      color: Colors.white,
                      size: 22,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      _useEmail ? 'Gmail / Email OTP' : 'WhatsApp OTP Sign-In',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 18,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  _otpStep
                      ? 'Enter the 6-digit code sent to $_maskedTarget.'
                      : 'Fast, passwordless login via WhatsApp or Gmail OTP.',
                  style: const TextStyle(color: Color(0xFFFFEEDD), fontSize: 12.5),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          // Channel switcher
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: TastyColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: TastyColors.lightBorder),
            ),
            child: Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => _switchChannel(false),
                    icon: const Icon(Icons.chat_bubble_outline, size: 16),
                    label: const Text('WhatsApp', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    style: FilledButton.styleFrom(
                      backgroundColor: !_useEmail ? TastyColors.primaryOrange : Colors.transparent,
                      foregroundColor: !_useEmail ? Colors.white : TastyColors.mutedGrey,
                      elevation: 0,
                    ),
                  ),
                ),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => _switchChannel(true),
                    icon: const Icon(Icons.mail_outline, size: 16),
                    label: const Text('Gmail OTP', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    style: FilledButton.styleFrom(
                      backgroundColor: _useEmail ? TastyColors.primaryOrange : Colors.transparent,
                      foregroundColor: _useEmail ? Colors.white : TastyColors.mutedGrey,
                      elevation: 0,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (_error != null) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFECACA)),
              ),
              child: Text(
                _error!,
                style: const TextStyle(color: TastyColors.nonVegRed, fontSize: 12, fontWeight: FontWeight.w700),
              ),
            ),
            const SizedBox(height: 14),
          ],
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: TastyColors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: TastyColors.lightBorder),
              boxShadow: const [
                BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2)),
              ],
            ),
            child: _otpStep
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      TextField(
                        controller: _otpCtrl,
                        keyboardType: TextInputType.number,
                        maxLength: 6,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 8,
                          color: TastyColors.primaryOrange,
                        ),
                        decoration: InputDecoration(
                          labelText: '6-Digit ${_useEmail ? 'Gmail' : 'WhatsApp'} OTP',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: _loading ? null : _verifyOtp,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: TastyColors.primaryOrange,
                          foregroundColor: TastyColors.white,
                          minimumSize: const Size.fromHeight(50),
                        ),
                        child: Text(_loading ? 'Verifying...' : 'Verify & Login'),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          TextButton(
                            onPressed: () => setState(() {
                              _otpStep = false;
                              _otpCtrl.clear();
                              _error = null;
                            }),
                            child: Text(
                              'Change ${_useEmail ? 'Email' : 'Number'}',
                              style: const TextStyle(color: TastyColors.ink, fontWeight: FontWeight.w700),
                            ),
                          ),
                          if (_resendSec > 0)
                            Text('Resend in ${_resendSec}s', style: const TextStyle(color: TastyColors.mutedGrey, fontSize: 12, fontWeight: FontWeight.w600))
                          else
                            TextButton(
                              onPressed: _loading ? null : _sendOtp,
                              child: const Text('Resend OTP', style: TextStyle(color: TastyColors.primaryOrange, fontWeight: FontWeight.w700)),
                            ),
                        ],
                      ),
                    ],
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_useEmail)
                        TextField(
                          controller: _emailCtrl,
                          keyboardType: TextInputType.emailAddress,
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                          decoration: const InputDecoration(
                            labelText: 'Gmail / Email Address',
                            hintText: 'you@gmail.com',
                            prefixIcon: Icon(Icons.mail_outline, color: TastyColors.primaryOrange),
                          ),
                        )
                      else
                        TextField(
                          controller: _phoneCtrl,
                          keyboardType: TextInputType.phone,
                          maxLength: 10,
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, letterSpacing: 1.5),
                          decoration: const InputDecoration(
                            labelText: 'Mobile Number',
                            prefixText: '+91  ',
                            prefixStyle: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: TastyColors.primaryOrange,
                              fontSize: 15,
                            ),
                            counterText: '',
                          ),
                        ),
                      const SizedBox(height: 16),
                      ElevatedButton.icon(
                        onPressed: _loading ? null : _sendOtp,
                        icon: Icon(_useEmail ? Icons.mail_outline : Icons.chat_bubble_outline, size: 18),
                        label: Text(
                          _loading
                              ? 'Sending OTP...'
                              : 'Send OTP on ${_useEmail ? 'Gmail' : 'WhatsApp'}',
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: TastyColors.primaryOrange,
                          foregroundColor: TastyColors.white,
                          minimumSize: const Size.fromHeight(50),
                        ),
                      ),
                    ],
                  ),
          ),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: _openWebLogin,
            icon: const Icon(Icons.open_in_new, size: 16, color: TastyColors.primaryOrange),
            label: const Text(
              'Open Web Login (WhatsApp + Gmail + Google)',
              style: TextStyle(color: TastyColors.ink, fontWeight: FontWeight.w700, fontSize: 12),
            ),
            style: OutlinedButton.styleFrom(
              side: const BorderSide(color: TastyColors.orangeBorder),
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Single-use encrypted OTP • Expires in 5 minutes • Protected by Tasty server rate limiting.',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 11, color: TastyColors.mutedGrey),
          ),
        ],
      ),
    );
  }
}
