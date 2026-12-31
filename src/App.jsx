import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import {
  Search,
  ShoppingBag,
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
  ChevronDown,
  ChevronRight,
  Wallet,
  Leaf,
  Navigation,
  User,
  Home,
} from 'lucide-react';
import { auth, googleProvider, apiRequest } from './firebase';

const AdminConsole = lazy(() => import('./components/AdminConsole'));
const WhatsAppLoginPage = lazy(() => import('./components/WhatsAppLoginPage'));

const CATEGORIES = [
  { id: 'all', label: 'All', query: '', img: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=240&q=80' },
  { id: 'biryani', label: 'Biryani', query: 'biryani', img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=240&q=80' },
  { id: 'rolls', label: 'Rolls', query: 'roll', img: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=240&q=80' },
  { id: 'snacks', label: 'Snacks', query: 'snack', img: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=240&q=80' },
  { id: 'momos', label: 'Momo', query: 'momo', img: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=240&q=80' },
  { id: 'pizza', label: 'Pizza', query: 'pizza', img: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=240&q=80' },
  { id: 'burger', label: 'Burger', query: 'burger', img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=240&q=80' },
  { id: 'chinese', label: 'Chinese', query: 'noodle', img: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=240&q=80' },
  { id: 'desserts', label: 'Desserts', query: 'dessert', img: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=240&q=80' },
  { id: 'drinks', label: 'Drinks', query: 'tea', img: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=240&q=80' },
];

const ORDER_STEPS = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered'];

export default function App() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [view, setView] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname === '/login'
      ? 'login'
      : 'storefront'
  );
  const [toast, setToast] = useState(null);

  const [config, setConfig] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [deals, setDeals] = useState([]);
  const [banners, setBanners] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [bannerIdx, setBannerIdx] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [vegOnly, setVegOnly] = useState(false);
  const [showAllDeals, setShowAllDeals] = useState(false);
  const [activeRestaurant, setActiveRestaurant] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [cart, setCart] = useState([]);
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

  const effectiveBanners = useMemo(() => {
    if (banners.length > 0) return banners;
    const freeMin = Number(config?.freeDeliveryMinOrder ?? 399);
    const freeKmVal = Number(config?.freeDeliveryKm ?? 5);
    const cbPct = Number(config?.cashbackPct ?? 5);
    return [
      {
        id: 'launch-1',
        badge: 'TASTY CHAKDAHA OFFER',
        title: `${freeKmVal} KM FREE DELIVERY`,
        subtitle: `On orders ₹${freeMin}+ • Earn ${cbPct}% Tasty Cashback`,
        imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80',
      },
      {
        id: 'launch-2',
        badge: '0% COMMISSION KITCHENS',
        title: 'MEALS UNDER ₹299',
        subtitle: 'Fresh local favorites across 18 km zone',
        imageUrl: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=900&q=80',
      },
    ];
  }, [banners, config]);

  useEffect(() => {
    if (effectiveBanners.length <= 1) return;
    const t = setInterval(() => {
      setBannerIdx((i) => (i + 1) % effectiveBanners.length);
    }, 5000);
    return () => clearInterval(t);
  }, [effectiveBanners.length]);

  const standaloneUrl = useMemo(() => {
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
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
      const [cfg, rest, cp, dl, bn] = await Promise.all([
        fetch('/api/config').then((r) => r.json()),
        fetch('/api/catalog/restaurants').then((r) => r.json()),
        fetch('/api/catalog/coupons').then((r) => r.json()),
        fetch('/api/catalog/deals?maxPrice=299').then((r) => r.json()).catch(() => ({ deals: [] })),
        fetch('/api/catalog/banners').then((r) => r.json()).catch(() => ({ banners: [] })),
      ]);
      setConfig(cfg);
      setRestaurants(rest.restaurants || []);
      setCoupons(cp.coupons || []);
      setDeals(dl.deals || []);
      setBanners(bn.banners || []);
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
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          notify('Welcome to Tasty! Signed in successfully.');
          setView('storefront');
          if (window.location.pathname === '/login') window.history.replaceState({}, '', '/');
        }
      })
      .catch((err) => {
        const code = err?.code || 'auth/error';
        setAuthError(`Google Sign-In failed (${code}). Please try again in Chrome.`);
      });

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const synced = await apiRequest('/api/me/sync', { method: 'POST', body: JSON.stringify({}) });
          const adminFlag = Boolean(synced.isAdmin);
          setIsAdmin(adminFlag);
          loadMyOrders();
          setView((prev) => {
            if (prev === 'login') {
              if (window.location.pathname === '/login') window.history.replaceState({}, '', '/');
              return adminFlag ? 'admin' : 'storefront';
            }
            return prev;
          });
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
  }, [loadCatalog, loadMyOrders, notify]);

  async function handleRedirectSignIn() {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const code = err?.code || 'auth/error';
      setAuthError(`Redirect Sign-In failed (${code}). Please open this link directly in Chrome.`);
      setAuthLoading(false);
    }
  }

  async function handleSignIn() {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Welcome to Tasty! Signed in successfully.');
      if (window.location.pathname === '/login') window.history.replaceState({}, '', '/');
    } catch (err) {
      const code = err?.code || 'auth/error';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        setAuthError(`Popup blocked (${code}). Switching to mobile redirect sign-in...`);
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          const rCode = redirErr?.code || 'auth/error';
          setAuthError(`Sign-In blocked (${rCode}). Please open directly in Chrome and tap "Mobile Redirect Sign-In".`);
        }
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-In window was closed. Tap again or use "Mobile Redirect Sign-In" below.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(`Domain not authorized (${window.location.hostname}). Contact admin.`);
      } else {
        setAuthError(`Google Sign-In error (${code}). Tap "Mobile Redirect Sign-In" below.`);
      }
    } finally {
      setAuthLoading(false);
    }
  }

  function openLoginPage() {
    setView('login');
    if (window.location.pathname !== '/login') window.history.replaceState({}, '', '/login');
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
    useCashback && walletBalance > 0 ? Math.min(walletBalance, cartSubtotal) : 0;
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
      openLoginPage();
      return;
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

  const filteredDeals = useMemo(() => {
    const q = (debouncedSearch || selectedCategory).trim().toLowerCase();
    return deals.filter((d) => {
      if (vegOnly && !d.isVeg) return false;
      if (!q) return true;
      return `${d.name} ${d.category} ${d.restaurantName}`.toLowerCase().includes(q);
    });
  }, [deals, vegOnly, debouncedSearch, selectedCategory]);

  if (view === 'login') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center text-[#FC8019] text-sm font-bold">
            Loading Tasty Login...
          </div>
        }
      >
        <WhatsAppLoginPage
          config={config}
          onGoogleSignIn={handleSignIn}
          onGoogleRedirectSignIn={handleRedirectSignIn}
          authError={authError}
          authLoading={authLoading}
          onNotify={notify}
          onBack={() => {
            setView('storefront');
            if (window.location.pathname === '/login') window.history.replaceState({}, '', '/');
          }}
          onSuccess={() => {
            setView('storefront');
            if (window.location.pathname === '/login') window.history.replaceState({}, '', '/');
          }}
        />
      </Suspense>
    );
  }

  const activeBanner = effectiveBanners[bannerIdx % effectiveBanners.length];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] text-[#282C3F]">
      {/* Compact Crisp White Sticky Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#EAECEF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
              className="flex items-center gap-2 cursor-pointer shrink-0"
            >
              <div className="w-8 h-8 rounded-xl bg-[#FC8019] text-white flex items-center justify-center font-black text-base shadow-sm">
                T
              </div>
              <span className="font-extrabold text-lg tracking-tight text-[#1C1C1C]">
                {config?.brandName || 'Tasty'}
              </span>
            </button>

            <button
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl hover:bg-[#F8F9FB] transition cursor-pointer min-w-0 max-w-[190px] sm:max-w-[260px]"
              title="Change delivery location & distance"
            >
              <span className="w-5 h-5 rounded-full bg-[#FFF3E8] text-[#FC8019] flex items-center justify-center shrink-0">
                <Navigation className="w-3 h-3 fill-current" />
              </span>
              <span className="text-xs font-bold text-[#1C1C1C] truncate">
                {addressCity || config?.launchCity || 'Chakdaha'}
              </span>
              <span className="hidden sm:inline text-[11px] text-[#686B78] truncate">
                &bull; {maxKm} km
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#686B78] shrink-0" />
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            <button
              onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
              className={`px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer transition ${
                view === 'storefront' ? 'bg-[#FFF3E8] text-[#FC8019]' : 'text-[#686B78] hover:text-[#1C1C1C]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5"><Store className="w-4 h-4" /> Explore</span>
            </button>
            {user && (
              <button
                onClick={() => { setView('orders'); loadMyOrders(); }}
                className={`px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer transition ${
                  view === 'orders' ? 'bg-[#FFF3E8] text-[#FC8019]' : 'text-[#686B78] hover:text-[#1C1C1C]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><Receipt className="w-4 h-4" /> Orders</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => setView('admin')}
                className={`px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer transition ${
                  view === 'admin' ? 'bg-[#1C1C1C] text-white' : 'text-[#1C1C1C] bg-[#F8F9FB] border border-[#EAECEF] hover:bg-[#EAECEF]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#FC8019]" /> Admin</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCartOpen(true)}
              className="hidden sm:inline-flex relative items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAECEF] bg-white text-sm font-bold text-[#1C1C1C] hover:border-[#FC8019] cursor-pointer transition"
            >
              <ShoppingBag className="w-4 h-4 text-[#FC8019]" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] bg-[#FC8019] text-white rounded-full font-extrabold leading-none">
                  {cartCount}
                </span>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <span className="w-7 h-7 rounded-full bg-[#FC8019] text-white text-xs font-extrabold flex items-center justify-center">
                  {(user.displayName || user.email || 'T')[0].toUpperCase()}
                </span>
                <button
                  onClick={() => signOut(auth)}
                  className="p-1.5 rounded-xl text-[#686B78] hover:text-[#1C1C1C] hover:bg-[#F8F9FB] cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={openLoginPage}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FC8019] text-white text-xs sm:text-sm font-bold hover:bg-[#E06B0D] cursor-pointer shadow-xs transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {(authError || (isEmbedded && !user)) && (
        <div className="bg-[#FFF3E8] border-b border-[#FFD6B5] px-4 py-2 text-center text-xs font-semibold text-[#1C1C1C]">
          <span className="inline-flex items-center gap-2 flex-wrap justify-center">
            <AlertCircle className="w-4 h-4 text-[#FC8019]" />
            {authError || 'Using an embedded preview? Open directly in a browser tab for Google Sign-In.'}
            <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline text-[#FC8019]">
              Open in Browser
            </a>
          </span>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-3 rounded-2xl shadow-lg border text-sm font-bold flex items-center gap-2 tasty-fade-in ${
          toast.type === 'error'
            ? 'bg-[#1C1C1C] border-[#E23744] text-rose-200'
            : 'bg-[#1C1C1C] border-[#1BA672] text-white'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 text-[#E23744]" /> : <CheckCircle2 className="w-4 h-4 text-[#1BA672]" />}
          {toast.message}
        </div>
      )}

      {/* Curved Coral Orange Search + Banner Header (QuickLyt-style, Home only) */}
      {view === 'storefront' && !activeRestaurant && (
        <section className="bg-gradient-to-b from-[#FC8019] to-[#F26B1D] rounded-b-[28px] shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-4 space-y-3">
            {/* Search Pill + VEG Toggle Switch */}
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#FC8019] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder='Search for "biryani", rolls, pizza...'
                  className="w-full pl-11 pr-4 py-2.5 rounded-full bg-white text-[#1C1C1C] placeholder:text-[#686B78] text-sm font-medium focus:outline-none shadow-sm"
                />
              </div>
              <button
                onClick={() => setVegOnly((v) => !v)}
                className="shrink-0 h-[42px] px-3 rounded-2xl bg-white shadow-sm flex flex-col items-center justify-center cursor-pointer transition"
                aria-pressed={vegOnly}
                title="Toggle Pure Veg"
              >
                <span className={`inline-flex items-center gap-0.5 text-[9px] font-black leading-none ${vegOnly ? 'text-[#1BA672]' : 'text-[#282C3F]'}`}>
                  <Leaf className="w-2.5 h-2.5" /> VEG
                </span>
                <span className={`mt-1 w-8 h-4 rounded-full p-0.5 flex items-center transition ${vegOnly ? 'bg-[#1BA672] justify-end' : 'bg-[#D6DAE0] justify-start'}`}>
                  <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            </div>

            {/* Promo Banner Carousel */}
            {activeBanner && (
              <div className="relative overflow-hidden rounded-2xl bg-[#1C1C1C] text-white shadow-md min-h-[138px] sm:min-h-[172px] grid sm:grid-cols-5">
                <div className="sm:col-span-3 p-4 sm:p-7 flex flex-col justify-center space-y-1.5 sm:space-y-2.5 relative z-10">
                  {activeBanner.badge && (
                    <span className="w-fit px-2.5 py-0.5 rounded-full bg-[#FFE066] text-[#1C1C1C] text-[10px] font-black uppercase tracking-wide">
                      {activeBanner.badge}
                    </span>
                  )}
                  <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                    {activeBanner.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-white/80 line-clamp-2">
                    {activeBanner.subtitle}
                  </p>
                  <button
                    onClick={() => document.getElementById('restaurants-grid')?.scrollIntoView({ behavior: 'smooth' })}
                    className="w-fit mt-1 px-4 py-1.5 sm:py-2 rounded-full bg-[#FC8019] text-white text-[11px] sm:text-xs font-extrabold uppercase tracking-wide hover:bg-[#E06B0D] cursor-pointer transition"
                  >
                    Order Now
                  </button>
                </div>
                <div className="hidden sm:block sm:col-span-2 relative">
                  <img
                    src={activeBanner.imageUrl}
                    alt={activeBanner.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#1C1C1C] via-[#1C1C1C]/35 to-transparent" />
                </div>
              </div>
            )}

            {/* Carousel Dots */}
            {effectiveBanners.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {effectiveBanners.map((b, idx) => (
                  <button
                    key={b.id}
                    onClick={() => setBannerIdx(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === bannerIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/45'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-28">
        {view === 'admin' && isAdmin ? (
          <Suspense
            fallback={
              <div className="bg-white border border-[#EAECEF] rounded-2xl p-10 text-center text-sm font-semibold text-[#686B78]">
                Loading Admin Console...
              </div>
            }
          >
            <AdminConsole onNotify={notify} onCatalogChanged={loadCatalog} />
          </Suspense>
        ) : view === 'orders' ? (
          <div className="space-y-4 tasty-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold text-[#1C1C1C]">My Orders</h2>
                {walletBalance > 0 && (
                  <p className="text-xs font-bold text-[#1BA672] inline-flex items-center gap-1 mt-1">
                    <Wallet className="w-3.5 h-3.5" /> Tasty Cashback Wallet: ₹{walletBalance.toFixed(2)}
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAECEF] bg-white text-xs font-bold text-[#1C1C1C] hover:border-[#FC8019] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign out all devices
                </button>
              )}
            </div>

            {myOrders.length === 0 ? (
              <div className="bg-white border border-[#EAECEF] rounded-2xl p-10 text-center space-y-3 tasty-card-shadow">
                <p className="font-bold text-[#1C1C1C]">No orders yet.</p>
                <p className="text-sm text-[#686B78]">Explore Chakdaha kitchens to place your first order.</p>
                <button
                  onClick={() => setView('storefront')}
                  className="px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-bold hover:bg-[#E06B0D] cursor-pointer"
                >
                  Explore Restaurants
                </button>
              </div>
            ) : myOrders.map((o) => {
              const stepIdx = ORDER_STEPS.indexOf(o.orderStatus);
              const canCancel = ['placed', 'accepted'].includes(o.orderStatus);
              return (
                <div key={o.id} className="bg-white border border-[#EAECEF] rounded-2xl p-5 tasty-card-shadow space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-[#1C1C1C]">
                        {o.restaurantName}{' '}
                        <span className="text-[#686B78] font-medium text-xs">({o.orderNumber})</span>
                      </div>
                      <div className="text-xs text-[#686B78] mt-0.5">
                        {o.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase border ${
                      o.orderStatus === 'cancelled'
                        ? 'bg-rose-50 text-[#E23744] border-rose-200'
                        : o.orderStatus === 'delivered'
                        ? 'bg-[#E8F7F1] text-[#158059] border-[#B7E4D0]'
                        : 'bg-[#FFF3E8] text-[#E06B0D] border-[#FFD6B5]'
                    }`}>
                      {o.orderStatus.replace('_', ' ')}
                    </span>
                  </div>

                  {o.orderStatus !== 'cancelled' && stepIdx >= 0 && (
                    <div className="flex items-center gap-1 pt-1">
                      {ORDER_STEPS.map((st, idx) => (
                        <div key={st} className="flex-1 flex flex-col gap-1">
                          <div className={`h-1.5 rounded-full ${idx <= stepIdx ? 'bg-[#FC8019]' : 'bg-[#EAECEF]'}`} />
                          <span className={`text-[9px] uppercase font-bold truncate ${idx <= stepIdx ? 'text-[#FC8019]' : 'text-[#686B78]'}`}>
                            {st.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#686B78] pt-3 border-t border-[#EAECEF]">
                    <div className="flex flex-wrap items-center gap-3">
                      {o.dropOtp && (
                        <span>
                          Drop OTP: <strong className="text-[#158059] bg-[#E8F7F1] px-2 py-0.5 rounded-lg border border-[#B7E4D0]">{o.dropOtp}</strong>
                        </span>
                      )}
                      {o.riderName && <span>Rider: <strong className="text-[#1C1C1C]">{o.riderName}</strong></span>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span>
                        GST (5%) ₹{o.gstAmount} &bull; Total <strong className="text-[#1C1C1C] text-sm">₹{o.totalAmount}</strong>
                      </span>
                      {canCancel && (
                        <button
                          onClick={() => handleCancelOrder(o)}
                          disabled={cancellingId === o.id}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 text-[#E23744] bg-rose-50 text-xs font-bold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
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
          <div className="space-y-5 tasty-fade-in">
            <button onClick={() => setActiveRestaurant(null)} className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer">
              &larr; Back to all restaurants
            </button>
            <div className="bg-white border border-[#EAECEF] rounded-3xl overflow-hidden tasty-card-shadow">
              <div className="h-52 sm:h-64 bg-[#1C1C1C] relative">
                {activeRestaurant.imageUrl && (
                  <img src={activeRestaurant.imageUrl} alt={activeRestaurant.name} className="w-full h-full object-cover" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end p-6">
                  <div className="text-white">
                    <h1 className="text-2xl sm:text-3xl font-extrabold">{activeRestaurant.name}</h1>
                    <p className="text-sm text-white/85 mt-0.5">{activeRestaurant.cuisine} &bull; {activeRestaurant.city}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-2.5 text-xs font-bold">
                      <span className="px-2 py-0.5 rounded-lg bg-[#1BA672] text-white inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" /> {activeRestaurant.rating || 4.5}
                      </span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {activeRestaurant.deliveryTimeMins || 30} mins</span>
                      <span className="text-white/80">FSSAI: {activeRestaurant.fssaiNumber || 'Verified'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {loadingMenu ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="bg-white border border-[#EAECEF] rounded-2xl p-4 h-32 tasty-skeleton" />
                ))}
              </div>
            ) : menuItems.length === 0 ? (
              <div className="bg-white border border-[#EAECEF] rounded-2xl p-10 text-center text-[#686B78]">
                No dishes listed yet for {activeRestaurant.name}.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {menuItems.map((item) => {
                  const inCart = cart.find((c) => c.item.id === item.id);
                  return (
                    <div key={item.id} className="bg-white border border-[#EAECEF] rounded-2xl p-4 flex justify-between gap-3 tasty-card-shadow">
                      <div className="min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center ${item.isVeg ? 'border-[#1BA672]' : 'border-[#E23744]'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${item.isVeg ? 'bg-[#1BA672]' : 'bg-[#E23744]'}`} />
                            </span>
                            {item.isBestseller && <span className="text-[10px] font-extrabold uppercase text-[#FC8019]">Bestseller</span>}
                          </div>
                          <h3 className="font-bold text-[#1C1C1C] mt-1.5">{item.name}</h3>
                          <p className="text-xs text-[#686B78] mt-0.5 line-clamp-2">{item.description}</p>
                        </div>
                        <div className="font-extrabold text-[#1C1C1C] text-base mt-3">₹{item.price}</div>
                      </div>
                      <div className="flex flex-col items-center justify-between shrink-0 w-24">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} loading="lazy" className="w-24 h-24 rounded-xl object-cover border border-[#EAECEF]" />
                        ) : (
                          <div className="w-24 h-24 rounded-xl bg-[#FFF3E8] border border-[#FFD6B5]" />
                        )}
                        {!item.isAvailable ? (
                          <span className="mt-2 text-[11px] font-semibold text-[#686B78]">Sold out</span>
                        ) : inCart ? (
                          <div className="mt-2 w-full flex items-center justify-between bg-[#FC8019] text-white rounded-xl px-2.5 py-1.5 text-xs font-extrabold shadow-xs">
                            <button onClick={() => updateQty(item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                            <span>{inCart.quantity}</span>
                            <button onClick={() => updateQty(item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <button
                            onClick={() => addToCart(activeRestaurant, item)}
                            className="mt-2 w-full py-1.5 rounded-xl bg-white border border-[#FC8019] text-[#FC8019] font-extrabold text-xs hover:bg-[#FFF3E8] cursor-pointer transition"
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
          <div className="space-y-6 tasty-fade-in">
            {/* Categories Strip with Overlapping Orange FROM ₹ Pills */}
            <section>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pt-1 pb-3">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.query;
                  const matchingDeals = deals.filter(
                    (d) =>
                      !cat.query ||
                      String(d.name || '').toLowerCase().includes(cat.query) ||
                      String(d.category || '').toLowerCase().includes(cat.query)
                  );
                  const minPrice =
                    cat.query && matchingDeals.length > 0
                      ? Math.min(...matchingDeals.map((d) => Number(d.price || 0)))
                      : null;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(active && cat.query ? '' : cat.query)}
                      className={`relative shrink-0 w-[86px] p-1.5 pb-4 rounded-2xl border transition cursor-pointer flex flex-col items-center gap-1 tasty-card-shadow ${
                        active
                          ? 'bg-[#FFF3E8] border-[#FC8019] text-[#FC8019] -translate-y-0.5'
                          : 'bg-white border-[#EAECEF] text-[#1C1C1C] hover:border-[#FC8019]/60'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold leading-tight">{cat.label}</span>
                      <img src={cat.img} alt={cat.label} loading="lazy" className="w-16 h-16 rounded-xl object-cover" />
                      {cat.id !== 'all' && (
                        <span className="absolute -bottom-2 px-2 py-0.5 rounded-full bg-[#FC8019] text-white text-[9px] font-extrabold tracking-wide shadow-xs whitespace-nowrap">
                          {minPrice !== null ? `FROM ₹${minPrice}` : 'EXPLORE'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* QuickLyt-Style "Meals under ₹299" 2-Row Horizontal Grid (Mobile) / 6-Col (Desktop) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1C1C]">Meals under ₹299</h2>
                {filteredDeals.length > 6 && (
                  <button
                    onClick={() => setShowAllDeals((v) => !v)}
                    className="inline-flex items-center text-xs font-bold text-[#FC8019] cursor-pointer"
                  >
                    {showAllDeals ? 'Show less' : 'See All'} <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {loadingCatalog ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="space-y-2">
                      <div className="aspect-square rounded-2xl tasty-skeleton" />
                      <div className="h-3 w-2/3 rounded tasty-skeleton" />
                      <div className="h-3.5 w-1/2 rounded tasty-skeleton" />
                    </div>
                  ))}
                </div>
              ) : filteredDeals.length === 0 ? (
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-6 text-center text-xs font-semibold text-[#686B78] tasty-card-shadow">
                  No live dishes under ₹299 yet. Sign in as Admin and click <strong className="text-[#FC8019]">Load Sample Catalog</strong> to display real dishes here!
                </div>
              ) : (
                <div
                  className={
                    showAllDeals
                      ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5'
                      : 'grid grid-rows-2 grid-flow-col auto-cols-[142px] sm:grid-flow-row sm:grid-rows-none sm:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto no-scrollbar pb-1'
                  }
                >
                  {(showAllDeals ? filteredDeals : filteredDeals.slice(0, 12)).map((d) => {
                    const inCart = cart.find((c) => c.item.id === d.id);
                    const restStub = { id: d.restaurantId, name: d.restaurantName, deliveryFee: d.deliveryFee };
                    const itemStub = { id: d.id, name: d.name, price: d.price, imageUrl: d.imageUrl, isVeg: d.isVeg };
                    return (
                      <div key={d.id} className="bg-white border border-[#EAECEF] rounded-2xl p-1.5 pb-2.5 tasty-card-shadow space-y-1.5">
                        <div className="relative aspect-square rounded-xl overflow-hidden bg-[#F8F9FB]">
                          {d.imageUrl ? (
                            <img src={d.imageUrl} alt={d.name} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-[#FFF3E8]" />
                          )}
                          {d.isBestseller && (
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-white text-[#1C1C1C] text-[9.5px] font-extrabold shadow-xs">
                              Popular
                            </span>
                          )}
                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#1BA672] text-white text-[9.5px] font-extrabold inline-flex items-center gap-0.5 shadow-xs">
                            <Star className="w-2.5 h-2.5 fill-current" /> {d.restaurantRating.toFixed(1)}
                          </span>
                          {inCart ? (
                            <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 bg-[#FC8019] text-white rounded-full px-1.5 py-0.5 text-[10px] font-extrabold shadow-md">
                              <button onClick={() => updateQty(d.id, -1)} className="cursor-pointer"><Minus className="w-3 h-3" /></button>
                              <span>{inCart.quantity}</span>
                              <button onClick={() => updateQty(d.id, 1)} className="cursor-pointer"><Plus className="w-3 h-3" /></button>
                            </div>
                          ) : (
                            <button
                              onClick={() => addToCart(restStub, itemStub)}
                              className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-white text-[#FC8019] shadow-md flex items-center justify-center hover:scale-105 transition cursor-pointer"
                              title={`Add ${d.name}`}
                            >
                              <Plus className="w-4 h-4 stroke-[3]" />
                            </button>
                          )}
                        </div>
                        <div className="px-1">
                          <div className="text-[9px] uppercase font-bold text-[#686B78] truncate">{d.restaurantName}</div>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className={`w-3 h-3 shrink-0 rounded-sm border flex items-center justify-center ${d.isVeg ? 'border-[#1BA672]' : 'border-[#E23744]'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${d.isVeg ? 'bg-[#1BA672]' : 'bg-[#E23744]'}`} />
                            </span>
                            <span className="text-xs font-extrabold text-[#1C1C1C] truncate">{d.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="px-1.5 py-0.5 rounded bg-[#FFE066] text-[#1C1C1C] text-[11px] font-black">₹{d.price}</span>
                            {d.originalPrice > d.price && (
                              <span className="text-[10px] text-[#686B78] line-through">₹{d.originalPrice}</span>
                            )}
                          </div>
                          <div className="text-[9.5px] font-bold text-[#E06B0D] mt-0.5">
                            {d.discountPct > 0 ? `Save ${d.discountPct}% on Tasty` : '5% Tasty Cashback'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Coupons Strip */}
            {coupons.length > 0 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {coupons.map((c) => (
                  <div key={c.id} className="shrink-0 bg-white border border-dashed border-[#FC8019] rounded-2xl px-4 py-2.5 flex items-center gap-3 tasty-card-shadow">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FFF3E8] text-[#E06B0D] text-xs font-black tracking-wide">{c.code}</span>
                    <span className="text-xs font-semibold text-[#282C3F]">{c.title}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Popular Restaurants Grid */}
            <section id="restaurants-grid">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1C1C]">Popular Restaurants</h2>
                  <p className="text-xs text-[#686B78]">
                    {loadingCatalog ? 'Loading kitchens...' : `${filteredRestaurants.length} open near ${config?.launchCity || 'Chakdaha'}`}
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
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 cursor-pointer transition ${
                        sortBy === s.id
                          ? 'bg-[#1C1C1C] text-white border-[#1C1C1C]'
                          : 'bg-white text-[#282C3F] border-[#EAECEF] hover:border-[#FC8019]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingCatalog ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden">
                      <div className="aspect-[16/10] w-full tasty-skeleton" />
                      <div className="p-4 space-y-2">
                        <div className="h-5 w-2/3 rounded tasty-skeleton" />
                        <div className="h-3.5 w-1/2 rounded tasty-skeleton" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredRestaurants.length === 0 ? (
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-10 text-center space-y-3 tasty-card-shadow">
                  {restaurants.length > 0 && (debouncedSearch.trim() || selectedCategory || vegOnly) ? (
                    <>
                      <p className="text-[#1C1C1C] font-bold">No restaurants match your current filters.</p>
                      <button
                        onClick={() => { setSearch(''); setDebouncedSearch(''); setSelectedCategory(''); setVegOnly(false); }}
                        className="px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-bold hover:bg-[#E06B0D] cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-[#1C1C1C] font-extrabold text-base">No partner restaurants published yet.</p>
                      <p className="text-sm text-[#686B78]">
                        Sign in as Admin and open <strong className="text-[#FC8019]">Admin &rarr; Load Sample Catalog</strong> to publish kitchens and dishes.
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
                      className="text-left bg-white border border-[#EAECEF] rounded-2xl overflow-hidden tasty-card-shadow tasty-card-shadow-hover hover:-translate-y-0.5 transition duration-200 cursor-pointer group"
                    >
                      <div className="aspect-[16/10] w-full bg-[#F8F9FB] relative overflow-hidden">
                        {r.imageUrl ? (
                          <img src={r.imageUrl} alt={r.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#FFF3E8] text-[#FC8019] font-black text-4xl">{r.name[0]}</div>
                        )}
                        <div className="absolute top-3 left-3 flex gap-1.5">
                          {r.isSponsored && <span className="px-2.5 py-0.5 rounded-full bg-[#FFE066] text-[#1C1C1C] text-[10px] font-black uppercase">Sponsored</span>}
                          {r.isVegOnly && <span className="px-2.5 py-0.5 rounded-full bg-[#1BA672] text-white text-[10px] font-bold">Pure Veg</span>}
                        </div>
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-xl bg-white/95 text-[#1C1C1C] text-xs font-extrabold shadow-xs">
                          {r.deliveryTimeMins || 30} mins
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-extrabold text-[#1C1C1C] text-lg truncate">{r.name}</h3>
                          <span className="px-2 py-0.5 rounded-lg bg-[#1BA672] text-white text-xs font-bold inline-flex items-center gap-0.5 shrink-0">
                            <Star className="w-3 h-3 fill-current" /> {r.rating || 4.5}
                          </span>
                        </div>
                        <p className="text-sm text-[#686B78] truncate mt-0.5">{r.cuisine}</p>
                        <div className="flex items-center justify-between text-xs text-[#686B78] mt-3 pt-2.5 border-t border-[#EAECEF]">
                          <span>{r.city}</span>
                          <span className="font-bold text-[#1C1C1C]">₹{r.deliveryFee} delivery &bull; Min ₹{r.minOrder || 99}</span>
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

      {/* Floating Cart Pill (above mobile bottom nav) */}
      {cartCount > 0 && !cartOpen && view === 'storefront' && (
        <div className="fixed bottom-[70px] md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full px-5 py-3 rounded-2xl bg-[#1BA672] text-white shadow-xl flex items-center justify-between cursor-pointer hover:bg-[#158059] transition"
          >
            <div className="text-left leading-tight">
              <div className="text-[11px] font-bold opacity-90">
                {cartCount} {cartCount === 1 ? 'Item' : 'Items'} Added
              </div>
              <div className="font-extrabold text-base">₹{cartTotalPreview}</div>
            </div>
            <span className="font-extrabold text-sm inline-flex items-center gap-1.5">
              View Cart <ShoppingBag className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}

      {/* Clean White Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EAECEF] h-[60px] flex items-center justify-around px-2 shadow-[0_-4px_18px_rgba(28,28,28,0.06)]">
        <button
          onClick={() => { setView('storefront'); setActiveRestaurant(null); }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${view === 'storefront' ? 'text-[#FC8019]' : 'text-[#686B78]'}`}
        >
          <Home className="w-5 h-5" />
          <span>Explore</span>
        </button>
        <button
          onClick={() => setCartOpen(true)}
          className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#686B78] cursor-pointer"
        >
          <ShoppingBag className="w-5 h-5" />
          {cartCount > 0 && (
            <span className="absolute -top-1 right-0 px-1.5 py-0.2 bg-[#FC8019] text-white text-[9px] font-black rounded-full leading-tight">
              {cartCount}
            </span>
          )}
          <span>Cart</span>
        </button>
        <button
          onClick={() => {
            if (!user) { openLoginPage(); return; }
            setView('orders');
            loadMyOrders();
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${view === 'orders' ? 'text-[#FC8019]' : 'text-[#686B78]'}`}
        >
          <Receipt className="w-5 h-5" />
          <span>Orders</span>
        </button>
        <button
          onClick={() => {
            if (isAdmin) setView('admin');
            else if (!user) openLoginPage();
            else setView('orders');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${view === 'admin' ? 'text-[#FC8019]' : 'text-[#686B78]'}`}
        >
          {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
          <span>{isAdmin ? 'Admin' : user ? 'Account' : 'Login'}</span>
        </button>
      </nav>

      {/* Clean White Footer */}
      <footer className="bg-white border-t border-[#EAECEF] text-[#686B78] pb-16 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <strong className="text-[#1C1C1C]">{config?.companyLegalName || 'Tasty Foods'}</strong>
            <span className="ml-2">&bull; FSSAI: {config?.fssaiCentralLicense || 'Pending'} &bull; GSTIN: {config?.gstin || 'Pending'}</span>
          </div>
          <div className="flex flex-wrap gap-4 font-semibold text-[#282C3F]">
            <a href="/privacy-policy" className="hover:text-[#FC8019] inline-flex items-center gap-1">Privacy Policy <ExternalLink className="w-3 h-3" /></a>
            <a href="/terms" className="hover:text-[#FC8019]">Terms</a>
            <a href="/refund-policy" className="hover:text-[#FC8019]">Refunds</a>
            <a href="/delete-account" className="hover:text-[#FC8019]">Delete Account</a>
          </div>
        </div>
      </footer>

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
          <div className="bg-[#F8F9FB] w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="p-5 bg-white border-b border-[#EAECEF] flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-[#1C1C1C]">Your Cart</h3>
                {cart[0] && <p className="text-xs text-[#686B78]">From {cart[0].restaurantName}</p>}
              </div>
              <button onClick={() => setCartOpen(false)} className="p-2 hover:bg-[#F8F9FB] rounded-xl cursor-pointer text-[#1C1C1C]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-[#686B78] text-sm space-y-2">
                  <ShoppingBag className="w-8 h-8 text-[#FC8019] mx-auto" />
                  <p>Your cart is empty. Add dishes to get started!</p>
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-2xl border border-[#EAECEF] divide-y divide-[#EAECEF]">
                    {cart.map((c) => (
                      <div key={c.item.id} className="flex items-center justify-between gap-3 p-3.5">
                        <div>
                          <div className="font-bold text-sm text-[#1C1C1C]">{c.item.name}</div>
                          <div className="text-xs text-[#686B78]">₹{c.item.price} each</div>
                        </div>
                        <div className="flex items-center gap-2 bg-[#FFF3E8] text-[#FC8019] rounded-xl px-2.5 py-1 text-xs font-extrabold">
                          <button onClick={() => updateQty(c.item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                          <span>{c.quantity}</span>
                          <button onClick={() => updateQty(c.item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    <input placeholder="Coupon code (e.g. TASTY50)" className="w-full px-3.5 py-2.5 bg-white border border-[#EAECEF] focus:border-[#FC8019] rounded-xl text-sm uppercase focus:outline-none" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
                    <input placeholder="Delivery Address" className="w-full px-3.5 py-2.5 bg-white border border-[#EAECEF] focus:border-[#FC8019] rounded-xl text-sm focus:outline-none" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="City" className="px-3.5 py-2.5 bg-white border border-[#EAECEF] focus:border-[#FC8019] rounded-xl text-sm focus:outline-none" value={addressCity} onChange={(e) => setAddressCity(e.target.value)} />
                      <input placeholder="Pincode" className="px-3.5 py-2.5 bg-white border border-[#EAECEF] focus:border-[#FC8019] rounded-xl text-sm focus:outline-none" value={addressPincode} onChange={(e) => setAddressPincode(e.target.value)} />
                    </div>
                    <div className="bg-[#FFF3E8] border border-[#FFD6B5] rounded-2xl p-3.5 space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-[#1C1C1C]">
                        <span>Distance: {distanceKm} km (max {maxKm} km)</span>
                        <span className="text-[#E06B0D]">{cartDeliveryFee === 0 ? 'FREE' : `₹${cartDeliveryFee}`}</span>
                      </div>
                      <input type="range" min="0.5" max={maxKm} step="0.5" value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))} className="w-full accent-[#FC8019]" />
                      <div className="text-[11px] font-medium text-[#686B78]">
                        {cartSubtotal >= freeMinOrder
                          ? `₹${freeMinOrder}+ unlocked: First ${freeKm} km FREE, then ₹${rateAfter}/km`
                          : `Add ₹${(freeMinOrder - cartSubtotal).toFixed(0)} more for first ${freeKm} km FREE delivery`}
                      </div>
                      {!meetsMinOrder && (
                        <div className="text-[11px] font-bold text-[#E23744] bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          Minimum order for {distanceKm} km is ₹{minOrderRequired}. Add ₹{(minOrderRequired - cartSubtotal).toFixed(0)} more.
                        </div>
                      )}
                    </div>
                    {user && walletBalance > 0 && (
                      <label className="flex items-center justify-between gap-2 bg-[#E8F7F1] border border-[#B7E4D0] rounded-xl px-3 py-2.5 text-xs font-bold text-[#158059] cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input type="checkbox" checked={useCashback} onChange={(e) => setUseCashback(e.target.checked)} className="accent-[#1BA672]" />
                          Use Tasty Cashback (₹{walletBalance.toFixed(2)})
                        </span>
                        <span className="font-extrabold">-₹{Math.min(walletBalance, cartSubtotal).toFixed(2)}</span>
                      </label>
                    )}
                    <select className="w-full px-3.5 py-2.5 border border-[#EAECEF] rounded-xl text-sm bg-white focus:border-[#FC8019] focus:outline-none" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      <option value="COD">Cash on Delivery (COD)</option>
                      <option value="UPI_RAZORPAY">
                        {config?.razorpayConfigured ? 'UPI / Card / Netbanking (Razorpay)' : 'UPI / Card (Razorpay — Pending KYC Keys)'}
                      </option>
                    </select>
                  </div>
                  <div className="bg-white border border-[#EAECEF] rounded-2xl p-4 text-xs space-y-1.5 text-[#686B78]">
                    <div className="flex justify-between"><span>Item Subtotal</span><span className="text-[#1C1C1C] font-semibold">₹{cartSubtotal}</span></div>
                    {cashbackApplied > 0 && (
                      <div className="flex justify-between text-[#1BA672] font-bold"><span>Tasty Cashback Used</span><span>-₹{cashbackApplied.toFixed(2)}</span></div>
                    )}
                    <div className="flex justify-between gap-2"><span>Delivery ({deliveryRuleLabel})</span><span className="text-[#1C1C1C] font-semibold">₹{cartDeliveryFee}</span></div>
                    <div className="flex justify-between"><span>Platform Fee</span><span className="text-[#1C1C1C] font-semibold">₹{cartPlatformFee}</span></div>
                    <div className="flex justify-between"><span>GST (5% u/s 9(5))</span><span className="text-[#1C1C1C] font-semibold">₹{cartGstPreview}</span></div>
                    <div className="flex justify-between font-extrabold text-sm text-[#1C1C1C] pt-2 border-t border-[#EAECEF]">
                      <span>Est. Total</span><span>₹{cartTotalPreview}</span>
                    </div>
                    {estCashbackEarn > 0 && (
                      <div className="text-[11px] font-bold text-[#158059] bg-[#E8F7F1] border border-[#B7E4D0] rounded-lg px-2.5 py-1.5 mt-2">
                        Earn ₹{estCashbackEarn.toFixed(2)} Tasty Cashback on delivery!
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            {cart.length > 0 && (
              <div className="p-5 bg-white border-t border-[#EAECEF]">
                <button
                  onClick={handleCheckout}
                  disabled={placingOrder || !meetsMinOrder}
                  className="w-full py-3.5 rounded-2xl bg-[#FC8019] text-white font-extrabold text-sm hover:bg-[#E06B0D] cursor-pointer disabled:opacity-60 shadow-md transition"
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
