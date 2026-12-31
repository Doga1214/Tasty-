import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';
import 'restaurant_menu_screen.dart';

class HomeScreen extends StatefulWidget {
  final CartController cart;
  final VoidCallback onOpenCart;

  const HomeScreen({
    super.key,
    required this.cart,
    required this.onOpenCart,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _searchDebounce;
  bool _loading = true;
  String? _error;
  bool _vegOnly = false;
  List<Restaurant> _restaurants = const [];
  List<Coupon> _coupons = const [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onSearchChanged(String _) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), _loadData);
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ApiService.fetchConfig(),
        ApiService.fetchRestaurants(
          query: _searchCtrl.text,
          vegOnly: _vegOnly,
        ),
        ApiService.fetchCoupons(),
      ]);
      if (!mounted) return;
      widget.cart.updateConfig(results[0] as PlatformConfig);
      setState(() {
        _restaurants = results[1] as List<Restaurant>;
        _coupons = results[2] as List<Coupon>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load restaurants. Pull down to retry.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F3EA),
      body: RefreshIndicator(
        color: const Color(0xFF4A0712),
        onRefresh: _loadData,
        child: CustomScrollView(
          slivers: [
            SliverAppBar(
              expandedHeight: 188,
              pinned: true,
              backgroundColor: const Color(0xFF4A0712),
              foregroundColor: Colors.white,
              flexibleSpace: FlexibleSpaceBar(
                background: Container(
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [Color(0xFF4A0712), Color(0xFF30040B)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                  ),
                  padding: const EdgeInsets.fromLTRB(16, 32, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            alignment: Alignment.center,
                            child: const Text(
                              'T',
                              style: TextStyle(
                                color: Color(0xFF4A0712),
                                fontWeight: FontWeight.w900,
                                fontSize: 20,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Tasty',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 22,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                Text(
                                  'Food • Faster • Near You',
                                  style: TextStyle(
                                    color: Color(0xFFF0D9A0),
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _searchCtrl,
                              onChanged: _onSearchChanged,
                              onSubmitted: (_) => _loadData(),
                              decoration: InputDecoration(
                                hintText: 'Search for food, restaurants, cuisines...',
                                hintStyle: const TextStyle(fontSize: 13),
                                prefixIcon: const Icon(Icons.search, size: 20),
                                filled: true,
                                fillColor: Colors.white,
                                contentPadding:
                                    const EdgeInsets.symmetric(vertical: 0),
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(14),
                                  borderSide: BorderSide.none,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          FilterChip(
                            selected: _vegOnly,
                            onSelected: (v) {
                              setState(() => _vegOnly = v);
                              _loadData();
                            },
                            label: const Text('Veg'),
                            selectedColor: const Color(0xFF4A0712),
                            checkmarkColor: Colors.white,
                            backgroundColor: Colors.white,
                            labelStyle: TextStyle(
                              color: _vegOnly
                                  ? Colors.white
                                  : const Color(0xFF292525),
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                            side: BorderSide.none,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
            if (_coupons.isNotEmpty)
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 76,
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                    scrollDirection: Axis.horizontal,
                    itemCount: _coupons.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (_, i) {
                      final c = _coupons[i];
                      return Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFFDBA74)),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF0D9A0),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                c.code,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 11,
                                  color: Color(0xFFC2410C),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              c.title,
                              style: const TextStyle(
                                fontSize: 12,
                                color: Color(0xFF44403C),
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              sliver: _loading
                  ? const SliverFillRemaining(
                      child: Center(
                        child: CircularProgressIndicator(
                          color: Color(0xFF4A0712),
                        ),
                      ),
                    )
                  : _error != null
                      ? SliverFillRemaining(
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  _error!,
                                  style:
                                      const TextStyle(color: Color(0xFF57534E)),
                                ),
                                const SizedBox(height: 12),
                                ElevatedButton(
                                  onPressed: _loadData,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: const Color(0xFF4A0712),
                                    foregroundColor: Colors.white,
                                  ),
                                  child: const Text('Retry'),
                                ),
                              ],
                            ),
                          ),
                        )
                      : _restaurants.isEmpty
                          ? const SliverFillRemaining(
                              child: Center(
                                child: Text(
                                  'No restaurants found yet.\nAdd restaurants in the Tasty Admin Panel.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(color: Color(0xFF89817E)),
                                ),
                              ),
                            )
                          : SliverList.separated(
                              itemCount: _restaurants.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 14),
                              itemBuilder: (context, index) {
                                final r = _restaurants[index];
                                return _RestaurantCard(
                                  restaurant: r,
                                  onTap: () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => RestaurantMenuScreen(
                                          restaurant: r,
                                          cart: widget.cart,
                                          onOpenCart: widget.onOpenCart,
                                        ),
                                      ),
                                    );
                                  },
                                );
                              },
                            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RestaurantCard extends StatelessWidget {
  final Restaurant restaurant;
  final VoidCallback onTap;

  const _RestaurantCard({required this.restaurant, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFE9E1D8)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                height: 156,
                width: double.infinity,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (restaurant.imageUrl.isNotEmpty)
                      Image.network(
                        restaurant.imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => _placeholder(),
                      )
                    else
                      _placeholder(),
                    Positioned(
                      top: 10,
                      left: 10,
                      child: Wrap(
                        spacing: 6,
                        children: [
                          if (restaurant.isSponsored)
                            _badge('Sponsored', const Color(0xFFD97706)),
                          if (restaurant.isVegOnly)
                            _badge('Pure Veg', const Color(0xFF4A0712)),
                          if (restaurant.isFeatured && !restaurant.isSponsored)
                            _badge('Featured', const Color(0xFF292525)),
                        ],
                      ),
                    ),
                    Positioned(
                      bottom: 10,
                      right: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.95),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          '${restaurant.deliveryTimeMins} mins',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF292525),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            restaurant.name,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF292525),
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFF4A0712),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.star,
                                  size: 13, color: Colors.white),
                              const SizedBox(width: 2),
                              Text(
                                restaurant.rating.toStringAsFixed(1),
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      restaurant.cuisine,
                      style: const TextStyle(
                        fontSize: 13,
                        color: Color(0xFF57534E),
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '${restaurant.city}  •  ₹${restaurant.deliveryFee.toStringAsFixed(0)} delivery  •  Min ₹${restaurant.minOrder.toStringAsFixed(0)}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFF89817E),
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _badge(String text, Color bg) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 11,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }

  Widget _placeholder() {
    return Container(
      color: const Color(0xFFF0D9A0),
      alignment: Alignment.center,
      child: Text(
        restaurant.name.isNotEmpty ? restaurant.name[0] : 'T',
        style: const TextStyle(
          fontSize: 42,
          fontWeight: FontWeight.w900,
          color: Color(0xFF4A0712),
        ),
      ),
    );
  }
}
