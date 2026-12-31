import 'package:material_ui/material_ui.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';
import '../theme/tasty_theme.dart';

class RestaurantMenuScreen extends StatefulWidget {
  final Restaurant restaurant;
  final CartController cart;
  final VoidCallback onOpenCart;

  const RestaurantMenuScreen({
    super.key,
    required this.restaurant,
    required this.cart,
    required this.onOpenCart,
  });

  @override
  State<RestaurantMenuScreen> createState() => _RestaurantMenuScreenState();
}

class _RestaurantMenuScreenState extends State<RestaurantMenuScreen> {
  bool _loading = true;
  List<MenuItem> _items = const [];
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMenu();
  }

  Future<void> _loadMenu() async {
    try {
      final items = await ApiService.fetchMenu(widget.restaurant.id);
      if (!mounted) return;
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Failed to load menu.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.restaurant;
    return ListenableBuilder(
      listenable: widget.cart,
      builder: (context, _) {
        return Scaffold(
          backgroundColor: TastyColors.canvas,
          appBar: AppBar(
            backgroundColor: Colors.white,
            foregroundColor: TastyColors.ink,
            surfaceTintColor: Colors.transparent,
            elevation: 0,
            title: Text(
              r.name,
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
            bottom: const PreferredSize(
              preferredSize: Size.fromHeight(1),
              child: ColoredBox(color: TastyColors.lightBorder, child: SizedBox(height: 1, width: double.infinity)),
            ),
          ),
          body: _loading
              ? const Center(
                  child: CircularProgressIndicator(color: TastyColors.primaryOrange),
                )
              : _error != null
                  ? Center(child: Text(_error!))
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
                      children: [
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: TastyColors.lightBorder),
                            boxShadow: const [
                              BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2)),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                r.cuisine,
                                style: const TextStyle(
                                  color: TastyColors.mutedGrey,
                                  fontSize: 13,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: TastyColors.vegGreen,
                                      borderRadius: BorderRadius.circular(6),
                                    ),
                                    child: Text(
                                      '★ ${r.rating.toStringAsFixed(1)}',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 11.5,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      '(${r.reviewCount} reviews) • ${r.deliveryTimeMins} mins • ₹${r.deliveryFee.toStringAsFixed(0)} fee',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                        fontSize: 12,
                                        color: TastyColors.ink,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              if (r.fssaiNumber.isNotEmpty) ...[
                                const SizedBox(height: 6),
                                Text(
                                  'FSSAI Lic. No. ${r.fssaiNumber}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: TastyColors.mutedGrey,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'Menu',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w900,
                            color: TastyColors.ink,
                          ),
                        ),
                        const SizedBox(height: 10),
                        ..._items.map((item) => _DishTile(
                              item: item,
                              qty: widget.cart.quantityOf(item.id),
                              onAdd: () {
                                final replaced =
                                    widget.cart.addItem(r, item);
                                if (replaced && context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        'Cart updated with items from ${r.name}',
                                      ),
                                    ),
                                  );
                                }
                              },
                              onRemove: () => widget.cart.decrementItem(item.id),
                            )),
                      ],
                    ),
          bottomSheet: widget.cart.isEmpty
              ? null
              : SafeArea(
                  child: Container(
                    margin: const EdgeInsets.all(14),
                    child: ElevatedButton(
                      onPressed: () {
                        Navigator.pop(context);
                        widget.onOpenCart();
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: TastyColors.vegGreen,
                        foregroundColor: Colors.white,
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            '${widget.cart.totalCount} item(s)  •  ₹${widget.cart.subtotal.toStringAsFixed(0)}',
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                          const Text(
                            'View Cart  →',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
        );
      },
    );
  }
}

class _DishTile extends StatelessWidget {
  final MenuItem item;
  final int qty;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  const _DishTile({
    required this.item,
    required this.qty,
    required this.onAdd,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: TastyColors.lightBorder),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 8, offset: Offset(0, 2)),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 14,
                      height: 14,
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: item.isVeg
                              ? TastyColors.vegGreen
                              : TastyColors.nonVegRed,
                        ),
                        borderRadius: BorderRadius.circular(3),
                      ),
                      alignment: Alignment.center,
                      child: CircleAvatar(
                        radius: 3.5,
                        backgroundColor: item.isVeg
                            ? TastyColors.vegGreen
                            : TastyColors.nonVegRed,
                      ),
                    ),
                    if (item.isBestseller) ...[
                      const SizedBox(width: 6),
                      const Text(
                        'BESTSELLER',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: TastyColors.orangeDark,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  item.name,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    color: TastyColors.ink,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  '₹${item.price.toStringAsFixed(0)}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                    color: TastyColors.ink,
                  ),
                ),
                if (item.description.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    item.description,
                    style: const TextStyle(
                      fontSize: 12,
                      color: TastyColors.mutedGrey,
                    ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 12),
          Column(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  width: 98,
                  height: 82,
                  child: item.imageUrl.isNotEmpty
                      ? Image.network(
                          item.imageUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => Container(
                            color: TastyColors.orangeSoft,
                            child: const Icon(Icons.fastfood,
                                color: TastyColors.primaryOrange),
                          ),
                        )
                      : Container(
                          color: TastyColors.orangeSoft,
                          child: const Icon(Icons.fastfood,
                              color: TastyColors.primaryOrange),
                        ),
                ),
              ),
              const SizedBox(height: 8),
              if (!item.isAvailable)
                const Text(
                  'Sold Out',
                  style: TextStyle(fontSize: 11, color: TastyColors.mutedGrey),
                )
              else if (qty == 0)
                SizedBox(
                  width: 98,
                  height: 34,
                  child: OutlinedButton(
                    onPressed: onAdd,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: TastyColors.vegGreen,
                      side: const BorderSide(color: TastyColors.vegBorder, width: 1.4),
                      backgroundColor: TastyColors.vegSoft,
                      padding: EdgeInsets.zero,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                    child: const Text(
                      'ADD',
                      style:
                          TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                    ),
                  ),
                )
              else
                Container(
                  width: 98,
                  height: 34,
                  decoration: BoxDecoration(
                    color: TastyColors.vegGreen,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      InkWell(
                        onTap: onRemove,
                        child: const Icon(Icons.remove,
                            size: 16, color: Colors.white),
                      ),
                      Text(
                        '$qty',
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      InkWell(
                        onTap: onAdd,
                        child: const Icon(Icons.add,
                            size: 16, color: Colors.white),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
