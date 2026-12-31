class Restaurant {
  final String id;
  final String name;
  final String cuisine;
  final String city;
  final String address;
  final String imageUrl;
  final double rating;
  final int reviewCount;
  final int deliveryTimeMins;
  final double deliveryFee;
  final double minOrder;
  final bool isVegOnly;
  final bool isOpen;
  final bool isFeatured;
  final bool isSponsored;
  final String sponsoredLabel;
  final String fssaiNumber;

  const Restaurant({
    required this.id,
    required this.name,
    required this.cuisine,
    required this.city,
    required this.address,
    required this.imageUrl,
    required this.rating,
    required this.reviewCount,
    required this.deliveryTimeMins,
    required this.deliveryFee,
    required this.minOrder,
    required this.isVegOnly,
    required this.isOpen,
    required this.isFeatured,
    this.isSponsored = false,
    this.sponsoredLabel = '',
    required this.fssaiNumber,
  });

  factory Restaurant.fromJson(Map<String, dynamic> json) {
    return Restaurant(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? 'Restaurant').toString(),
      cuisine: (json['cuisine'] ?? '').toString(),
      city: (json['city'] ?? '').toString(),
      address: (json['address'] ?? '').toString(),
      imageUrl: (json['imageUrl'] ?? '').toString(),
      rating: (json['rating'] is num) ? (json['rating'] as num).toDouble() : 4.5,
      reviewCount: (json['reviewCount'] is num) ? (json['reviewCount'] as num).toInt() : 0,
      deliveryTimeMins: (json['deliveryTimeMins'] is num)
          ? (json['deliveryTimeMins'] as num).toInt()
          : 30,
      deliveryFee:
          (json['deliveryFee'] is num) ? (json['deliveryFee'] as num).toDouble() : 29,
      minOrder: (json['minOrder'] is num) ? (json['minOrder'] as num).toDouble() : 99,
      isVegOnly: json['isVegOnly'] == true,
      isOpen: json['isOpen'] != false,
      isFeatured: json['isFeatured'] == true,
      isSponsored: json['isSponsored'] == true,
      sponsoredLabel: (json['sponsoredLabel'] ?? '').toString(),
      fssaiNumber: (json['fssaiNumber'] ?? '').toString(),
    );
  }
}

class MenuItem {
  final String id;
  final String restaurantId;
  final String name;
  final String description;
  final String category;
  final double price;
  final String imageUrl;
  final bool isVeg;
  final bool isAvailable;
  final bool isBestseller;

  const MenuItem({
    required this.id,
    required this.restaurantId,
    required this.name,
    required this.description,
    required this.category,
    required this.price,
    required this.imageUrl,
    required this.isVeg,
    required this.isAvailable,
    required this.isBestseller,
  });

