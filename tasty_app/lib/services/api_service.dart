import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/models.dart';

class ApiService {
  static Future<PlatformConfig> fetchConfig() async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/config');
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      return PlatformConfig.defaults();
    }
    return PlatformConfig.fromJson(jsonDecode(res.body) as Map<String, dynamic>);
  }

  static Future<List<Restaurant>> fetchRestaurants({
    String query = '',
    bool vegOnly = false,
  }) async {
    final params = <String, String>{};
    if (query.trim().isNotEmpty) params['q'] = query.trim();
    if (vegOnly) params['vegOnly'] = 'true';

    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/catalog/restaurants')
        .replace(queryParameters: params.isEmpty ? null : params);
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      throw Exception('Unable to load restaurants (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['restaurants'] as List<dynamic>? ?? []);
    return list
        .map((e) => Restaurant.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<List<MenuItem>> fetchMenu(String restaurantId) async {
    final uri =
        Uri.parse('${AppConfig.apiBaseUrl}/api/catalog/restaurants/$restaurantId');
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      throw Exception('Unable to load menu (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['menuItems'] as List<dynamic>? ?? []);
    return list
        .map((e) => MenuItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<List<Coupon>> fetchCoupons() async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/catalog/coupons');
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      return const [];
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['coupons'] as List<dynamic>? ?? []);
    return list
        .map((e) => Coupon.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<List<DealItem>> fetchDeals({
    int maxPrice = 299,
    bool vegOnly = false,
    String query = '',
  }) async {
    final params = <String, String>{'maxPrice': '$maxPrice'};
    if (vegOnly) params['vegOnly'] = 'true';
    if (query.trim().isNotEmpty) params['q'] = query.trim();
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/catalog/deals')
        .replace(queryParameters: params);
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) return const [];
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['deals'] as List<dynamic>? ?? []);
    return list
        .map((e) => DealItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<List<BannerItem>> fetchBanners() async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/catalog/banners');
    final res = await http.get(uri).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) return const [];
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['banners'] as List<dynamic>? ?? []);
    return list
        .map((e) => BannerItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<List<Map<String, dynamic>>> fetchMyOrders(String idToken) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/orders/mine');
    final res = await http
        .get(uri, headers: {'Authorization': 'Bearer $idToken'})
        .timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      throw Exception('Unable to load orders (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final list = (data['orders'] as List<dynamic>? ?? []);
    return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  static Future<Map<String, dynamic>> fetchOrderTracking(
    String orderId,
    String idToken,
  ) async {
    final uri =
        Uri.parse('${AppConfig.apiBaseUrl}/api/orders/$orderId/tracking');
    final res = await http
        .get(uri, headers: {'Authorization': 'Bearer $idToken'})
        .timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      throw Exception('Unable to load tracking (${res.statusCode})');
    }
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  static Future<Map<String, dynamic>> fetchQuote({
    required double subtotal,
    required double distanceKm,
    double discountAmount = 0,
  }) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/orders/quote');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'subtotal': subtotal,
            'discountAmount': discountAmount,
            'distanceKm': distanceKm,
          }),
        )
        .timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) {
      throw Exception('Unable to fetch delivery quote (${res.statusCode})');
    }
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  static Future<Map<String, dynamic>> cancelOrder(
    String orderId,
    String idToken,
  ) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/orders/$orderId/cancel');
    final res = await http
        .post(uri, headers: {'Authorization': 'Bearer $idToken'})
        .timeout(const Duration(seconds: 12));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(body['error']?.toString() ?? 'Unable to cancel order');
    }
    return body;
  }

  static Future<Map<String, dynamic>> sendWhatsAppOtp(String phone) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/auth/whatsapp/send-otp');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone}),
        )
        .timeout(const Duration(seconds: 12));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(body['error']?.toString() ?? 'Unable to send WhatsApp OTP');
    }
    return body;
  }

  static Future<Map<String, dynamic>> verifyWhatsAppOtp({
    required String phone,
    required String otp,
  }) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/auth/whatsapp/verify-otp');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone, 'otp': otp}),
        )
        .timeout(const Duration(seconds: 12));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(body['error']?.toString() ?? 'Invalid WhatsApp OTP');
    }
    return body;
  }

  static Future<Map<String, dynamic>> sendEmailOtp(String email) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/auth/email/send-otp');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'email': email}),
        )
        .timeout(const Duration(seconds: 12));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(body['error']?.toString() ?? 'Unable to send email OTP');
    }
    return body;
  }

  static Future<Map<String, dynamic>> verifyEmailOtp({
    required String email,
    required String otp,
  }) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/auth/email/verify-otp');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'email': email, 'otp': otp}),
        )
        .timeout(const Duration(seconds: 12));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(body['error']?.toString() ?? 'Invalid email OTP');
    }
    return body;
  }
}
