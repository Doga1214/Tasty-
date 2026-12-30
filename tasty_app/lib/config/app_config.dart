class AppConfig {
  static const String brandName = 'Tasty';
  static const String packageId = 'com.tasty.customer';

  /// Replaced with the deployed Cloud Run URL automatically after deployment.
  static String apiBaseUrl = const String.fromEnvironment(
    'TASTY_API_URL',
    defaultValue: 'https://tasty-app-987225304322.asia-southeast1.run.app',
  );

  static String get privacyPolicyUrl => '$apiBaseUrl/privacy-policy';
  static String get termsUrl => '$apiBaseUrl/terms';
  static String get refundPolicyUrl => '$apiBaseUrl/refund-policy';
  static String get deleteAccountUrl => '$apiBaseUrl/delete-account';
}
