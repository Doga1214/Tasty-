import 'package:flutter_test/flutter_test.dart';
import 'package:tasty_rider_app/main.dart';

void main() {
  testWidgets('TastyRiderApp renders navigation', (WidgetTester tester) async {
    await tester.pumpWidget(const TastyRiderApp());
    expect(find.text('TASTY RIDER'), findsOneWidget);
    expect(find.text('Jobs'), findsOneWidget);
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Earnings'), findsOneWidget);
  });
}
