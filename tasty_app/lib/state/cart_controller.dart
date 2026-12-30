import 'package:flutter/foundation.dart';
import '../models/models.dart';

class CartController extends ChangeNotifier {
  Restaurant? restaurant;
  final Map<String, CartLine> _items = {};
  Coupon? appliedCoupon;
  PlatformConfig config = PlatformConfig.defaults();
  double distanceKm = 4.0;

  List<CartLine> get lines => _items.values.toList();
  bool get isEmpty => _items.isEmpty;

  int get totalCount =>
      _items.values.fold(0, (sum, line) => sum + line.quantity);

  int quantityOf(String itemId) => _items[itemId]?.quantity ?? 0;

  double get subtotal => _items.values.fold(
        0,
        (sum, line) => sum + (line.item.price * line.quantity),
      );

  double get discount {
    final c = appliedCoupon;
    if (c == null || subtotal < c.minOrder) return 0;
    double raw = c.discountType == 'percent'
        ? (subtotal * c.discountValue) / 100
        : c.discountValue;
    if (c.maxDiscount > 0 && raw > c.maxDiscount) {
      raw = c.maxDiscount;
    }
    return raw.clamp(0, subtotal);
  }

  double get taxableFood => (subtotal - discount).clamp(0, double.infinity);

  bool get isWithinServiceRadius => distanceKm <= config.maxDeliveryRadiusKm;

  double get minOrderRequired {
    if (distanceKm <= 5) return config.minOrder0To5Km;
    if (distanceKm <= 10) return config.minOrder5To10Km;
    return config.minOrder10To18Km;
  }

  bool get meetsMinOrder => taxableFood >= minOrderRequired;

  double get estCashbackEarn {
    final raw = (taxableFood * config.cashbackPct) / 100;
    return double.parse(
      raw.clamp(0, config.maxCashbackPerOrder).toStringAsFixed(2),
    );
  }

  double get deliveryFee {
    if (_items.isEmpty || !isWithinServiceRadius) return 0;
    if (taxableFood >= config.freeDeliveryMinOrder) {
      final billableKm =
          (distanceKm - config.freeDeliveryKm).clamp(0, double.infinity);
      return double.parse(
        (billableKm * config.ratePerKmAfterFreeKm).toStringAsFixed(2),
      );
    }
    return double.parse(
      (distanceKm * config.ratePerKmBelowThreshold).toStringAsFixed(2),
    );
  }

  String get deliveryRuleLabel {
    if (!isWithinServiceRadius) {
      return 'Outside ${config.maxDeliveryRadiusKm.toStringAsFixed(0)} km zone';
    }
    if (taxableFood >= config.freeDeliveryMinOrder) {
      final billableKm =
          (distanceKm - config.freeDeliveryKm).clamp(0, double.infinity);
      return billableKm == 0
          ? 'FREE (₹${config.freeDeliveryMinOrder.toStringAsFixed(0)}+ within ${config.freeDeliveryKm.toStringAsFixed(0)} km)'
          : '${config.freeDeliveryKm.toStringAsFixed(0)} km FREE + ₹${config.ratePerKmAfterFreeKm.toStringAsFixed(0)}/km';
    }
    return '₹${config.ratePerKmBelowThreshold.toStringAsFixed(0)}/km (${distanceKm.toStringAsFixed(1)} km)';
  }

  double get platformFee => _items.isEmpty ? 0 : config.platformFee;

  double get gstAmount {
    return double.parse(
      ((taxableFood * config.gstFoodPct) / 100).toStringAsFixed(2),
    );
  }

  double get grandTotal => double.parse(
        (taxableFood + deliveryFee + platformFee + gstAmount).toStringAsFixed(2),
      );

  void setDistanceKm(double km) {
    distanceKm = km.clamp(0.5, config.maxDeliveryRadiusKm);
    notifyListeners();
  }

  void updateConfig(PlatformConfig cfg) {
    config = cfg;
    notifyListeners();
  }

  /// Returns true if the previous restaurant cart was replaced.
  bool addItem(Restaurant rest, MenuItem item) {
    var replaced = false;
    if (restaurant != null && restaurant!.id != rest.id && _items.isNotEmpty) {
      _items.clear();
      appliedCoupon = null;
      replaced = true;
    }
    restaurant = rest;
    final existing = _items[item.id];
    if (existing != null) {
      existing.quantity += 1;
    } else {
      _items[item.id] = CartLine(item: item, quantity: 1);
    }
    notifyListeners();
    return replaced;
  }

  void decrementItem(String itemId) {
    final existing = _items[itemId];
    if (existing == null) return;
    if (existing.quantity <= 1) {
      _items.remove(itemId);
    } else {
      existing.quantity -= 1;
    }
    if (_items.isEmpty) {
      restaurant = null;
      appliedCoupon = null;
    }
    notifyListeners();
  }

  void applyCoupon(Coupon? coupon) {
    appliedCoupon = coupon;
    notifyListeners();
  }

  void clear() {
    _items.clear();
    restaurant = null;
    appliedCoupon = null;
    notifyListeners();
  }
}
