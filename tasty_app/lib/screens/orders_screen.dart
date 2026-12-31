import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';
import '../theme/tasty_theme.dart';

class OrdersScreen extends StatefulWidget {
  final CartController cart;

  const OrdersScreen({super.key, required this.cart});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  final TextEditingController _tokenCtrl = TextEditingController();
  bool _loading = false;
  String? _cancellingId;
  String? _error;
  List<Map<String, dynamic>> _orders = const [];
  Map<String, dynamic>? _activeTracking;
  Timer? _pollTimer;

  @override
  void dispose() {
    _pollTimer?.cancel();
    _tokenCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadOrders() async {
    final token = _tokenCtrl.text.trim();
    if (token.isEmpty) {
      setState(() => _error = 'Paste your Firebase ID token or sign in via web checkout.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ApiService.fetchMyOrders(token);
      if (!mounted) return;
      setState(() {
        _orders = list;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to load orders right now. Please sign in and try again.';
        _loading = false;
      });
    }
  }

  Future<void> _cancelOrder(String orderId, String orderNumber) async {
    final token = _tokenCtrl.text.trim();
    if (token.isEmpty) return;
    setState(() => _cancellingId = orderId);
    try {
      final res = await ApiService.cancelOrder(orderId, token);
      if (!mounted) return;
      final refunded = (res['refundedCashback'] is num) ? (res['refundedCashback'] as num).toDouble() : 0;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: TastyColors.slate,
          content: Text(
            refunded > 0
                ? 'Order $orderNumber cancelled (₹$refunded cashback refunded).'
                : 'Order $orderNumber cancelled.',
            style: const TextStyle(color: Colors.white),
          ),
        ),
      );
      await _loadOrders();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _cancellingId = null);
    }
  }

  Future<void> _trackOrder(String orderId) async {
    final token = _tokenCtrl.text.trim();
    if (token.isEmpty) return;
    _pollTimer?.cancel();
    Future<void> fetchOnce() async {
      try {
        final data = await ApiService.fetchOrderTracking(orderId, token);
        if (!mounted) return;
        setState(() => _activeTracking = data);
        if (['delivered', 'cancelled'].contains(data['orderStatus'])) {
          _pollTimer?.cancel();
        }
      } catch (_) {
        // Keep last valid tracking snapshot during transient network blips
      }
    }

    await fetchOnce();
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) => fetchOnce());
  }

  Future<void> _openWebOrders() async {
    await launchUrl(Uri.parse(AppConfig.apiBaseUrl), mode: LaunchMode.externalApplication);
  }

  Future<void> _openMap(double lat, double lng) async {
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=$lat,$lng');
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final tracking = _activeTracking;
    final loc = tracking?['riderLocation'] as Map<String, dynamic>?;
    final lat = (loc?['lat'] is num) ? (loc!['lat'] as num).toDouble() : null;
    final lng = (loc?['lng'] is num) ? (loc!['lng'] as num).toDouble() : null;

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
            Text('Orders & Tracking', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            Text('Live status & Drop OTP', style: TextStyle(fontSize: 11, color: TastyColors.mutedGrey)),
          ],
        ),
        actions: [
          if (_orders.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.refresh, color: TastyColors.primaryOrange),
              onPressed: _loadOrders,
            ),
        ],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: ColoredBox(color: TastyColors.lightBorder, child: SizedBox(height: 1, width: double.infinity)),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: TastyColors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: TastyColors.lightBorder),
              boxShadow: const [
                BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2)),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Track Your Order & Drop OTP',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: TastyColors.ink),
                ),
                const SizedBox(height: 6),
                Text(
                  'Sign in on ${widget.cart.config.brandName} to view order history, live rider GPS updates (${widget.cart.config.launchCity} 18 km), and your 4-digit Drop OTP.',
                  style: const TextStyle(fontSize: 12, color: TastyColors.mutedGrey),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _tokenCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Session ID Token (for testing)',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: TastyColors.primaryOrange,
                          foregroundColor: TastyColors.white,
                        ),
                        onPressed: _loading ? null : _loadOrders,
                        icon: const Icon(Icons.sync, size: 18),
                        label: Text(_loading ? 'Loading...' : 'Load My Orders'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: TastyColors.primaryOrange,
                        side: const BorderSide(color: TastyColors.orangeBorder),
                      ),
                      onPressed: _openWebOrders,
                      icon: const Icon(Icons.open_in_new, size: 16),
                      label: const Text('Web'),
                    ),
                  ],
                ),
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _error!,
                    style: const TextStyle(color: TastyColors.nonVegRed, fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ],
              ],
            ),
          ),
          if (tracking != null) ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: TastyColors.slate,
                borderRadius: BorderRadius.circular(18),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Live: ${tracking['orderNumber'] ?? tracking['orderId'] ?? ''}',
                        style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white),
                      ),
                      Chip(
                        backgroundColor: TastyColors.primaryOrange,
                        label: Text(
                          '${tracking['orderStatus'] ?? ''}'.toUpperCase(),
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white),
                        ),
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Rider: ${tracking['riderName'] ?? 'Assigning soon...'}',
                    style: const TextStyle(fontSize: 12, color: Colors.white70),
                  ),
                  const SizedBox(height: 6),
                  if (lat != null && lng != null)
                    TextButton.icon(
                      onPressed: () => _openMap(lat, lng),
                      icon: const Icon(Icons.location_on, size: 18, color: TastyColors.primaryOrange),
                      label: Text(
                        'Open Rider Pin (${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)})',
                        style: const TextStyle(color: TastyColors.dealYellow, fontWeight: FontWeight.w700),
                      ),
                    )
                  else
                    const Text(
                      'Waiting for live GPS ping from assigned rider...',
                      style: TextStyle(fontSize: 12, color: Colors.white60),
                    ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 16),
          const Text(
            'Order History',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: TastyColors.ink),
          ),
          const SizedBox(height: 8),
          if (_orders.isEmpty)
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: TastyColors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: TastyColors.lightBorder),
              ),
              child: const Column(
                children: [
                  Icon(Icons.receipt_long_outlined, size: 36, color: TastyColors.primaryOrange),
                  SizedBox(height: 8),
                  Text(
                    'No orders loaded yet.',
                    style: TextStyle(fontWeight: FontWeight.w700, color: TastyColors.ink),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Sign in above or place an order to see live status & Drop OTP here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: TastyColors.mutedGrey),
                  ),
                ],
              ),
            )
          else
            ..._orders.map((o) {
              final id = (o['id'] ?? '').toString();
              final orderNumber = (o['orderNumber'] ?? '').toString();
              final status = (o['orderStatus'] ?? 'placed').toString();
              final dropOtp = (o['dropOtp'] ?? '').toString();
              final isActive = !['delivered', 'cancelled'].contains(status);
              final canCancel = ['placed', 'accepted'].contains(status);
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: TastyColors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: TastyColors.lightBorder),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '${o['restaurantName'] ?? 'Restaurant'} ($orderNumber)',
                            style: const TextStyle(fontWeight: FontWeight.w800, color: TastyColors.ink),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Text(
                          '₹${o['totalAmount'] ?? 0}',
                          style: const TextStyle(fontWeight: FontWeight.w800, color: TastyColors.primaryOrange),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Status: ${status.replaceAll('_', ' ').toUpperCase()}  •  Payment: ${o['paymentMethod'] ?? 'COD'}',
                      style: const TextStyle(fontSize: 12, color: TastyColors.mutedGrey),
                    ),
                    if (isActive && dropOtp.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: TastyColors.orangeSoft,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: TastyColors.orangeBorder),
                        ),
                        child: Text(
                          'Drop OTP (Share with rider at delivery): $dropOtp',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: TastyColors.orangeDark,
                          ),
                        ),
                      ),
                    ],
                    if (isActive) ...[
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          if (canCancel)
                            TextButton.icon(
                              onPressed: _cancellingId == id ? null : () => _cancelOrder(id, orderNumber),
                              icon: const Icon(Icons.cancel_outlined, size: 16, color: TastyColors.nonVegRed),
                              label: Text(
                                _cancellingId == id ? 'Cancelling...' : 'Cancel',
                                style: const TextStyle(color: TastyColors.nonVegRed, fontWeight: FontWeight.w700),
                              ),
                            ),
                          TextButton.icon(
                            onPressed: () => _trackOrder(id),
                            icon: const Icon(Icons.radar, size: 16, color: TastyColors.primaryOrange),
                            label: const Text(
                              'Track Live',
                              style: TextStyle(color: TastyColors.primaryOrange, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }
}
