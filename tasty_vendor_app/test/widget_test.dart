import 'package:flutter_test/flutter_test.dart';
import 'package:tasty_vendor_app/main.dart';

void main() {
  testWidgets('TastyVendorApp renders navigation', (WidgetTester tester) async {
    await tester.pumpWidget(const TastyVendorApp());
    expect(find.text('TASTY VENDOR'), findsOneWidget);
    expect(find.text('Orders'), findsOneWidget);
    expect(find.text('Kitchens'), findsOneWidget);
    expect(find.text('Payouts'), findsOneWidget);
  });
}
