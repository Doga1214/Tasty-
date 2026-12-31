import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';
import '../theme/tasty_theme.dart';
import 'restaurant_menu_screen.dart';
import 'whatsapp_login_screen.dart';

class _CategorySpec {
  final String id;
  final String label;
  final String query;
  final String imageUrl;

  const _CategorySpec({
    required this.id,
    required this.label,
    required this.query,
    required this.imageUrl,
  });
}

const List<_CategorySpec> _kHomeCategories = [
  _CategorySpec(
    id: 'all',
    label: 'All',
    query: '',
    imageUrl: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'rolls',
    label: 'Rolls',
    query: 'roll',
    imageUrl: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'snacks',
    label: 'Snacks',
    query: 'snack',
    imageUrl: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'momo',
    label: 'Momo',
    query: 'momo',
    imageUrl: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'biryani',
    label: 'Biryani',
    query: 'biryani',
    imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'pizza',
    label: 'Pizza',
    query: 'pizza',
    imageUrl: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'burger',
    label: 'Burgers',
    query: 'burger',
    imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=240&q=80',
  ),
  _CategorySpec(
    id: 'chinese',
    label: 'Chinese',
    query: 'chicken',
    imageUrl: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=240&q=80',
  ),
];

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
  final PageController _bannerCtrl = PageController();
  Timer? _searchDebounce;
  Timer? _bannerTimer;
  int _bannerIndex = 0;

  bool _loading = true;
  String? _error;
  bool _vegOnly = false;
  String _selectedCat = '';
  bool _showAllDeals = false;

  List<Restaurant> _restaurants = const [];
  List<DealItem> _deals = const [];
  List<BannerItem> _banners = const [];
  List<Coupon> _coupons = const [];

  @override
  void initState() {
    super.initState();
    _loadData();
    _bannerTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      final count = _effectiveBanners.length;
      if (count <= 1 || !_bannerCtrl.hasClients) return;
      final next = (_bannerIndex + 1) % count;
      _bannerCtrl.animateToPage(
        next,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOutCubic,
      );
    });
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _bannerTimer?.cancel();
    _searchCtrl.dispose();
    _bannerCtrl.dispose();
    super.dispose();
  }

  List<BannerItem> get _effectiveBanners {
    if (_banners.isNotEmpty) return _banners;
    return [
      BannerItem(
        id: 'default-1',
        badge: 'CHAKDAHA LAUNCH OFFER',
        title: '5 KM FREE\nDELIVERY',
        subtitle:
            'On orders ₹${widget.cart.config.freeDeliveryMinOrder.toStringAsFixed(0)}+ • Plus ${widget.cart.config.cashbackPct.toStringAsFixed(0)}% Cashback',
        imageUrl:
            'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=700&q=80',
      ),
      BannerItem(
        id: 'default-2',
        badge: '0% COMMISSION KITCHENS',
        title: 'MEALS UNDER\n₹299',
        subtitle: 'Fresh local favorites across 18 km zone',
        imageUrl:
            'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=700&q=80',
      ),
    ];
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
    final effectiveQuery = _searchCtrl.text.trim().isNotEmpty
        ? _searchCtrl.text.trim()
        : _selectedCat;
    try {
      final results = await Future.wait([
        ApiService.fetchConfig(),
        ApiService.fetchRestaurants(query: effectiveQuery, vegOnly: _vegOnly),
        ApiService.fetchDeals(maxPrice: 299, vegOnly: _vegOnly, query: effectiveQuery),
        ApiService.fetchBanners(),
        ApiService.fetchCoupons(),
      ]);
      if (!mounted) return;
      widget.cart.updateConfig(results[0] as PlatformConfig);
      setState(() {
        _restaurants = results[1] as List<Restaurant>;
        _deals = results[2] as List<DealItem>;
        _banners = results[3] as List<BannerItem>;
        _coupons = results[4] as List<Coupon>;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load menu right now. Pull down to retry.';
        _loading = false;
      });
    }
  }

  double? _minPriceForCategory(String query) {
    if (_deals.isEmpty) return null;
    final matches = query.isEmpty
        ? _deals
        : _deals.where((d) =>
            d.name.toLowerCase().contains(query) ||
            d.category.toLowerCase().contains(query));
    if (matches.isEmpty) return null;
    return matches.map((d) => d.price).reduce((a, b) => a < b ? a : b);
  }

  @override
  Widget build(BuildContext context) {
    final banners = _effectiveBanners;
    final cfg = widget.cart.config;

    return Scaffold(
      backgroundColor: TastyColors.canvas,
      body: RefreshIndicator(
        color: TastyColors.primaryOrange,
        onRefresh: _loadData,
        child: CustomScrollView(
          slivers: [
            // Compact Curved Coral Orange Header + Location + Search/VEG + Banner Carousel
            SliverToBoxAdapter(
              child: Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [TastyColors.primaryOrange, TastyColors.orangeDeep],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.only(
                    bottomLeft: Radius.circular(26),
                    bottomRight: Radius.circular(26),
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Color(0x28FC8019),
                      blurRadius: 18,
                      offset: Offset(0, 6),
                    ),
                  ],
                ),
                child: SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    child: Column(
                      children: [
                        // Row 1: Compact Location selector + Account/Login button
                        Row(
                          children: [
                            Container(
                              width: 36,
                              height: 36,
                              decoration: const BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.near_me_rounded,
                                color: TastyColors.primaryOrange,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          '${cfg.launchCity} • Station Road',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w800,
                                            fontSize: 15.5,
                                          ),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      const SizedBox(width: 2),
                                      const Icon(
                                        Icons.keyboard_arrow_down_rounded,
                                        color: Colors.white,
                                        size: 20,
                                      ),
                                    ],
                                  ),
                                  Text(
                                    'Tasty • ${cfg.maxDeliveryRadiusKm.toStringAsFixed(0)} km delivery zone',
                                    style: const TextStyle(
                                      color: Color(0xFFFFEEDD),
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            InkWell(
                              borderRadius: BorderRadius.circular(20),
                              onTap: () {
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => WhatsAppLoginScreen(
                                      brandName: cfg.brandName,
                                      launchCity: cfg.launchCity,
                                    ),
                                  ),
                                );
                              },
                              child: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.2),
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.45),
                                    width: 1.2,
                                  ),
                                ),
                                child: const Icon(
                                  Icons.person_outline_rounded,
                                  color: Colors.white,
                                  size: 21,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),

                        // Row 2: Pill Search Bar + VEG Toggle Switch Pill
                        Row(
                          children: [
                            Expanded(
                              child: SizedBox(
                                height: 44,
                                child: TextField(
                                  controller: _searchCtrl,
                                  onChanged: _onSearchChanged,
                                  onSubmitted: (_) => _loadData(),
                                  decoration: InputDecoration(
                                    hintText: 'Search for "biryani"',
                                    hintStyle: const TextStyle(
                                      fontSize: 13.5,
                                      color: TastyColors.mutedGrey,
                                    ),
                                    prefixIcon: const Icon(
                                      Icons.search_rounded,
                                      color: TastyColors.primaryOrange,
                                      size: 21,
                                    ),
                                    filled: true,
                                    fillColor: Colors.white,
                                    contentPadding: const EdgeInsets.symmetric(vertical: 0),
                                    border: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(24),
                                      borderSide: BorderSide.none,
                                    ),
                                    enabledBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(24),
                                      borderSide: BorderSide.none,
                                    ),
                                    focusedBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(24),
                                      borderSide: const BorderSide(
                                        color: TastyColors.white,
                                        width: 1.5,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 9),
                            InkWell(
                              borderRadius: BorderRadius.circular(16),
                              onTap: () {
                                setState(() => _vegOnly = !_vegOnly);
                                _loadData();
                              },
                              child: Container(
                                height: 44,
                                padding: const EdgeInsets.symmetric(horizontal: 9),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(
                                    color: _vegOnly
                                        ? TastyColors.vegGreen
                                        : Colors.white,
                                    width: _vegOnly ? 1.8 : 1,
                                  ),
                                ),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          Icons.eco_rounded,
                                          size: 11,
                                          color: _vegOnly
                                              ? TastyColors.vegGreen
                                              : TastyColors.mutedGrey,
                                        ),
                                        const SizedBox(width: 2),
                                        Text(
                                          'VEG',
                                          style: TextStyle(
                                            fontSize: 9.5,
                                            fontWeight: FontWeight.w900,
                                            color: _vegOnly
                                                ? TastyColors.vegGreen
                                                : TastyColors.ink,
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 3),
                                    AnimatedContainer(
                                      duration: const Duration(milliseconds: 180),
                                      width: 30,
                                      height: 15,
                                      padding: const EdgeInsets.all(2),
                                      decoration: BoxDecoration(
                                        color: _vegOnly
                                            ? TastyColors.vegGreen
                                            : const Color(0xFFD5D8DE),
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      alignment: _vegOnly
                                          ? Alignment.centerRight
                                          : Alignment.centerLeft,
                                      child: Container(
                                        width: 11,
                                        height: 11,
                                        decoration: const BoxDecoration(
                                          color: Colors.white,
                                          shape: BoxShape.circle,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),

                        // Row 3: Promotional Banner Carousel
                        SizedBox(
                          height: 164,
                          child: PageView.builder(
                            controller: _bannerCtrl,
                            onPageChanged: (i) => setState(() => _bannerIndex = i),
                            itemCount: banners.length,
                            itemBuilder: (_, idx) {
                              final b = banners[idx];
                              return _HeroPromoBanner(banner: b);
                            },
                          ),
                        ),
                        const SizedBox(height: 9),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(banners.length, (idx) {
                            final active = idx == _bannerIndex;
                            return AnimatedContainer(
                              duration: const Duration(milliseconds: 220),
                              margin: const EdgeInsets.symmetric(horizontal: 3),
                              width: active ? 20 : 6,
                              height: 6,
                              decoration: BoxDecoration(
                                color: active ? Colors.white : Colors.white54,
                                borderRadius: BorderRadius.circular(6),
                              ),
                            );
                          }),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

            // Category Cards with overlapping "FROM ₹..." Coral Orange pills
            SliverToBoxAdapter(
              child: SizedBox(
                height: 124,
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
                  scrollDirection: Axis.horizontal,
                  itemCount: _kHomeCategories.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (_, i) {
                    final cat = _kHomeCategories[i];
                    final selected = _selectedCat == cat.query;
                    final minPrice = _minPriceForCategory(cat.query);
                    return GestureDetector(
                      onTap: () {
                        setState(() => _selectedCat = cat.query);
                        _loadData();
                      },
                      child: SizedBox(
                        width: 78,
                        child: Stack(
                          clipBehavior: Clip.none,
                          alignment: Alignment.topCenter,
                          children: [
                            Container(
                              width: 78,
                              height: 88,
                              padding: const EdgeInsets.fromLTRB(5, 6, 5, 10),
                              decoration: BoxDecoration(
                                color: selected ? TastyColors.orangeSoft : Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: selected
                                      ? TastyColors.primaryOrange
                                      : TastyColors.lightBorder,
                                  width: selected ? 1.8 : 1,
                                ),
                                boxShadow: const [
                                  BoxShadow(
                                    color: Color(0x0B000000),
                                    blurRadius: 8,
                                    offset: Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: Column(
                                children: [
                                  Text(
                                    cat.label,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: selected
                                          ? TastyColors.orangeDark
                                          : TastyColors.ink,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  const SizedBox(height: 4),
                                  Expanded(
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(10),
                                      child: Image.network(
                                        cat.imageUrl,
                                        width: double.infinity,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, _, _) => Container(
                                          color: TastyColors.orangeSoft,
                                          child: const Icon(
                                            Icons.restaurant_rounded,
                                            color: TastyColors.primaryOrange,
                                            size: 20,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (i > 0)
                              Positioned(
                                bottom: 2,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 7,
                                    vertical: 3,
                                  ),
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? TastyColors.slate
                                        : TastyColors.primaryOrange,
                                    borderRadius: BorderRadius.circular(10),
                                    boxShadow: const [
                                      BoxShadow(
                                        color: Color(0x20000000),
                                        blurRadius: 4,
                                        offset: Offset(0, 1),
                                      ),
                                    ],
                                  ),
                                  child: Text(
                                    minPrice != null
                                        ? 'FROM ₹${minPrice.toStringAsFixed(0)}'
                                        : 'EXPLORE',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 0.2,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),

            // "Meals under ₹299" Section Header
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Meals under ₹299',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w900,
                        color: TastyColors.ink,
                      ),
                    ),
                    if (_deals.length > 6)
                      InkWell(
                        onTap: () => setState(() => _showAllDeals = !_showAllDeals),
                        child: Row(
                          children: [
                            Text(
                              _showAllDeals ? 'Show less' : 'See All',
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: TastyColors.primaryOrange,
                              ),
                            ),
                            const Icon(
                              Icons.chevron_right_rounded,
                              size: 18,
                              color: TastyColors.primaryOrange,
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),

            // "Meals under ₹299" 2-row horizontal grid (or 3-column grid when expanded)
            if (!_loading && _deals.isNotEmpty)
              SliverToBoxAdapter(
                child: _showAllDeals
                    ? Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: GridView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemCount: _deals.length,
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 3,
                            mainAxisSpacing: 14,
                            crossAxisSpacing: 10,
                            childAspectRatio: 0.57,
                          ),
                          itemBuilder: (_, idx) => _DealProductCard(
                            deal: _deals[idx],
                            cart: widget.cart,
                          ),
                        ),
                      )
                    : SizedBox(
                        height: 416,
                        child: GridView.builder(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          scrollDirection: Axis.horizontal,
                          itemCount: _deals.length,
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 2,
                            mainAxisSpacing: 10,
                            crossAxisSpacing: 12,
                            childAspectRatio: 1.72,
                          ),
                          itemBuilder: (_, idx) => _DealProductCard(
                            deal: _deals[idx],
                            cart: widget.cart,
                          ),
                        ),
                      ),
              ),

            if (!_loading && _deals.isEmpty && _error == null)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: TastyColors.lightBorder),
                    ),
                    child: const Text(
                      'No live dishes yet under ₹299. Open Admin → Load Sample Catalog to display real dishes here.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12.5, color: TastyColors.mutedGrey),
                    ),
                  ),
                ),
              ),

            // Coupons Strip (when available)
            if (_coupons.isNotEmpty)
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 70,
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                    scrollDirection: Axis.horizontal,
                    itemCount: _coupons.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (_, i) {
                      final c = _coupons[i];
                      return Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: TastyColors.orangeBorder),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                              decoration: BoxDecoration(
                                color: TastyColors.orangeSoft,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                c.code,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 10.5,
                                  color: TastyColors.orangeDark,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              c.title,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: TastyColors.ink,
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

            // Popular Restaurants Section Header
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.fromLTRB(16, 18, 16, 10),
                child: Text(
                  'Popular Restaurants',
                  style: TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w900,
                    color: TastyColors.ink,
                  ),
                ),
              ),
            ),

            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
              sliver: _loading
                  ? const SliverToBoxAdapter(
                      child: Center(
                        child: Padding(
                          padding: EdgeInsets.all(24),
                          child: CircularProgressIndicator(color: TastyColors.primaryOrange),
                        ),
                      ),
                    )
                  : _error != null
                      ? SliverToBoxAdapter(
                          child: Center(
                            child: Column(
                              children: [
                                Text(_error!, style: const TextStyle(color: TastyColors.mutedGrey)),
                                const SizedBox(height: 10),
                                ElevatedButton(
                                  onPressed: _loadData,
                                  child: const Text('Retry'),
                                ),
                              ],
                            ),
                          ),
                        )
                      : _restaurants.isEmpty
                          ? SliverToBoxAdapter(
                              child: Container(
                                padding: const EdgeInsets.all(20),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(color: TastyColors.lightBorder),
                                ),
                                child: const Text(
                                  'No restaurants published yet. Load Sample Catalog from the Tasty Admin Panel.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(color: TastyColors.mutedGrey, fontSize: 13),
                                ),
                              ),
                            )
                          : SliverList.separated(
                              itemCount: _restaurants.length,
                              separatorBuilder: (_, _) => const SizedBox(height: 14),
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

class _HeroPromoBanner extends StatelessWidget {
  final BannerItem banner;
  const _HeroPromoBanner({required this.banner});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 2),
      decoration: BoxDecoration(
        color: TastyColors.slate,
        borderRadius: BorderRadius.circular(20),
        boxShadow: const [
          BoxShadow(
            color: Color(0x28000000),
            blurRadius: 12,
            offset: Offset(0, 4),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (banner.imageUrl.isNotEmpty)
            Positioned(
              right: 0,
              top: 0,
              bottom: 0,
              width: 176,
              child: Image.network(
                banner.imageUrl,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            ),
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  Color(0xFF1C1C1C),
                  Color(0xE8282C3F),
                  Color(0x22282C3F),
                ],
                stops: [0.0, 0.56, 1.0],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 110, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (banner.badge.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      banner.badge,
                      style: const TextStyle(
                        color: TastyColors.dealYellow,
                        fontSize: 8.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.4,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                const SizedBox(height: 6),
                Text(
                  banner.title,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                    fontSize: 19,
                    height: 1.08,
                  ),
                  maxLines: 2,
                ),
                const SizedBox(height: 4),
                Text(
                  banner.subtitle,
                  style: const TextStyle(color: Colors.white70, fontSize: 10.5),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                  decoration: BoxDecoration(
                    color: TastyColors.primaryOrange,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Text(
                    'ORDER NOW',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w900,
                      fontSize: 9.5,
                      letterSpacing: 0.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DealProductCard extends StatelessWidget {
  final DealItem deal;
  final CartController cart;

  const _DealProductCard({required this.deal, required this.cart});

  @override
  Widget build(BuildContext context) {
    final qty = cart.quantityOf(deal.id);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x14000000),
                  blurRadius: 8,
                  offset: Offset(0, 2),
                ),
              ],
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (deal.imageUrl.isNotEmpty)
                    Image.network(
                      deal.imageUrl,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(
                        color: TastyColors.orangeSoft,
                        child: const Icon(Icons.restaurant, color: TastyColors.primaryOrange),
                      ),
                    )
                  else
                    Container(
                      color: TastyColors.orangeSoft,
                      child: const Icon(Icons.restaurant, color: TastyColors.primaryOrange),
                    ),
                  if (deal.isBestseller)
                    Positioned(
                      top: 6,
                      left: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.96),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Text(
                          'Popular',
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            color: TastyColors.ink,
                          ),
                        ),
                      ),
                    ),
                  Positioned(
                    bottom: 6,
                    left: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: TastyColors.vegGreen,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.star_rounded, size: 11, color: Colors.white),
                          const SizedBox(width: 2),
                          Text(
                            deal.restaurantRating.toStringAsFixed(1),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 6,
                    right: 6,
                    child: qty == 0
                        ? InkWell(
                            onTap: () {
                              cart.addItem(deal.toRestaurantStub(), deal.toMenuItem());
                            },
                            child: Container(
                              width: 30,
                              height: 30,
                              decoration: const BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black26,
                                    blurRadius: 4,
                                    offset: Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: const Icon(
                                Icons.add_rounded,
                                color: TastyColors.vegGreen,
                                size: 20,
                              ),
                            ),
                          )
                        : Container(
                            height: 28,
                            padding: const EdgeInsets.symmetric(horizontal: 4),
                            decoration: BoxDecoration(
                              color: TastyColors.vegGreen,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                InkWell(
                                  onTap: () => cart.decrementItem(deal.id),
                                  child: const Icon(Icons.remove, size: 14, color: Colors.white),
                                ),
                                Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 4),
                                  child: Text(
                                    '$qty',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 11,
                                    ),
                                  ),
                                ),
                                InkWell(
                                  onTap: () => cart.addItem(deal.toRestaurantStub(), deal.toMenuItem()),
                                  child: const Icon(Icons.add, size: 14, color: Colors.white),
                                ),
                              ],
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 5),
        Text(
          deal.restaurantName.toUpperCase(),
          style: const TextStyle(
            fontSize: 8.5,
            fontWeight: FontWeight.w700,
            color: TastyColors.mutedGrey,
            letterSpacing: 0.3,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 2),
        Row(
          children: [
            Container(
              width: 11,
              height: 11,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(2),
                border: Border.all(
                  color: deal.isVeg ? TastyColors.vegGreen : TastyColors.nonVegRed,
                  width: 1.2,
                ),
              ),
              alignment: Alignment.center,
              child: Container(
                width: 5,
                height: 5,
                decoration: BoxDecoration(
                  color: deal.isVeg ? TastyColors.vegGreen : TastyColors.nonVegRed,
                  shape: BoxShape.circle,
                ),
              ),
            ),
            const SizedBox(width: 4),
            Expanded(
              child: Text(
                deal.name,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w800,
                  color: TastyColors.ink,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        const SizedBox(height: 3),
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1.5),
              decoration: BoxDecoration(
                color: TastyColors.dealYellow,
                borderRadius: BorderRadius.circular(5),
              ),
              child: Text(
                '₹${deal.price.toStringAsFixed(0)}',
                style: const TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w900,
                  color: TastyColors.ink,
                ),
              ),
            ),
            if (deal.originalPrice > deal.price) ...[
              const SizedBox(width: 5),
              Text(
                '₹${deal.originalPrice.toStringAsFixed(0)}',
                style: const TextStyle(
                  fontSize: 10,
                  color: TastyColors.mutedGrey,
                  decoration: TextDecoration.lineThrough,
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 2),
        Text(
          deal.discountPct > 0
              ? 'Save ${deal.discountPct}% on Tasty'
              : '5% Tasty Cashback',
          style: const TextStyle(
            fontSize: 9,
            fontWeight: FontWeight.w700,
            color: TastyColors.orangeDark,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ],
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
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: TastyColors.lightBorder),
            boxShadow: const [
              BoxShadow(
                color: Color(0x0D000000),
                blurRadius: 12,
                offset: Offset(0, 3),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                height: 176,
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
                            _badge('Sponsored', TastyColors.dealYellow, TastyColors.ink),
                          if (restaurant.isVegOnly)
                            _badge('Pure Veg', TastyColors.vegGreen, Colors.white),
                          if (restaurant.isFeatured && !restaurant.isSponsored)
                            _badge('Featured', TastyColors.primaryOrange, Colors.white),
                        ],
                      ),
                    ),
                    Positioned(
                      bottom: 10,
                      right: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.96),
                          borderRadius: BorderRadius.circular(10),
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black26,
                              blurRadius: 6,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Text(
                          '${restaurant.deliveryTimeMins} mins',
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: TastyColors.ink,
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
                              fontSize: 16.5,
                              fontWeight: FontWeight.w800,
                              color: TastyColors.ink,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: TastyColors.vegGreen,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.star_rounded, size: 13, color: Colors.white),
                              const SizedBox(width: 2),
                              Text(
                                restaurant.rating.toStringAsFixed(1),
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w800,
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
                      style: const TextStyle(fontSize: 12.5, color: TastyColors.mutedGrey),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '${restaurant.city}  •  ₹${restaurant.deliveryFee.toStringAsFixed(0)} delivery  •  Min ₹${restaurant.minOrder.toStringAsFixed(0)}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: TastyColors.orangeDark,
                        fontWeight: FontWeight.w700,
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

  Widget _badge(String text, Color bg, Color fg) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        style: TextStyle(color: fg, fontSize: 10.5, fontWeight: FontWeight.w800),
      ),
    );
  }

  Widget _placeholder() {
    return Container(
      color: TastyColors.orangeSoft,
      alignment: Alignment.center,
      child: Text(
        restaurant.name.isNotEmpty ? restaurant.name[0] : 'T',
        style: const TextStyle(
          fontSize: 40,
          fontWeight: FontWeight.w900,
          color: TastyColors.primaryOrange,
        ),
      ),
    );
  }
}
