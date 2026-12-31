import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';

class CartScreen extends StatefulWidget {
  final CartController cart;

  const CartScreen({super.key, required this.cart});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  final TextEditingController _addrCtrl =
      TextEditingController(text: 'Station Road, Chakdaha, West Bengal');
  List<Coupon> _coupons = const [];

  @override
  void initState() {
    super.initState();
    ApiService.fetchCoupons().then((list) {
      if (mounted) setState(() => _coupons = list);
    });
  }

  @override
  void dispose() {
    _addrCtrl.dispose();
    super.dispose();
  }

  Future<void> _openWebCheckout() async {
    final uri = Uri.parse(AppConfig.apiBaseUrl);
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.cart,
      builder: (context, _) {
        final cart = widget.cart;
        return Scaffold(
          backgroundColor: const Color(0xFFF7F3EA),
          appBar: AppBar(
            backgroundColor: Colors.white,
            foregroundColor: const Color(0xFF292525),
            elevation: 0,
            title: const Text(
              'Your Cart',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
            actions: [
              if (!cart.isEmpty)
                TextButton(
                  onPressed: cart.clear,
                  child: const Text('Clear'),
                ),
            ],
          ),
          body: cart.isEmpty
              ? const Center(
                  child: Text(
                    'Your cart is empty.\nPick delicious dishes from Restaurants!',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xFF89817E)),
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Text(
                      cart.restaurant?.name ?? '',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 10),
                    ...cart.lines.map((line) => Container(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFFE9E1D8)),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      line.item.name,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    Text(
                                      '₹${(line.item.price * line.quantity).toStringAsFixed(0)}',
                                      style: const TextStyle(
                                        color: Color(0xFF57534E),
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Row(
                                children: [
                                  IconButton(
                                    onPressed: () =>
                                        cart.decrementItem(line.item.id),
                                    icon: const Icon(Icons.remove_circle_outline,
                                        color: Color(0xFF4A0712)),
                                  ),
                                  Text(
                                    '${line.quantity}',
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w800),
                                  ),
                                  IconButton(
                                    onPressed: () => cart.addItem(
                                        cart.restaurant!, line.item),
                                    icon: const Icon(Icons.add_circle_outline,
                                        color: Color(0xFF4A0712)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        )),
                    if (_coupons.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      const Text(
                        'Apply Coupon',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: _coupons.map((c) {
                          final selected = cart.appliedCoupon?.code == c.code;
                          return ChoiceChip(
                            label: Text(c.code),
                            selected: selected,
                            selectedColor: const Color(0xFFF0D9A0),
                            onSelected: (on) =>
                                cart.applyCoupon(on ? c : null),
                          );
                        }).toList(),
                      ),
                    ],
                    const SizedBox(height: 16),
                    TextField(
                      controller: _addrCtrl,
                      decoration: InputDecoration(
                        labelText: 'Delivery Address (${cart.config.launchCity})',
                        filled: true,
                        fillColor: Colors.white,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF7F3EA),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFD8B66B)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Distance: ${cart.distanceKm.toStringAsFixed(1)} km (max ${cart.config.maxDeliveryRadiusKm.toStringAsFixed(0)} km)',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12,
                                  color: Color(0xFF4A0712),
                                ),
                              ),
                              Text(
                                cart.deliveryFee == 0
                                    ? 'FREE'
                                    : '₹${cart.deliveryFee.toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12,
                                  color: Color(0xFF4A0712),
                                ),
                              ),
                            ],
                          ),
                          Slider(
                            value: cart.distanceKm,
                            min: 0.5,
                            max: cart.config.maxDeliveryRadiusKm,
                            divisions: 35,
                            activeColor: const Color(0xFF4A0712),
                            onChanged: cart.setDistanceKm,
                          ),
                          Text(
                            cart.taxableFood >= cart.config.freeDeliveryMinOrder
                                ? '₹${cart.config.freeDeliveryMinOrder.toStringAsFixed(0)}+ unlocked: First ${cart.config.freeDeliveryKm.toStringAsFixed(0)} km FREE, then ₹${cart.config.ratePerKmAfterFreeKm.toStringAsFixed(0)}/km'
                                : 'Add ₹${(cart.config.freeDeliveryMinOrder - cart.taxableFood).toStringAsFixed(0)} more to get first ${cart.config.freeDeliveryKm.toStringAsFixed(0)} km FREE delivery!',
                            style: const TextStyle(
                              fontSize: 11,
                              color: Color(0xFF650D1C),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          if (!cart.meetsMinOrder) ...[
                            const SizedBox(height: 6),
                            Text(
                              'Min order for ${cart.distanceKm.toStringAsFixed(1)} km is ₹${cart.minOrderRequired.toStringAsFixed(0)}. Add ₹${(cart.minOrderRequired - cart.taxableFood).toStringAsFixed(0)} more.',
                              style: const TextStyle(
                                fontSize: 11,
                                color: Color(0xFFB91C1C),
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: const Color(0xFFE9E1D8)),
                      ),
                      child: Column(
                        children: [
                          _billRow('Item Subtotal', cart.subtotal),
                          if (cart.discount > 0)
                            _billRow('Coupon Discount', -cart.discount,
                                color: const Color(0xFF4A0712)),
                          _billRow(
                            'Delivery (${cart.deliveryRuleLabel})',
                            cart.deliveryFee,
                          ),
                          _billRow('Platform Fee', cart.platformFee),
                          _billRow(
                            'GST (${cart.config.gstFoodPct.toStringAsFixed(0)}% u/s 9(5))',
                            cart.gstAmount,
                          ),
                          const Divider(height: 20),
                          _billRow('To Pay', cart.grandTotal, bold: true),
                          if (cart.estCashbackEarn > 0) ...[
                            const SizedBox(height: 8),
                            Align(
                              alignment: Alignment.centerLeft,
                              child: Text(
                                'Earn ₹${cart.estCashbackEarn.toStringAsFixed(2)} Tasty Cashback on delivery!',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xFF650D1C),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton.icon(
                      onPressed: _openWebCheckout,
                      icon: const Icon(Icons.shopping_bag_outlined),
                      label: Text(
                        'Proceed to Sign In & Checkout • ₹${cart.grandTotal.toStringAsFixed(2)}',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF4A0712),
                        foregroundColor: Colors.white,
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                  ],
                ),
        );
      },
    );
  }

  Widget _billRow(String label, double value,
      {bool bold = false, Color? color}) {
    final prefix = value < 0 ? '-₹' : '₹';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontWeight: bold ? FontWeight.w800 : FontWeight.w500,
              fontSize: bold ? 15 : 13,
              color: color ?? const Color(0xFF44403C),
            ),
          ),
          Text(
            '$prefix${value.abs().toStringAsFixed(2)}',
            style: TextStyle(
              fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
              fontSize: bold ? 16 : 13,
              color: color ?? const Color(0xFF292525),
            ),
          ),
        ],
      ),
    );
  }
}
