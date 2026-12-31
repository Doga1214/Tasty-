import 'package:material_ui/material_ui.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../state/cart_controller.dart';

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
          backgroundColor: const Color(0xFFF7F3EA),
          appBar: AppBar(
            backgroundColor: Colors.white,
            foregroundColor: const Color(0xFF292525),
            elevation: 0,
            title: Text(
              r.name,
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
          ),
          body: _loading
              ? const Center(
                  child: CircularProgressIndicator(color: Color(0xFF4A0712)),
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
                            border: Border.all(color: const Color(0xFFE9E1D8)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                r.cuisine,
                                style: const TextStyle(
                                  color: Color(0xFF57534E),
                                  fontSize: 13,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '⭐ ${r.rating.toStringAsFixed(1)} (${r.reviewCount} reviews)  •  ${r.deliveryTimeMins} mins  •  ₹${r.deliveryFee.toStringAsFixed(0)} fee',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                  fontSize: 12,
                                  color: Color(0xFF292525),
                                ),
                              ),
                              if (r.fssaiNumber.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'FSSAI Lic. No. ${r.fssaiNumber}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: Color(0xFF89817E),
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
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF292525),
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
                        backgroundColor: const Color(0xFF4A0712),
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
        border: Border.all(color: const Color(0xFFE9E1D8)),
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
                              ? const Color(0xFF4A0712)
                              : const Color(0xFFDC2626),
                        ),
                        borderRadius: BorderRadius.circular(3),
                      ),
                      alignment: Alignment.center,
                      child: CircleAvatar(
                        radius: 3.5,
                        backgroundColor: item.isVeg
                            ? const Color(0xFF4A0712)
                            : const Color(0xFFDC2626),
                      ),
                    ),
                    if (item.isBestseller) ...[
                      const SizedBox(width: 6),
                      const Text(
                        'BESTSELLER',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF4A0712),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  item.name,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                    color: Color(0xFF292525),
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  '₹${item.price.toStringAsFixed(0)}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                    color: Color(0xFF292525),
                  ),
                ),
                if (item.description.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    item.description,
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF89817E),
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
                  width: 92,
                  height: 76,
                  child: item.imageUrl.isNotEmpty
                      ? Image.network(
                          item.imageUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => Container(
                            color: const Color(0xFFF0D9A0),
                            child: const Icon(Icons.fastfood,
                                color: Color(0xFF4A0712)),
                          ),
                        )
                      : Container(
                          color: const Color(0xFFF0D9A0),
                          child: const Icon(Icons.fastfood,
                              color: Color(0xFF4A0712)),
                        ),
                ),
              ),
              const SizedBox(height: 8),
              if (!item.isAvailable)
                const Text(
                  'Sold Out',
                  style: TextStyle(fontSize: 11, color: Color(0xFF89817E)),
                )
              else if (qty == 0)
                SizedBox(
                  width: 92,
                  height: 34,
                  child: OutlinedButton(
                    onPressed: onAdd,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFF4A0712),
                      side: const BorderSide(color: Color(0xFF4A0712)),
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
                  width: 92,
                  height: 34,
                  decoration: BoxDecoration(
                    color: const Color(0xFF4A0712),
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