  factory MenuItem.fromJson(Map<String, dynamic> json) {
    return MenuItem(
      id: (json['id'] ?? '').toString(),
      restaurantId: (json['restaurantId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      category: (json['category'] ?? 'Recommended').toString(),
      price: (json['price'] is num) ? (json['price'] as num).toDouble() : 0,
      imageUrl: (json['imageUrl'] ?? '').toString(),
      isVeg: json['isVeg'] != false,
      isAvailable: json['isAvailable'] != false,
      isBestseller: json['isBestseller'] == true,
    );
  }
}

class DealItem {
  final String id;
  final String restaurantId;
  final String restaurantName;
  final double restaurantRating;
  final int deliveryTimeMins;
  final double deliveryFee;
  final String name;
  final String description;
  final String category;
  final double price;
  final double originalPrice;
  final int discountPct;
  final String imageUrl;
  final bool isVeg;
  final bool isBestseller;

  const DealItem({
    required this.id,
    required this.restaurantId,
    required this.restaurantName,
    required this.restaurantRating,
    required this.deliveryTimeMins,
    required this.deliveryFee,
    required this.name,
    required this.description,
    required this.category,
    required this.price,
    required this.originalPrice,
    required this.discountPct,
    required this.imageUrl,
    required this.isVeg,
    required this.isBestseller,
  });

  factory DealItem.fromJson(Map<String, dynamic> json) {
    return DealItem(
      id: (json['id'] ?? '').toString(),
      restaurantId: (json['restaurantId'] ?? '').toString(),
      restaurantName: (json['restaurantName'] ?? 'Kitchen').toString(),
      restaurantRating: (json['restaurantRating'] is num)
          ? (json['restaurantRating'] as num).toDouble()
          : 4.5,
      deliveryTimeMins: (json['deliveryTimeMins'] is num)
          ? (json['deliveryTimeMins'] as num).toInt()
          : 30,
      deliveryFee: (json['deliveryFee'] is num)
          ? (json['deliveryFee'] as num).toDouble()
          : 29,
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      category: (json['category'] ?? 'Recommended').toString(),
      price: (json['price'] is num) ? (json['price'] as num).toDouble() : 0,
      originalPrice: (json['originalPrice'] is num)
          ? (json['originalPrice'] as num).toDouble()
          : 0,
      discountPct: (json['discountPct'] is num)
          ? (json['discountPct'] as num).toInt()
          : 0,
      imageUrl: (json['imageUrl'] ?? '').toString(),
      isVeg: json['isVeg'] != false,
      isBestseller: json['isBestseller'] == true,
    );
  }

  MenuItem toMenuItem() => MenuItem(
        id: id,
        restaurantId: restaurantId,
        name: name,
        description: description,
        category: category,
        price: price,
        imageUrl: imageUrl,
        isVeg: isVeg,
        isAvailable: true,
        isBestseller: isBestseller,
      );

  Restaurant toRestaurantStub() => Restaurant(
        id: restaurantId,
        name: restaurantName,
        cuisine: category,
        city: 'Chakdaha',
        address: '',
        imageUrl: imageUrl,
        rating: restaurantRating,
        reviewCount: 0,
        deliveryTimeMins: deliveryTimeMins,
        deliveryFee: deliveryFee,
        minOrder: 99,
        isVegOnly: isVeg,
        isOpen: true,
        isFeatured: isBestseller,
        fssaiNumber: '',
      );
}

class BannerItem {
  final String id;
  final String title;
  final String subtitle;
  final String badge;
  final String imageUrl;

  const BannerItem({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.badge,
    required this.imageUrl,
  });

  factory BannerItem.fromJson(Map<String, dynamic> json) {
    return BannerItem(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      subtitle: (json['subtitle'] ?? '').toString(),
      badge: (json['badge'] ?? '').toString(),
      imageUrl: (json['imageUrl'] ?? '').toString(),
    );
  }
}

class Coupon {
  final String id;
  final String code;
  final String title;
  final String discountType;
  final double discountValue;
  final double minOrder;
  final double maxDiscount;

  const Coupon({
    required this.id,
    required this.code,
    required this.title,
    required this.discountType,
    required this.discountValue,
    required this.minOrder,
    required this.maxDiscount,
  });

  factory Coupon.fromJson(Map<String, dynamic> json) {
    return Coupon(
      id: (json['id'] ?? '').toString(),
      code: (json['code'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      discountType: (json['discountType'] ?? 'flat').toString(),
      discountValue:
          (json['discountValue'] is num) ? (json['discountValue'] as num).toDouble() : 0,
      minOrder: (json['minOrder'] is num) ? (json['minOrder'] as num).toDouble() : 0,
      maxDiscount:
          (json['maxDiscount'] is num) ? (json['maxDiscount'] as num).toDouble() : 0,
    );
  }
}

class PlatformConfig {
  final String brandName;
  final String launchCity;
  final double maxDeliveryRadiusKm;
  final double ratePerKmBelowThreshold;
  final double freeDeliveryMinOrder;
  final double freeDeliveryKm;
  final double ratePerKmAfterFreeKm;
  final double minOrder0To5Km;
  final double minOrder5To10Km;
  final double minOrder10To18Km;
  final double cashbackPct;
  final double maxCashbackPerOrder;
  final double platformFee;
  final double baseDeliveryFee;
  final double gstFoodPct;
  final bool razorpayConfigured;
  final String supportEmail;
  final String supportPhone;
  final String grievanceOfficerName;
  final String grievanceOfficerEmail;
  final String grievanceOfficerPhone;
  final String companyLegalName;
  final String fssaiCentralLicense;
  final String gstin;

  const PlatformConfig({
    required this.brandName,
    required this.launchCity,
    required this.maxDeliveryRadiusKm,
    required this.ratePerKmBelowThreshold,
    required this.freeDeliveryMinOrder,
    required this.freeDeliveryKm,
    required this.ratePerKmAfterFreeKm,
    required this.minOrder0To5Km,
    required this.minOrder5To10Km,
    required this.minOrder10To18Km,
    required this.cashbackPct,
    required this.maxCashbackPerOrder,
    required this.platformFee,
    required this.baseDeliveryFee,
    required this.gstFoodPct,
    required this.razorpayConfigured,
    required this.supportEmail,
    required this.supportPhone,
    required this.grievanceOfficerName,
    required this.grievanceOfficerEmail,
    required this.grievanceOfficerPhone,
    required this.companyLegalName,
    required this.fssaiCentralLicense,
    required this.gstin,
  });

  factory PlatformConfig.defaults() {
    return const PlatformConfig(
      brandName: 'Tasty',
      launchCity: 'Chakdaha',
      maxDeliveryRadiusKm: 18,
      ratePerKmBelowThreshold: 5,
      freeDeliveryMinOrder: 399,
      freeDeliveryKm: 5,
      ratePerKmAfterFreeKm: 4,
      minOrder0To5Km: 99,
      minOrder5To10Km: 249,
      minOrder10To18Km: 499,
      cashbackPct: 5,
      maxCashbackPerOrder: 30,
      platformFee: 8,
      baseDeliveryFee: 25,
      gstFoodPct: 5,
      razorpayConfigured: false,
      supportEmail: 'support@tastyapp.in',
      supportPhone: '+91-9876543210',
      grievanceOfficerName: 'Grievance Officer',
      grievanceOfficerEmail: 'support@tastyapp.in',
      grievanceOfficerPhone: '+91-9876543210',
      companyLegalName: 'Tasty Foods Private Limited',
      fssaiCentralLicense: 'Pending',
      gstin: 'Pending',
    );
  }

  factory PlatformConfig.fromJson(Map<String, dynamic> json) {
    double numOr(String k, double fallback) =>
        (json[k] is num) ? (json[k] as num).toDouble() : fallback;
    return PlatformConfig(
      brandName: (json['brandName'] ?? 'Tasty').toString(),
      launchCity: (json['launchCity'] ?? 'Chakdaha').toString(),
      maxDeliveryRadiusKm: numOr('maxDeliveryRadiusKm', 18),
      ratePerKmBelowThreshold: numOr('ratePerKmBelowThreshold', 5),
      freeDeliveryMinOrder: numOr('freeDeliveryMinOrder', 399),
      freeDeliveryKm: numOr('freeDeliveryKm', 5),
      ratePerKmAfterFreeKm: numOr('ratePerKmAfterFreeKm', 4),
      minOrder0To5Km: numOr('minOrder0To5Km', 99),
      minOrder5To10Km: numOr('minOrder5To10Km', 249),
      minOrder10To18Km: numOr('minOrder10To18Km', 499),
      cashbackPct: numOr('cashbackPct', 5),
      maxCashbackPerOrder: numOr('maxCashbackPerOrder', 30),
      platformFee: numOr('platformFee', 8),
      baseDeliveryFee: numOr('baseDeliveryFee', 25),
      gstFoodPct: numOr('gstFoodPct', 5),
      razorpayConfigured: json['razorpayConfigured'] == true,
      supportEmail: (json['supportEmail'] ?? '').toString(),
      supportPhone: (json['supportPhone'] ?? '').toString(),
      grievanceOfficerName: (json['grievanceOfficerName'] ?? '').toString(),
      grievanceOfficerEmail: (json['grievanceOfficerEmail'] ?? '').toString(),
      grievanceOfficerPhone: (json['grievanceOfficerPhone'] ?? '').toString(),
      companyLegalName: (json['companyLegalName'] ?? 'Tasty Foods').toString(),
      fssaiCentralLicense: (json['fssaiCentralLicense'] ?? 'Pending').toString(),
      gstin: (json['gstin'] ?? 'Pending').toString(),
    );
  }
}

class CartLine {
  final MenuItem item;
  int quantity;

  CartLine({required this.item, this.quantity = 1});
}
