import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Search,
  ShoppingCart,
  Star,
  Clock,
  ShieldCheck,
  Store,
  Plus,
  Minus,
  X,
  LogIn,
  LogOut,
  MapPin,
  Receipt,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  ChefHat,
  SlidersHorizontal,
  Sparkles,
  Zap,
  Award,
  Tag,
  Lock,
  Bell,
  ChevronDown,
  Wallet,
} from 'lucide-react';
import { auth, googleProvider, apiRequest } from './firebase';

const AdminConsole = lazy(() => import('./components/AdminConsole'));
const WhatsAppLoginPage = lazy(() => import('./components/WhatsAppLoginPage'));

const LUXURY_CATEGORIES = [
  { id: 'Biryani', label: 'Biryani', query: 'biryani', img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=240&q=80' },
  { id: 'Pizza', label: 'Pizza', query: 'pizza', img: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=240&q=80' },
  { id: 'Burger', label: 'Burger', query: 'burger', img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=240&q=80' },
  { id: 'Momos', label: 'Momos', query: 'momo', img: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=240&q=80' },
  { id: 'Rolls', label: 'Rolls', query: 'roll', img: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=240&q=80' },
  { id: 'Chinese', label: 'Chinese', query: 'noodle', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=240&q=80' },
  { id: 'Snacks', label: 'Snacks', query: 'snack', img: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=240&q=80' },
  { id: 'Desserts', label: 'Desserts', query: 'dessert', img: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=240&q=80' },
  { id: 'Beverages', label: 'Drinks', query: 'tea', img: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=240&q=80' },
];

const ORDER_STEPS = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'delivered',
];

export default function App() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [view, setView] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname === '/login'
      ? 'login'
      : 'storefront'
  ); // storefront | orders | admin | login
  const [toast, setToast] = useState(null);

  const [config, setConfig] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [deals, setDeals] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeRestaurant, setActiveRestaurant] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [cart, setCart] = useState([]); // { restaurantId, restaurantName, item, quantity }
  const [cartOpen, setCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [addressLine, setAddressLine] = useState('Station Road, Chakdaha');
  const [addressCity, setAddressCity] = useState('Chakdaha');
  const [addressPincode, setAddressPincode] = useState('741222');
  const [distanceKm, setDistanceKm] = useState(4);
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [cancellingId, setCancellingId] = useState('');

  const [myOrders, setMyOrders] = useState([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [useCashback, setUseCashback] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const standaloneUrl = useMemo(() => {
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1') {
      u.hostname = 'localhost';
    }
    return u.toString();
  }, []);

  const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [cfg, rest, cp, dl] = await Promise.all([
        fetch('/api/config').then((r) => r.json()),
        fetch('/api/catalog/restaurants').then((r) => r.json()),
        fetch('/api/catalog/coupons').then((r) => r.json()),
        fetch('/api/catalog/deals?maxPrice=299').then((r) => r.json()).catch(() => ({ deals: [] })),
      ]);
      setConfig(cfg);
      setRestaurants(rest.restaurants || []);
      setCoupons(cp.coupons || []);
      setDeals(dl.deals || []);
    } catch {
      notify('Could not load catalog right now.', 'error');
    } finally {
      setLoadingCatalog(false);
    }
  }, [notify]);

  const loadMyOrders = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const [res, wRes] = await Promise.all([
        apiRequest('/api/orders/mine'),
        apiRequest('/api/wallet'),
      ]);
      setMyOrders(res.orders || []);
      setWalletBalance(Number(wRes?.wallet?.balance || 0));
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [notify]);

  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      const u = new URL(window.location.href);
      u.hostname = 'localhost';
      window.location.replace(u.toString());
      return;
    }
    loadCatalog();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const synced = await apiRequest('/api/me/sync', { method: 'POST', body: JSON.stringify({}) });
          setIsAdmin(Boolean(synced.isAdmin));
          loadMyOrders();
        } catch (err) {
          console.error(err);
        }
      } else {
        setIsAdmin(false);
        setMyOrders([]);
        setWalletBalance(0);
        setUseCashback(false);
        setView((prev) => (prev === 'admin' ? 'storefront' : prev));
      }
    });
    return () => unsub();
  }, [loadCatalog, loadMyOrders]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Welcome to Tasty! Signed in successfully.');
      setView('storefront');
      if (window.location.pathname === '/login') {
        window.history.replaceState({}, '', '/');
      }
    } catch {
      setAuthError('Unable to sign in right now. Please try again in a browser tab.');
    }
  }

  async function openRestaurant(rest) {
    setActiveRestaurant(rest);
    setLoadingMenu(true);
    try {
      const data = await fetch(`/api/catalog/restaurants/${rest.id}`).then((r) => r.json());
      setMenuItems(data.menuItems || []);
    } catch {
      notify('Failed to load menu.', 'error');
    } finally {
      setLoadingMenu(false);
    }
  }

  function addToCart(rest, item) {
    setCart((prev) => {
      if (prev.length > 0 && prev[0].restaurantId !== rest.id) {
        notify(`Replaced cart with items from ${rest.name}`);
        return [{ restaurantId: rest.id, restaurantName: rest.name, deliveryFee: rest.deliveryFee ?? 29, item, quantity: 1 }];
      }
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        return prev.map((c) => (c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { restaurantId: rest.id, restaurantName: rest.name, deliveryFee: rest.deliveryFee ?? 29, item, quantity: 1 }];
    });
  }

  function updateQty(itemId, delta) {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  async function handleCancelOrder(order) {
    if (!window.confirm(`Cancel order ${order.orderNumber}? Any used cashback will be refunded automatically.`)) {
      return;
    }
    setCancellingId(order.id);
    try {
      const res = await apiRequest(`/api/orders/${order.id}/cancel`, { method: 'POST' });
      const refundNote = res.refundedCashback > 0 ? ` (₹${res.refundedCashback} cashback refunded)` : '';
      notify(`Order ${order.orderNumber} cancelled${refundNote}.`);
      await loadMyOrders();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setCancellingId('');
    }
  }

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartSubtotal = cart.reduce((s, c) => s + Number(c.item.price) * c.quantity, 0);
  const freeMinOrder = Number(config?.freeDeliveryMinOrder ?? 399);
  const freeKm = Number(config?.freeDeliveryKm ?? 5);
  const rateBelow = Number(config?.ratePerKmBelowThreshold ?? 5);
  const rateAfter = Number(config?.ratePerKmAfterFreeKm ?? 4);
  const maxKm = Number(config?.maxDeliveryRadiusKm ?? 18);
  const cartDeliveryFee =
    cart.length === 0
      ? 0
      : cartSubtotal >= freeMinOrder
      ? Math.round(Math.max(0, distanceKm - freeKm) * rateAfter * 100) / 100
      : Math.round(distanceKm * rateBelow * 100) / 100;
  const deliveryRuleLabel =
    cartSubtotal >= freeMinOrder
      ? distanceKm <= freeKm
        ? `FREE (₹${freeMinOrder}+ within ${freeKm} km)`
        : `${freeKm} km FREE + ₹${rateAfter}/km`
      : `₹${rateBelow}/km (${distanceKm} km)`;
  const minOrderRequired =
    distanceKm <= 5
      ? Number(config?.minOrder0To5Km ?? 99)
      : distanceKm <= 10
      ? Number(config?.minOrder5To10Km ?? 249)
      : Number(config?.minOrder10To18Km ?? 499);
  const meetsMinOrder = cartSubtotal >= minOrderRequired;
  const cashbackApplied =
    useCashback && walletBalance > 0
      ? Math.min(walletBalance, cartSubtotal)
      : 0;
  const cartPlatformFee = cart.length > 0 ? Number(config?.platformFee ?? 8) : 0;
  const cartGstPreview = Math.round(((cartSubtotal * Number(config?.gstFoodPct ?? 5)) / 100) * 100) / 100;
  const cartTotalPreview = Math.max(
    0,
    Math.round((cartSubtotal + cartDeliveryFee + cartPlatformFee + cartGstPreview - cashbackApplied) * 100) / 100
  );
  const estCashbackEarn = Math.min(
    Number(config?.maxCashbackPerOrder ?? 30),
    Math.round(((cartSubtotal * Number(config?.cashbackPct ?? 5)) / 100) * 100) / 100
  );

  async function handleCheckout() {
    if (cart.length === 0) return;
    if (!meetsMinOrder) {
      notify(`Minimum order for ${distanceKm} km is ₹${minOrderRequired}.`, 'error');
      return;
    }
    if (!auth.currentUser) {
      await handleSignIn();
      if (!auth.currentUser) return;
    }
    setPlacingOrder(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await apiRequest('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          restaurantId: cart[0].restaurantId,
          items: cart.map((c) => ({ itemId: c.item.id, quantity: c.quantity })),
          couponCode,
          distanceKm,
          useCashback,
          paymentMethod,
          deliveryAddress: {
            label: 'Home',
            line1: addressLine,
            city: addressCity,
            pincode: addressPincode,
          },
        }),
      });
      if (paymentMethod === 'UPI_RAZORPAY' && !config?.razorpayConfigured) {
        notify(`Order ${res.order.orderNumber} placed (Payment pending — Razorpay keys not yet set).`);
      } else {
        notify(`Order ${res.order.orderNumber} placed! Total ₹${res.order.totalAmount}`);
      }
      setCart([]);
      setCouponCode('');
      setUseCashback(false);
      setCartOpen(false);
      await loadMyOrders();
      setView('orders');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setPlacingOrder(false);
    }
  }

  const filteredRestaurants = useMemo(() => {
    const q = (debouncedSearch || selectedCategory).trim().toLowerCase();
    const list = restaurants.filter((r) => {
      if (vegOnly && !r.isVegOnly) return false;
      if (!q) return true;
      return (
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.cuisine || '').toLowerCase().includes(q) ||
        String(r.city || '').toLowerCase().includes(q)
      );
    });
    const sorted = [...list];
    if (sortBy === 'fastest') {
      sorted.sort((a, b) => Number(a.deliveryTimeMins || 35) - Number(b.deliveryTimeMins || 35));
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => Number(b.rating || 4.5) - Number(a.rating || 4.5));
    } else if (sortBy === 'lowest_fee') {
      sorted.sort((a, b) => Number(a.deliveryFee || 0) - Number(b.deliveryFee || 0));
    }
    return sorted;
  }, [restaurants, vegOnly, debouncedSearch, selectedCategory, sortBy]);

  if (view === 'login') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#30040B] flex items-center justify-center text-[#F0D9A0] text-sm font-semibold">
            Loading Tasty Login...
          </div>
        }
      >
        <WhatsAppLoginPage
          config={config}
          onGoogleSignIn={handleSignIn}
          onNotify={notify}
          onBack={() => {
            setView('storefront');
            if (window.location.pathname === '/login') {
              window.history.replaceState({}, '', '/');
            }
          }}
          onSuccess={() => {
            setView('storefront');
            if (window.location.pathname === '/login') {
              window.history.replaceState({}, '', '/');
            }
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F3EA] text-[#292525]">
      {/* TASTY 3.0 Two-Level Luxury Burgundy & Champagne Gold Header */}
      <header className="sticky top-0 z-30 bg-[#4A0712] text-white shadow-lg">
        {/* Level 1: Brand, Location, Nav, Actions */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
              className="flex items-center gap-2.5 cursor-pointer shrink-0 group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#30040B] border border-[#D8B66B]/70 text-[#D8B66B] flex items-center justify-center shadow-sm group-hover:border-[#F0D9A0] transition">
                <ChefHat className="w-5 h-5" />
              </div>
              <div className="text-left leading-none">
                <div className="font-luxury font-extrabold text-xl tracking-wide text-[#F0D9A0]">
                  {(config?.brandName || 'TASTY').toUpperCase()}
                </div>
                <div className="text-[10px] font-medium tracking-wider text-[#D8B66B]/90 mt-0.5 uppercase">
                  Food &bull; Faster &bull; Near You
                </div>
              </div>
            </button>

            {/* Location Selector Pill */}
            <button
              onClick={() => setCartOpen(true)}
              className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#30040B]/80 border border-[#D8B66B]/30 hover:border-[#D8B66B]/60 transition cursor-pointer max-w-[230px]"
              title="Change delivery location & distance"
            >
              <MapPin className="w-4 h-4 text-[#D8B66B] shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-[#D8B66B]/80 font-semibold leading-none">Deliver To</div>
                <div className="text-xs font-semibold text-white truncate mt-0.5">
                  {addressCity || config?.launchCity || 'Chakdaha'} &bull; {maxKm} km
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#D8B66B] shrink-0" />
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            <button
              onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
              className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer transition ${
                view === 'storefront'
                  ? 'bg-[#650D1C] text-[#F0D9A0] border border-[#D8B66B]/40'
                  : 'text-white/80 hover:text-white hover:bg-[#30040B]/60'
              }`}
            >
              <span className="inline-flex items-center gap-1.5"><Store className="w-4 h-4" /> Explore</span>
            </button>
            {user && (
              <button
                onClick={() => { setView('orders'); loadMyOrders(); }}
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer transition ${
                  view === 'orders'
                    ? 'bg-[#650D1C] text-[#F0D9A0] border border-[#D8B66B]/40'
                    : 'text-white/80 hover:text-white hover:bg-[#30040B]/60'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><Receipt className="w-4 h-4" /> Orders</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => setView('admin')}
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer transition ${
                  view === 'admin'
                    ? 'bg-[#D8B66B] text-[#30040B]'
                    : 'text-[#F0D9A0] bg-[#30040B] border border-[#D8B66B]/40 hover:bg-[#650D1C]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Admin</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                onClick={() => { setView('orders'); loadMyOrders(); }}
                className="relative p-2 rounded-xl bg-[#30040B]/70 border border-[#D8B66B]/25 text-[#F0D9A0] hover:border-[#D8B66B]/60 cursor-pointer"
                title="Order Updates"
              >
                <Bell className="w-4 h-4" />
                {myOrders.some((o) => !['delivered', 'cancelled'].includes(o.orderStatus)) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F36B21]" />
                )}
              </button>
            )}

            <button
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#30040B]/80 border border-[#D8B66B]/40 text-sm font-semibold text-[#F0D9A0] hover:border-[#F0D9A0] cursor-pointer transition"
            >
              <ShoppingCart className="w-4 h-4 text-[#D8B66B]" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] bg-[#F36B21] text-white rounded-full font-bold leading-none">
                  {cartCount}
                </span>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#30040B]/60 border border-[#D8B66B]/25">
                  <span className="w-6 h-6 rounded-full bg-[#D8B66B] text-[#30040B] text-xs font-extrabold flex items-center justify-center">
                    {(user.displayName || user.email || 'T')[0].toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-white/95 max-w-[100px] truncate">
                    {user.displayName || user.email}
                  </span>
                </div>
                <button
                  onClick={() => signOut(auth)}
                  className="p-2 rounded-xl text-[#D8B66B] hover:bg-[#30040B] cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setView('login');
                  if (window.location.pathname !== '/login') {
                    window.history.replaceState({}, '', '/login');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F36B21] text-white text-xs sm:text-sm font-bold hover:bg-[#dc5b16] cursor-pointer shadow-sm transition"
              >
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )}
          </div>
        </div>

        {/* Thin Champagne Gold Separator */}
        <div className="gold-divider opacity-80" />

        {/* Level 2: Search Section (compact, storefront only) */}
        {view === 'storefront' && !activeRestaurant && (
          <div className="bg-[#30040B] px-4 sm:px-6 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#89817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search for food, restaurants, cuisines..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white text-[#292525] placeholder:text-[#89817E] border border-[#D8B66B]/60 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#D8B66B]"
                />
              </div>
              <button
                onClick={() => setVegOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border transition cursor-pointer shrink-0 ${
                  vegOnly
                    ? 'bg-[#D8B66B] border-[#F0D9A0] text-[#30040B]'
                    : 'bg-[#4A0712] border-[#D8B66B]/40 text-[#F0D9A0] hover:border-[#D8B66B]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>{vegOnly ? 'Veg Only' : 'Filter'}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Slim Service Benefits Strip */}
      {view === 'storefront' && !activeRestaurant && (
        <div className="bg-[#4A0712]/95 border-t border-[#D8B66B]/20 text-white/95">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4 overflow-x-auto no-scrollbar text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 shrink-0"><Zap className="w-3.5 h-3.5 text-[#D8B66B]" /> Fast Delivery ({maxKm} km)</span>
            <span className="text-[#D8B66B]/40">|</span>
            <span className="inline-flex items-center gap-1.5 shrink-0"><Award className="w-3.5 h-3.5 text-[#D8B66B]" /> Approved Kitchens</span>
            <span className="text-[#D8B66B]/40">|</span>
            <span className="inline-flex items-center gap-1.5 shrink-0"><Tag className="w-3.5 h-3.5 text-[#D8B66B]" /> 5% Tasty Cashback</span>
            <span className="text-[#D8B66B]/40">|</span>
            <span className="inline-flex items-center gap-1.5 shrink-0"><Sparkles className="w-3.5 h-3.5 text-[#D8B66B]" /> Fresh &amp; Hygienic</span>
            <span className="text-[#D8B66B]/40">|</span>
            <span className="inline-flex items-center gap-1.5 shrink-0"><Lock className="w-3.5 h-3.5 text-[#D8B66B]" /> Safe Payment &amp; OTP</span>
          </div>
        </div>
      )}

      {(authError || (isEmbedded && !user)) && (
        <div className="bg-[#F0D9A0]/40 border-b border-[#D8B66B] px-4 py-2.5 text-center text-sm text-[#30040B]">
          <span className="inline-flex items-center gap-2 flex-wrap justify-center">
            <AlertCircle className="w-4 h-4 text-[#650D1C]" />
            {authError || 'Using an embedded preview? Open directly in a browser tab for Google Sign-In.'}
            <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline text-[#4A0712]">
              Open in Browser to Sign In
            </a>
          </span>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-20 md:bottom-6 right-5 z-50 px-4 py-3 rounded-2xl shadow-xl border text-sm font-semibold flex items-center gap-2 tasty-fade-in ${
          toast.type === 'error'
            ? 'bg-[#30040B] border-rose-500 text-rose-200'
            : 'bg-[#4A0712] border-[#D8B66B] text-[#F0D9A0]'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 text-[#D8B66B]" />}
          {toast.message}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24">
        {/* Mobile Nav Pills */}
        <div className="flex md:hidden gap-2 mb-4 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
              view === 'storefront' ? 'bg-[#4A0712] text-[#F0D9A0] border border-[#D8B66B]/50' : 'bg-white border border-[#E9E1D8] text-[#292525]'
            }`}
          >
            Explore
          </button>
          {user && (
            <button
              onClick={() => { setView('orders'); loadMyOrders(); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                view === 'orders' ? 'bg-[#4A0712] text-[#F0D9A0] border border-[#D8B66B]/50' : 'bg-white border border-[#E9E1D8] text-[#292525]'
              }`}
            >
              My Orders
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setView('admin')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                view === 'admin' ? 'bg-[#D8B66B] text-[#30040B]' : 'bg-[#4A0712]/10 border border-[#D8B66B]/60 text-[#4A0712]'
              }`}
            >
              Admin Console
            </button>
          )}
        </div>

        {view === 'admin' && isAdmin ? (
          <Suspense
            fallback={
              <div className="bg-white border border-[#E9E1D8] rounded-3xl p-10 text-center text-sm font-semibold text-[#89817E]">
                Loading Tasty 3.0 Admin Console...
              </div>
            }
          >
            <AdminConsole onNotify={notify} onCatalogChanged={loadCatalog} />
          </Suspense>
        ) : view === 'orders' ? (
          <div className="space-y-4 tasty-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-luxury text-2xl sm:text-3xl font-bold text-[#4A0712]">My Orders</h2>
                {walletBalance > 0 && (
                  <p className="text-xs font-semibold text-[#650D1C] inline-flex items-center gap-1 mt-1">
                    <Wallet className="w-3.5 h-3.5 text-[#D8B66B]" /> Tasty Cashback Wallet: ₹{walletBalance.toFixed(2)}
                  </p>
                )}
              </div>
              {user && (
                <button
                  onClick={async () => {
                    try {
                      await apiRequest('/api/me/logout-all', { method: 'POST' });
                      await signOut(auth);
                      notify('Signed out from all devices.');
                      setView('storefront');
                    } catch (err) {
                      notify(err.message, 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E9E1D8] bg-white text-xs font-bold text-[#4A0712] hover:bg-[#F0D9A0]/25 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out all devices
                </button>
              )}
            </div>

            {myOrders.length === 0 ? (
              <div className="bg-white border border-[#E9E1D8] rounded-3xl p-10 text-center text-[#89817E] space-y-3">
                <p className="font-semibold text-[#292525]">No orders yet.</p>
                <p className="text-sm">Explore approved Chakdaha kitchens to place your first order.</p>
                <button
                  onClick={() => setView('storefront')}
                  className="px-5 py-2.5 rounded-xl bg-[#F36B21] text-white text-sm font-bold hover:bg-[#dc5b16] cursor-pointer"
                >
                  Explore Restaurants
                </button>
              </div>
            ) : myOrders.map((o) => {
              const stepIdx = ORDER_STEPS.indexOf(o.orderStatus);
              const canCancel = ['placed', 'accepted'].includes(o.orderStatus);
              return (
                <div key={o.id} className="bg-white border border-[#E9E1D8] rounded-3xl p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#292525] text-base">
                        {o.restaurantName}{' '}
                        <span className="text-[#89817E] font-medium text-xs">({o.orderNumber})</span>
                      </div>
                      <div className="text-xs text-[#89817E] mt-0.5">
                        {o.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide border ${
                      o.orderStatus === 'cancelled'
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : o.orderStatus === 'delivered'
                        ? 'bg-[#F0D9A0]/40 text-[#4A0712] border-[#D8B66B]'
                        : 'bg-[#4A0712] text-[#F0D9A0] border-[#4A0712]'
                    }`}>
                      {o.orderStatus.replace('_', ' ')}
                    </span>
                  </div>

                  {/* Real Order Status Timeline */}
                  {o.orderStatus !== 'cancelled' && stepIdx >= 0 && (
                    <div className="flex items-center gap-1 pt-1">
                      {ORDER_STEPS.map((st, idx) => (
                        <div key={st} className="flex-1 flex flex-col gap-1">
                          <div className={`h-1.5 rounded-full ${idx <= stepIdx ? 'bg-[#D8B66B]' : 'bg-[#E9E1D8]'}`} />
                          <span className={`text-[9px] uppercase font-bold truncate ${idx <= stepIdx ? 'text-[#4A0712]' : 'text-[#89817E]'}`}>
                            {st.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#89817E] pt-3 border-t border-[#E9E1D8]">
                    <div className="flex flex-wrap items-center gap-3">
                      {o.dropOtp && (
                        <span>
                          Drop OTP: <strong className="text-[#4A0712] bg-[#F0D9A0]/40 px-2 py-0.5 rounded-lg border border-[#D8B66B]/60">{o.dropOtp}</strong>
                        </span>
                      )}
                      {o.riderName && <span>Rider: <strong className="text-[#292525]">{o.riderName}</strong></span>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span>
                        GST (5%) ₹{o.gstAmount} &bull; Total <strong className="text-[#292525] text-sm">₹{o.totalAmount}</strong>
                      </span>
                      {canCancel && (
                        <button
                          onClick={() => handleCancelOrder(o)}
                          disabled={cancellingId === o.id}
                          className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 bg-rose-50 text-xs font-bold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                        >
                          {cancellingId === o.id ? 'Cancelling...' : 'Cancel Order'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : activeRestaurant ? (
          <div className="space-y-6 tasty-fade-in">
            <button onClick={() => setActiveRestaurant(null)} className="text-sm font-bold text-[#4A0712] hover:text-[#F36B21] cursor-pointer">
              &larr; Back to all restaurants
            </button>
            <div className="bg-white border border-[#E9E1D8] rounded-3xl overflow-hidden shadow-sm">
              <div className="h-52 sm:h-64 bg-[#30040B] relative">
                {activeRestaurant.imageUrl && (
                  <img
                    src={activeRestaurant.imageUrl}
                    alt={activeRestaurant.name}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#30040B]/95 via-[#4A0712]/40 to-transparent flex items-end p-6">
                  <div className="text-white">
                    <h1 className="font-luxury text-2xl sm:text-4xl font-bold text-[#F0D9A0]">{activeRestaurant.name}</h1>
                    <p className="text-sm text-white/90 mt-0.5">{activeRestaurant.cuisine} &bull; {activeRestaurant.city}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-3 text-xs font-semibold">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D8B66B] text-[#30040B] inline-flex items-center gap-1 font-bold">
                        <Star className="w-3 h-3 fill-current" /> {activeRestaurant.rating || 4.5}
                      </span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#D8B66B]" /> {activeRestaurant.deliveryTimeMins || 30} mins</span>
                      <span className="text-[#F0D9A0]/90">FSSAI: {activeRestaurant.fssaiNumber || 'Verified Partner'}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="gold-divider" />
            </div>

            {loadingMenu ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="bg-white border border-[#E9E1D8] rounded-2xl p-4 flex justify-between gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-16 rounded tasty-skeleton" />
                      <div className="h-4 w-3/4 rounded tasty-skeleton" />
                      <div className="h-3 w-full rounded tasty-skeleton" />
                      <div className="h-4 w-12 rounded tasty-skeleton mt-3" />
                    </div>
                    <div className="w-24 h-24 rounded-xl tasty-skeleton shrink-0" />
                  </div>
                ))}
              </div>
            ) : menuItems.length === 0 ? (
              <div className="bg-white border border-[#E9E1D8] rounded-3xl p-10 text-center space-y-2">
                <p className="text-[#292525] font-semibold">No dishes listed yet for {activeRestaurant.name}.</p>
                <p className="text-sm text-[#89817E]">Check back shortly or explore another kitchen.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {menuItems.map((item) => {
                  const inCart = cart.find((c) => c.item.id === item.id);
                  return (
                    <div key={item.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-4 flex justify-between gap-3 shadow-xs hover:border-[#D8B66B] transition">
                      <div className="min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              title={item.isVeg ? 'Veg' : 'Non-Veg'}
                              className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center ${
                                item.isVeg ? 'border-[#4A0712]' : 'border-[#B91C1C]'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${item.isVeg ? 'bg-[#D8B66B]' : 'bg-[#B91C1C]'}`} />
                            </span>
                            {item.isBestseller && (
                              <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#F0D9A0]/45 text-[#4A0712]">
                                Bestseller
                              </span>
                            )}
                          </div>
                          <h3 className="font-bold text-[#292525] mt-1.5">{item.name}</h3>
                          <p className="text-xs text-[#89817E] mt-0.5 line-clamp-2">{item.description}</p>
                        </div>
                        <div className="font-extrabold text-[#4A0712] text-base mt-3">₹{item.price}</div>
                      </div>
                      <div className="flex flex-col items-center justify-between shrink-0 w-24">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            width={96}
                            height={88}
                            loading="lazy"
                            decoding="async"
                            className="w-24 h-22 rounded-xl object-cover border border-[#E9E1D8]"
                          />
                        ) : (
                          <div className="w-24 h-22 rounded-xl bg-[#4A0712]/5 border border-[#E9E1D8] flex items-center justify-center text-[#D8B66B]">
                            <ChefHat className="w-6 h-6" />
                          </div>
                        )}
                        {!item.isAvailable ? (
                          <span className="mt-2 text-[11px] font-semibold text-[#89817E]">Unavailable</span>
                        ) : inCart ? (
                          <div className="mt-2 w-full flex items-center justify-between bg-[#F36B21] text-white rounded-xl px-2.5 py-1.5 text-xs font-bold shadow-xs">
                            <button onClick={() => updateQty(item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                            <span>{inCart.quantity}</span>
                            <button onClick={() => updateQty(item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <button
                            onClick={() => addToCart(activeRestaurant, item)}
                            className="mt-2 w-full py-1.5 rounded-xl bg-[#F36B21] text-white font-bold text-xs hover:bg-[#dc5b16] cursor-pointer shadow-xs transition"
                          >
                            ADD
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-8 tasty-fade-in">
            {/* Section A: Luxury Promotional Banner */}
            <section className="relative overflow-hidden rounded-3xl bg-[#30040B] border border-[#D8B66B]/40 text-white shadow-lg">
              <div className="grid md:grid-cols-5 items-stretch">
                <div className="md:col-span-3 p-7 sm:p-10 flex flex-col justify-center space-y-4">
                  <div className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-[#4A0712] border border-[#D8B66B]/60 text-[11px] font-bold uppercase tracking-wider text-[#F0D9A0]">
                    <Sparkles className="w-3.5 h-3.5 text-[#D8B66B]" />
                    {config?.launchCity || 'Chakdaha'} &bull; {maxKm} km Luxury Delivery
                  </div>
                  <h1 className="font-luxury text-3xl sm:text-5xl font-bold leading-tight text-[#F0D9A0]">
                    Fine flavours, delivered hot to your doorstep.
                  </h1>
                  <p className="text-sm sm:text-base text-white/80 max-w-xl">
                    0% commission kitchens, transparent 5% GST pricing, ₹{freeMinOrder}+ orders get {freeKm} km FREE delivery, plus {config?.cashbackPct || 5}% Tasty Cashback.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      onClick={() => document.getElementById('restaurants-grid')?.scrollIntoView({ behavior: 'smooth' })}
                      className="px-6 py-3 rounded-2xl bg-[#F36B21] text-white font-bold text-sm hover:bg-[#dc5b16] cursor-pointer shadow-md transition"
                    >
                      Order Now
                    </button>
                    <span className="text-xs text-[#D8B66B] font-semibold">
                      Min ₹{config?.minOrder0To5Km ?? 99} (0–5 km) &bull; ₹{config?.minOrder5To10Km ?? 249} (5–10 km) &bull; ₹{config?.minOrder10To18Km ?? 499} (10–18 km)
                    </span>
                  </div>
                </div>
                <div className="md:col-span-2 min-h-[200px] relative hidden md:block">
                  <img
                    src="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80"
                    alt="Signature royal biryani"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#30040B] via-[#30040B]/35 to-transparent" />
                </div>
              </div>
              <div className="gold-divider" />
            </section>

            {/* Section B: Food Categories Carousel with FROM ₹ badges */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-luxury text-xl font-bold text-[#4A0712]">Explore by Craving</h2>
                {selectedCategory && (
                  <button
                    onClick={() => setSelectedCategory('')}
                    className="text-xs font-bold text-[#F36B21] hover:underline cursor-pointer"
                  >
                    Clear category
                  </button>
                )}
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pt-1 pb-3">
                {LUXURY_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.query;
                  const matchingDeals = deals.filter(
                    (d) =>
                      String(d.name || '').toLowerCase().includes(cat.query) ||
                      String(d.category || '').toLowerCase().includes(cat.query)
                  );
                  const minPrice =
                    matchingDeals.length > 0
                      ? Math.min(...matchingDeals.map((d) => Number(d.price || 0)))
                      : null;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(active ? '' : cat.query)}
                      className={`relative shrink-0 w-24 p-2 pb-4 rounded-2xl border transition cursor-pointer flex flex-col items-center gap-1.5 ${
                        active
                          ? 'bg-[#4A0712] border-[#D8B66B] text-[#F0D9A0] shadow-md -translate-y-0.5'
                          : 'bg-white border-[#E9E1D8] text-[#292525] hover:border-[#D8B66B]'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold leading-none">{cat.label}</span>
                      <img
                        src={cat.img}
                        alt={cat.label}
                        loading="lazy"
                        className="w-16 h-16 rounded-xl object-cover border border-[#E9E1D8]"
                      />
                      <span className="absolute -bottom-2 px-2 py-0.5 rounded-full bg-[#4A0712] border border-[#D8B66B] text-[#F0D9A0] text-[9px] font-extrabold tracking-wide shadow-xs whitespace-nowrap">
                        {minPrice !== null ? `FROM ₹${minPrice}` : 'EXPLORE'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section C: Meals under ₹299 Quick-Add Grid */}
            {deals.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-luxury text-xl sm:text-2xl font-bold text-[#4A0712]">
                    Meals under ₹299
                  </h2>
                  <span className="text-xs font-bold text-[#650D1C]">
                    {deals.filter((d) => (!vegOnly || d.isVeg) && (!selectedCategory || `${d.name} ${d.category}`.toLowerCase().includes(selectedCategory))).length} dishes
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {deals
                    .filter((d) => (!vegOnly || d.isVeg) && (!selectedCategory || `${d.name} ${d.category}`.toLowerCase().includes(selectedCategory)))
                    .slice(0, 12)
                    .map((d) => {
                      const inCart = cart.find((c) => c.item.id === d.id);
                      const restStub = {
                        id: d.restaurantId,
                        name: d.restaurantName,
                        deliveryFee: d.deliveryFee,
                      };
                      const itemStub = {
                        id: d.id,
                        name: d.name,
                        price: d.price,
                        imageUrl: d.imageUrl,
                        isVeg: d.isVeg,
                      };
                      return (
                        <div key={d.id} className="space-y-1.5">
                          <div className="relative aspect-square rounded-2xl overflow-hidden border border-[#E9E1D8] bg-white">
                            {d.imageUrl ? (
                              <img src={d.imageUrl} alt={d.name} loading="lazy" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#F0D9A0]/35 text-[#4A0712]">
                                <ChefHat className="w-7 h-7" />
                              </div>
                            )}
                            {d.isBestseller && (
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/95 text-[#4A0712] text-[10px] font-extrabold shadow-xs">
                                Popular
                              </span>
                            )}
                            <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-lg bg-[#4A0712] text-[#F0D9A0] text-[10px] font-bold inline-flex items-center gap-0.5">
                              <Star className="w-2.5 h-2.5 fill-[#D8B66B] text-[#D8B66B]" /> {d.restaurantRating.toFixed(1)}
                            </span>
                            {inCart ? (
                              <div className="absolute bottom-2 right-2 flex items-center gap-1.5 bg-[#F36B21] text-white rounded-full px-2 py-1 text-[10px] font-extrabold shadow-md">
                                <button onClick={() => updateQty(d.id, -1)} className="cursor-pointer"><Minus className="w-3 h-3" /></button>
                                <span>{inCart.quantity}</span>
                                <button onClick={() => updateQty(d.id, 1)} className="cursor-pointer"><Plus className="w-3 h-3" /></button>
                              </div>
                            ) : (
                              <button
                                onClick={() => addToCart(restStub, itemStub)}
                                className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-[#F36B21] border border-[#E9E1D8] shadow-md flex items-center justify-center hover:scale-105 transition cursor-pointer"
                                title={`Add ${d.name}`}
                              >
                                <Plus className="w-4 h-4 stroke-[3]" />
                              </button>
                            )}
                          </div>
                          <div className="px-0.5">
                            <div className="text-[9px] uppercase font-bold text-[#89817E] truncate">{d.restaurantName}</div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className={`w-3 h-3 shrink-0 rounded-sm border flex items-center justify-center ${d.isVeg ? 'border-[#4A0712]' : 'border-[#B91C1C]'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${d.isVeg ? 'bg-[#D8B66B]' : 'bg-[#B91C1C]'}`} />
                              </span>
                              <span className="text-xs font-extrabold text-[#292525] truncate">{d.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="px-1.5 py-0.5 rounded bg-[#F0D9A0] text-[#30040B] text-[11px] font-black">₹{d.price}</span>
                              {d.originalPrice > d.price && (
                                <span className="text-[10px] text-[#89817E] line-through">₹{d.originalPrice}</span>
                              )}
                            </div>
                            <div className="text-[9.5px] font-bold text-[#650D1C] mt-0.5">
                              {d.discountPct > 0 ? `Save ${d.discountPct}% on Tasty` : '5% Tasty Cashback'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </section>
            )}

            {/* Coupons Strip */}
            {coupons.length > 0 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {coupons.map((c) => (
                  <div key={c.id} className="shrink-0 bg-white border border-dashed border-[#D8B66B] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#4A0712] text-[#F0D9A0] text-xs font-extrabold tracking-wide">{c.code}</span>
                    <span className="text-xs font-semibold text-[#292525]">{c.title}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Section D: Popular Restaurants */}
            <section id="restaurants-grid">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-luxury text-2xl font-bold text-[#4A0712]">Popular Restaurants</h2>
                  <p className="text-xs text-[#89817E]">
                    {loadingCatalog ? 'Loading approved kitchens...' : `${filteredRestaurants.length} curated kitchens in ${config?.launchCity || 'Chakdaha'}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'recommended', label: 'Recommended' },
                    { id: 'fastest', label: 'Fastest' },
                    { id: 'rating', label: 'Top Rated' },
                    { id: 'lowest_fee', label: 'Lowest Fee' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSortBy(s.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border shrink-0 cursor-pointer transition ${
                        sortBy === s.id
                          ? 'bg-[#4A0712] text-[#F0D9A0] border-[#D8B66B]'
                          : 'bg-white text-[#292525] border-[#E9E1D8] hover:border-[#D8B66B]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingCatalog ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="bg-white border border-[#E9E1D8] rounded-3xl overflow-hidden">
                      <div className="aspect-[16/10] w-full tasty-skeleton" />
                      <div className="p-4 space-y-2.5">
                        <div className="h-5 w-2/3 rounded tasty-skeleton" />
                        <div className="h-3.5 w-1/2 rounded tasty-skeleton" />
                        <div className="h-3 w-full rounded tasty-skeleton mt-3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredRestaurants.length === 0 ? (
                <div className="bg-white border border-[#E9E1D8] rounded-3xl p-10 text-center space-y-3 shadow-xs">
                  {restaurants.length > 0 && (debouncedSearch.trim() || selectedCategory || vegOnly) ? (
                    <>
                      <p className="text-[#292525] font-bold">No restaurants match your current filters.</p>
                      <button
                        onClick={() => { setSearch(''); setDebouncedSearch(''); setSelectedCategory(''); setVegOnly(false); }}
                        className="px-5 py-2.5 rounded-xl bg-[#F36B21] text-white text-sm font-bold hover:bg-[#dc5b16] cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    </>
                  ) : (
                    <>
                      <ChefHat className="w-10 h-10 text-[#D8B66B] mx-auto" />
                      <p className="text-[#4A0712] font-bold text-lg">No partner restaurants published yet.</p>
                      <p className="text-sm text-[#89817E]">
                        Sign in as Admin and open <strong className="text-[#4A0712]">Admin &rarr; Load Sample Catalog</strong> to publish luxury demo kitchens and dishes.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredRestaurants.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => openRestaurant(r)}
                      className="text-left bg-white border border-[#E9E1D8] rounded-3xl overflow-hidden hover:shadow-lg hover:border-[#D8B66B] hover:-translate-y-0.5 transition duration-200 cursor-pointer group"
                    >
                      <div className="aspect-[16/10] w-full bg-[#30040B]/10 relative overflow-hidden">
                        {r.imageUrl ? (
                          <img
                            src={r.imageUrl}
                            alt={r.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#4A0712] text-[#D8B66B] font-luxury font-bold text-4xl">
                            {r.name[0]}
                          </div>
                        )}
                        <div className="absolute top-3 left-3 flex gap-1.5">
                          {r.isSponsored && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#D8B66B] text-[#30040B] text-[10px] font-extrabold uppercase tracking-wide shadow-xs">
                              Sponsored
                            </span>
                          )}
                          {r.isVegOnly && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#4A0712] text-[#F0D9A0] border border-[#D8B66B]/60 text-[10px] font-bold">
                              Pure Veg
                            </span>
                          )}
                          {r.isFeatured && !r.isSponsored && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#30040B]/90 text-[#F0D9A0] text-[10px] font-bold">
                              Featured
                            </span>
                          )}
                        </div>
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-xl bg-[#30040B]/90 border border-[#D8B66B]/40 text-[#F0D9A0] text-xs font-bold shadow-xs">
                          {r.deliveryTimeMins || 30} mins
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-[#292525] text-lg truncate">{r.name}</h3>
                          <span className="px-2 py-0.5 rounded-lg bg-[#4A0712] text-[#F0D9A0] text-xs font-bold inline-flex items-center gap-0.5 shrink-0">
                            <Star className="w-3 h-3 fill-[#D8B66B] text-[#D8B66B]" /> {r.rating || 4.5}
                          </span>
                        </div>
                        <p className="text-sm text-[#89817E] truncate mt-0.5">{r.cuisine}</p>
                        <div className="flex items-center justify-between text-xs text-[#89817E] mt-3 pt-2.5 border-t border-[#E9E1D8]">
                          <span>{r.city}</span>
                          <span className="font-semibold text-[#4A0712]">₹{r.deliveryFee} delivery &bull; Min ₹{r.minOrder || 99}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Persistent Floating Cart Bar */}
      {cartCount > 0 && !cartOpen && view === 'storefront' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full px-5 py-3.5 rounded-2xl bg-[#4A0712] border border-[#D8B66B] text-white shadow-2xl flex items-center justify-between cursor-pointer hover:bg-[#30040B] transition"
          >
            <div className="text-left leading-tight">
              <div className="text-[11px] uppercase tracking-wider text-[#D8B66B] font-bold">
                {cartCount} {cartCount === 1 ? 'Item' : 'Items'} Added
              </div>
              <div className="font-extrabold text-base">₹{cartTotalPreview}</div>
            </div>
            <span className="px-4 py-2 rounded-xl bg-[#F36B21] text-white text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5">
              View Cart <ShoppingCart className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Luxury Deep Wine Footer */}
      <footer className="bg-[#30040B] border-t border-[#D8B66B]/30 text-white/80 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <strong className="font-luxury text-[#F0D9A0] text-sm tracking-wide">
              {config?.companyLegalName || 'Tasty Foods'}
            </strong>
            <span className="ml-2 text-white/60">
              &bull; FSSAI: {config?.fssaiCentralLicense || 'Pending'} &bull; GSTIN: {config?.gstin || 'Pending'}
            </span>
          </div>
          <div className="flex flex-wrap gap-4 font-semibold text-[#D8B66B]">
            <a href="/privacy-policy" className="hover:text-[#F0D9A0] inline-flex items-center gap-1">Privacy Policy <ExternalLink className="w-3 h-3" /></a>
            <a href="/terms" className="hover:text-[#F0D9A0]">Terms</a>
            <a href="/refund-policy" className="hover:text-[#F0D9A0]">Refunds</a>
            <a href="/delete-account" className="hover:text-[#F0D9A0]">Delete Account</a>
          </div>
        </div>
      </footer>

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#30040B]/60 backdrop-blur-[2px]">
          <div className="bg-[#F7F3EA] w-full max-w-md h-full flex flex-col shadow-2xl border-l border-[#D8B66B]/40">
            <div className="p-5 bg-[#4A0712] text-white border-b border-[#D8B66B]/40 flex items-center justify-between">
              <div>
                <h3 className="font-luxury font-bold text-xl text-[#F0D9A0]">Your Order</h3>
                {cart[0] && <p className="text-xs text-[#D8B66B]">From {cart[0].restaurantName}</p>}
              </div>
              <button onClick={() => setCartOpen(false)} className="p-2 hover:bg-[#30040B] rounded-xl cursor-pointer text-[#F0D9A0]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-[#89817E] text-sm space-y-2">
                  <ShoppingCart className="w-8 h-8 text-[#D8B66B] mx-auto" />
                  <p>Your cart is empty. Add dishes from a curated kitchen!</p>
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-2xl border border-[#E9E1D8] divide-y divide-[#E9E1D8]">
                    {cart.map((c) => (
                      <div key={c.item.id} className="flex items-center justify-between gap-3 p-3.5">
                        <div>
                          <div className="font-bold text-sm text-[#292525]">{c.item.name}</div>
                          <div className="text-xs text-[#89817E]">₹{c.item.price} each</div>
                        </div>
                        <div className="flex items-center gap-2 bg-[#4A0712] text-[#F0D9A0] rounded-xl px-2.5 py-1 text-xs font-bold">
                          <button onClick={() => updateQty(c.item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                          <span>{c.quantity}</span>
                          <button onClick={() => updateQty(c.item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    <input
                      placeholder="Coupon code (e.g. TASTY50)"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E1D8] focus:border-[#D8B66B] rounded-xl text-sm uppercase focus:outline-none"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                    />
                    <input
                      placeholder="Delivery Address"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E1D8] focus:border-[#D8B66B] rounded-xl text-sm focus:outline-none"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        placeholder="City"
                        className="px-3.5 py-2.5 bg-white border border-[#E9E1D8] focus:border-[#D8B66B] rounded-xl text-sm focus:outline-none"
                        value={addressCity}
                        onChange={(e) => setAddressCity(e.target.value)}
                      />
                      <input
                        placeholder="Pincode"
                        className="px-3.5 py-2.5 bg-white border border-[#E9E1D8] focus:border-[#D8B66B] rounded-xl text-sm focus:outline-none"
                        value={addressPincode}
                        onChange={(e) => setAddressPincode(e.target.value)}
                      />
                    </div>
                    <div className="bg-white border border-[#D8B66B] rounded-2xl p-3.5 space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-[#4A0712]">
                        <span>Distance: {distanceKm} km (max {maxKm} km)</span>
                        <span>{cartDeliveryFee === 0 ? 'FREE' : `₹${cartDeliveryFee}`}</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max={maxKm}
                        step="0.5"
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(Number(e.target.value))}
                        className="w-full accent-[#4A0712]"
                      />
                      <div className="text-[11px] font-medium text-[#89817E]">
                        {cartSubtotal >= freeMinOrder
                          ? `₹${freeMinOrder}+ unlocked: First ${freeKm} km FREE, then ₹${rateAfter}/km`
                          : `Add ₹${(freeMinOrder - cartSubtotal).toFixed(0)} more for first ${freeKm} km FREE delivery`}
                      </div>
                      {!meetsMinOrder && (
                        <div className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          Minimum order for {distanceKm} km is ₹{minOrderRequired}. Add ₹{(minOrderRequired - cartSubtotal).toFixed(0)} more.
                        </div>
                      )}
                    </div>
                    {user && walletBalance > 0 && (
                      <label className="flex items-center justify-between gap-2 bg-[#F0D9A0]/35 border border-[#D8B66B] rounded-xl px-3 py-2.5 text-xs font-bold text-[#4A0712] cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={useCashback}
                            onChange={(e) => setUseCashback(e.target.checked)}
                            className="accent-[#4A0712]"
                          />
                          Use Tasty Cashback (₹{walletBalance.toFixed(2)})
                        </span>
                        <span className="font-extrabold">-₹{Math.min(walletBalance, cartSubtotal).toFixed(2)}</span>
                      </label>
                    )}
                    <select
                      className="w-full px-3.5 py-2.5 border border-[#E9E1D8] rounded-xl text-sm bg-white focus:border-[#D8B66B] focus:outline-none"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="COD">Cash on Delivery (COD)</option>
                      <option value="UPI_RAZORPAY">
                        {config?.razorpayConfigured
                          ? 'UPI / Card / Netbanking (Razorpay)'
                          : 'UPI / Card (Razorpay — Pending KYC Keys)'}
                      </option>
                    </select>
                  </div>
                  <div className="bg-white border border-[#E9E1D8] rounded-2xl p-4 text-xs space-y-1.5 text-[#89817E]">
                    <div className="flex justify-between"><span>Item Subtotal</span><span className="text-[#292525] font-semibold">₹{cartSubtotal}</span></div>
                    {cashbackApplied > 0 && (
                      <div className="flex justify-between text-[#650D1C] font-bold"><span>Tasty Cashback Used</span><span>-₹{cashbackApplied.toFixed(2)}</span></div>
                    )}
                    <div className="flex justify-between gap-2"><span>Delivery ({deliveryRuleLabel})</span><span className="text-[#292525] font-semibold">₹{cartDeliveryFee}</span></div>
                    <div className="flex justify-between"><span>Platform Fee</span><span className="text-[#292525] font-semibold">₹{cartPlatformFee}</span></div>
                    <div className="flex justify-between"><span>GST (5% u/s 9(5))</span><span className="text-[#292525] font-semibold">₹{cartGstPreview}</span></div>
                    <div className="flex justify-between font-extrabold text-sm text-[#4A0712] pt-2 border-t border-[#E9E1D8]">
                      <span>Est. Total</span><span>₹{cartTotalPreview}</span>
                    </div>
                    {estCashbackEarn > 0 && (
                      <div className="text-[11px] font-bold text-[#650D1C] bg-[#F0D9A0]/30 border border-[#D8B66B]/50 rounded-lg px-2.5 py-1.5 mt-2">
                        Earn ₹{estCashbackEarn.toFixed(2)} Tasty Cashback on delivery!
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            {cart.length > 0 && (
              <div className="p-5 bg-white border-t border-[#E9E1D8]">
                <button
                  onClick={handleCheckout}
                  disabled={placingOrder || !meetsMinOrder}
                  className="w-full py-3.5 rounded-2xl bg-[#F36B21] text-white font-extrabold text-sm hover:bg-[#dc5b16] cursor-pointer disabled:opacity-60 shadow-md transition"
                >
                  {placingOrder
                    ? 'Placing Order...'
                    : !meetsMinOrder
                    ? `Add ₹${(minOrderRequired - cartSubtotal).toFixed(0)} more (${distanceKm} km min ₹${minOrderRequired})`
                    : user
                    ? `Place Order • ₹${cartTotalPreview}`
                    : 'Sign in & Place Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
