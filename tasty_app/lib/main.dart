import 'package:material_ui/material_ui.dart';
import 'screens/cart_screen.dart';
import 'screens/home_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/profile_screen.dart';
import 'state/cart_controller.dart';
import 'theme/tasty_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const TastyApp());
}

class TastyApp extends StatefulWidget {
  const TastyApp({super.key});

  @override
  State<TastyApp> createState() => _TastyAppState();
}

class _TastyAppState extends State<TastyApp> {
  final CartController _cart = CartController();
  int _tabIndex = 0;

  @override
  void dispose() {
    _cart.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Tasty',
      debugShowCheckedModeBanner: false,
      theme: buildTastyLuxuryTheme(),
      home: ListenableBuilder(
        listenable: _cart,
        builder: (context, _) {
          final screens = [
            HomeScreen(
              cart: _cart,
              onOpenCart: () => setState(() => _tabIndex = 1),
            ),
            CartScreen(cart: _cart),
            OrdersScreen(cart: _cart),
            ProfileScreen(cart: _cart),
          ];
          return Scaffold(
            backgroundColor: TastyColors.warmIvory,
            body: IndexedStack(index: _tabIndex, children: screens),
            bottomNavigationBar: DecoratedBox(
              decoration: const BoxDecoration(
                color: TastyColors.white,
                border: Border(
                  top: BorderSide(color: TastyColors.champagneGold, width: 1),
                ),
              ),
              child: NavigationBar(
                selectedIndex: _tabIndex,
                onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
                destinations: [
                  const NavigationDestination(
                    icon: Icon(Icons.storefront_outlined),
                    selectedIcon: Icon(Icons.storefront),
                    label: 'Explore',
                  ),
                  NavigationDestination(
                    icon: Badge(
                      isLabelVisible: _cart.totalCount > 0,
                      backgroundColor: TastyColors.coralOrange,
                      textColor: TastyColors.white,
                      label: Text('${_cart.totalCount}'),
                      child: const Icon(Icons.shopping_bag_outlined),
                    ),
                    selectedIcon: Badge(
                      isLabelVisible: _cart.totalCount > 0,
                      backgroundColor: TastyColors.coralOrange,
                      textColor: TastyColors.white,
                      label: Text('${_cart.totalCount}'),
                      child: const Icon(Icons.shopping_bag),
                    ),
                    label: 'Cart',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.receipt_long_outlined),
                    selectedIcon: Icon(Icons.receipt_long),
                    label: 'Orders',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.person_outline),
                    selectedIcon: Icon(Icons.person),
                    label: 'Profile',
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
