import 'package:flutter_test/flutter_test.dart';
import 'package:tasty_app/main.dart';

void main() {
  testWidgets('TastyApp renders navigation bar', (WidgetTester tester) async {
    await tester.pumpWidget(const TastyApp());
    expect(find.textContaining('Tasty'), findsWidgets);
    expect(find.text('Meals under ₹299'), findsOneWidget);
    expect(find.text('Explore'), findsOneWidget);
    expect(find.text('Cart'), findsOneWidget);
    expect(find.text('Orders'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });
}
