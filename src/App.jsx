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
} from 'lucide-react';
import { auth, googleProvider, apiRequest } from './firebase';

const AdminConsole = lazy(() => import('./components/AdminConsole'));

export default function App() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [view, setView] = useState('storefront'); // storefront | orders | admin
  const [toast, setToast] = useState(null);

  const [config, setConfig] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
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
      const [cfg, rest, cp] = await Promise.all([
        fetch('/api/config').then((r) => r.json()),
        fetch('/api/catalog/restaurants').then((r) => r.json()),
        fetch('/api/catalog/coupons').then((r) => r.json()),
      ]);
      setConfig(cfg);
      setRestaurants(rest.restaurants || []);
      setCoupons(cp.coupons || []);
    } catch (err) {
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
        if (view === 'admin') setView('storefront');
      }
    });
    return () => unsub();
  }, [loadCatalog, loadMyOrders]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully!');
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
    } catch (err) {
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
    const q = debouncedSearch.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (vegOnly && !r.isVegOnly) return false;
      if (!q) return true;
      return (
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.cuisine || '').toLowerCase().includes(q) ||
        String(r.city || '').toLowerCase().includes(q)
      );
    });
  }, [restaurants, vegOnly, debouncedSearch]);

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <button onClick={() => { setView('storefront'); setActiveRestaurant(null); }} className="flex items-center gap-2 cursor-pointer">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 text-white font-black flex items-center justify-center shadow-sm">
                T
              </div>
              <div className="text-left leading-tight">
                <div className="font-extrabold text-lg text-stone-900 tracking-tight">{config?.brandName || 'Tasty'}</div>
                <div className="text-[11px] font-medium text-stone-500">Multi-Restaurant Delivery</div>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              <button
                onClick={() => setView('storefront')}
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer ${view === 'storefront' ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'}`}
              >
                <span className="inline-flex items-center gap-1.5"><Store className="w-4 h-4" /> Restaurants</span>
              </button>
              {user && (
                <button
                  onClick={() => { setView('orders'); loadMyOrders(); }}
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer ${view === 'orders' ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'}`}
                >
                  <span className="inline-flex items-center gap-1.5"><Receipt className="w-4 h-4" /> My Orders</span>
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => setView('admin')}
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer ${view === 'admin' ? 'bg-orange-600 text-white' : 'text-orange-700 bg-orange-50 hover:bg-orange-100'}`}
                >
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Admin Console</span>
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-sm font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 text-orange-600" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] bg-orange-600 text-white rounded-full font-bold leading-none">
                  {cartCount}
                </span>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-sm font-semibold text-stone-700 max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  onClick={() => signOut(auth)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer shadow-xs"
              >
                <LogIn className="w-4 h-4" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      {(authError || (isEmbedded && !user)) && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-sm text-amber-900">
          <span className="inline-flex items-center gap-2 flex-wrap justify-center">
            <AlertCircle className="w-4 h-4" />
            {authError || 'Using an embedded preview? Open directly in a browser tab for Google Sign-In.'}
            <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline text-orange-700">
              Open in Browser to Sign In
            </a>
          </span>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {toast.message}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* Mobile Nav Pills */}
        <div className="flex md:hidden gap-2 mb-4 overflow-x-auto pb-1">
          <button onClick={() => setView('storefront')} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold shrink-0 ${view === 'storefront' ? 'bg-orange-600 text-white' : 'bg-white border border-stone-200 text-stone-700'}`}>Restaurants</button>
          {user && <button onClick={() => { setView('orders'); loadMyOrders(); }} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold shrink-0 ${view === 'orders' ? 'bg-orange-600 text-white' : 'bg-white border border-stone-200 text-stone-700'}`}>My Orders</button>}
          {isAdmin && <button onClick={() => setView('admin')} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold shrink-0 ${view === 'admin' ? 'bg-orange-600 text-white' : 'bg-orange-50 border border-orange-200 text-orange-700'}`}>Admin Console</button>}
        </div>

        {view === 'admin' && isAdmin ? (
          <Suspense
            fallback={
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm font-semibold text-stone-500">
                Loading Admin Console...
              </div>
            }
          >
            <AdminConsole onNotify={notify} onCatalogChanged={loadCatalog} />
          </Suspense>
        ) : view === 'orders' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl font-extrabold text-stone-900">My Orders</h2>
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out all devices
                </button>
              )}
            </div>
            {myOrders.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-stone-500">
                You haven&apos;t ordered yet. Browse restaurants to place your first order!
              </div>
            ) : myOrders.map((o) => (
              <div key={o.id} className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-stone-900">{o.restaurantName} <span className="text-stone-400 font-medium text-sm">({o.orderNumber})</span></div>
                    <div className="text-xs text-stone-500">{o.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-xs font-bold uppercase">
                    {o.orderStatus.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between text-xs text-stone-600 pt-2 border-t border-stone-100">
                  <span>Delivery OTP: <strong className="text-stone-900">{o.dropOtp}</strong></span>
                  <span>GST (5%) ₹{o.gstAmount} &bull; Total <strong className="text-stone-900 text-sm">₹{o.totalAmount}</strong></span>
                </div>
              </div>
            ))}
          </div>
        ) : activeRestaurant ? (
          <div className="space-y-6 tasty-fade-in">
            <button onClick={() => setActiveRestaurant(null)} className="text-sm font-semibold text-orange-700 hover:underline cursor-pointer">
              &larr; Back to all restaurants
            </button>
            <div className="bg-white border border-stone-200 rounded-3xl overflow-hidden shadow-xs">
              <div className="h-48 sm:h-56 bg-stone-200 relative">
                {activeRestaurant.imageUrl && (
                  <img
                    src={activeRestaurant.imageUrl}
                    alt={activeRestaurant.name}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-6">
                  <div className="text-white">
                    <h1 className="text-2xl sm:text-3xl font-extrabold">{activeRestaurant.name}</h1>
                    <p className="text-sm text-stone-200">{activeRestaurant.cuisine} &bull; {activeRestaurant.city}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-semibold">
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white inline-flex items-center gap-1"><Star className="w-3 h-3 fill-current" /> {activeRestaurant.rating || 4.5}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {activeRestaurant.deliveryTimeMins || 30} mins</span>
                      <span>FSSAI: {activeRestaurant.fssaiNumber || 'Verified Partner'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {loadingMenu ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label="Loading menu">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="bg-white border border-stone-200 rounded-2xl p-4 flex justify-between gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-16 rounded tasty-skeleton" />
                      <div className="h-4 w-3/4 rounded tasty-skeleton" />
                      <div className="h-3 w-full rounded tasty-skeleton" />
                      <div className="h-4 w-12 rounded tasty-skeleton mt-3" />
                    </div>
                    <div className="w-24 h-20 rounded-xl tasty-skeleton shrink-0" />
                  </div>
                ))}
              </div>
            ) : menuItems.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-2">
                <p className="text-stone-700 font-semibold">No dishes listed yet for {activeRestaurant.name}.</p>
                <p className="text-sm text-stone-500">Check back shortly or browse another kitchen.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {menuItems.map((item) => {
                  const inCart = cart.find((c) => c.item.id === item.id);
                  return (
                    <div key={item.id} className="bg-white border border-stone-200 rounded-2xl p-4 flex justify-between gap-3 shadow-xs">
                      <div className="min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`w-3 h-3 rounded-sm border flex items-center justify-center ${item.isVeg ? 'border-emerald-600' : 'border-rose-600'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                            </span>
                            {item.isBestseller && <span className="text-[10px] font-bold uppercase text-orange-600">Bestseller</span>}
                          </div>
                          <h3 className="font-bold text-stone-900 mt-1">{item.name}</h3>
                          <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{item.description}</p>
                        </div>
                        <div className="font-extrabold text-stone-900 mt-3">₹{item.price}</div>
                      </div>
                      <div className="flex flex-col items-center justify-between shrink-0 w-24">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            width={96}
                            height={80}
                            loading="lazy"
                            decoding="async"
                            className="w-24 h-20 rounded-xl object-cover border border-stone-100"
                          />
                        ) : (
                          <div className="w-24 h-20 rounded-xl bg-orange-50" />
                        )}
                        {!item.isAvailable ? (
                          <span className="mt-2 text-[11px] font-semibold text-stone-400">Unavailable</span>
                        ) : inCart ? (
                          <div className="mt-2 flex items-center gap-2 bg-orange-600 text-white rounded-xl px-2 py-1 text-xs font-bold">
                            <button onClick={() => updateQty(item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                            <span>{inCart.quantity}</span>
                            <button onClick={() => updateQty(item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <button onClick={() => addToCart(activeRestaurant, item)} className="mt-2 w-full py-1.5 rounded-xl bg-white border border-orange-600 text-orange-700 font-bold text-xs hover:bg-orange-50 cursor-pointer">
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
            {/* Hero */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white p-7 sm:p-10 shadow-sm">
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wide">
                  <MapPin className="w-3.5 h-3.5" /> Delivering fresh across {config?.launchCity || 'Chakdaha'}
                </div>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                  Craving something delicious? Order hot from local favorites.
                </h1>
                <p className="text-orange-50 text-sm sm:text-base max-w-xl">
                  Explore approved multi-restaurant kitchens, transparent 5% GST pricing, instant promo offers, and real-time order status.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search biryani, dosa, pizza, or city..."
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white text-stone-900 placeholder:text-stone-400 text-sm font-medium focus:outline-none shadow-sm"
                    />
                  </div>
                  <button
                    onClick={() => setVegOnly((v) => !v)}
                    className={`px-4 py-3 rounded-2xl text-sm font-bold border transition cursor-pointer ${vegOnly ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-white/15 border-white/30 text-white hover:bg-white/25'}`}
                  >
                    Pure Veg
                  </button>
                </div>
              </div>
            </section>

            {/* Coupons Strip */}
            {coupons.length > 0 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {coupons.map((c) => (
                  <div key={c.id} className="shrink-0 bg-white border border-dashed border-orange-300 rounded-2xl px-4 py-3 flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-orange-800 text-xs font-extrabold">{c.code}</span>
                    <span className="text-xs font-medium text-stone-600">{c.title}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Restaurant Grid */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-extrabold text-stone-900">Popular Restaurants Near You</h2>
                <span className="text-sm font-medium text-stone-500">
                  {loadingCatalog ? 'Loading...' : `${filteredRestaurants.length} open`}
                </span>
              </div>
              {loadingCatalog ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading restaurants">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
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
                <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
                  {restaurants.length > 0 && (debouncedSearch.trim() || vegOnly) ? (
                    <>
                      <p className="text-stone-700 font-semibold">No restaurants match your current filters.</p>
                      <button
                        onClick={() => { setSearch(''); setDebouncedSearch(''); setVegOnly(false); }}
                        className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700 cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-stone-700 font-semibold">No partner restaurants published yet.</p>
                      <p className="text-sm text-stone-500">
                        Sign in as Admin and open <strong>Admin Console &rarr; Load Sample Catalog</strong> to add demo restaurants and dishes.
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
                      className="text-left bg-white border border-stone-200 rounded-2xl overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition duration-200 cursor-pointer group"
                    >
                      <div className="aspect-[16/10] w-full bg-stone-100 relative overflow-hidden">
                        {r.imageUrl ? (
                          <img
                            src={r.imageUrl}
                            alt={r.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-orange-50 text-orange-400 font-extrabold text-4xl">{r.name[0]}</div>
                        )}
                        <div className="absolute top-3 left-3 flex gap-1.5">
                          {r.isSponsored && <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-white text-[11px] font-bold">Sponsored</span>}
                          {r.isVegOnly && <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">Pure Veg</span>}
                          {r.isFeatured && !r.isSponsored && <span className="px-2 py-0.5 rounded-lg bg-stone-900/80 text-white text-[11px] font-bold">Featured</span>}
                        </div>
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 text-stone-900 text-xs font-bold shadow-xs">
                          {r.deliveryTimeMins || 30} mins
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-stone-900 text-lg truncate">{r.name}</h3>
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-0.5 shrink-0">
                            <Star className="w-3 h-3 fill-current" /> {r.rating || 4.5}
                          </span>
                        </div>
                        <p className="text-sm text-stone-500 truncate mt-0.5">{r.cuisine}</p>
                        <div className="flex items-center justify-between text-xs text-stone-500 mt-3 pt-2 border-t border-stone-100">
                          <span>{r.city}</span>
                          <span>₹{r.deliveryFee} delivery &bull; Min ₹{r.minOrder || 99}</span>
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

      {/* Footer with Play Store Legal Links */}
      <footer className="bg-white border-t border-stone-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500">
          <div>
            <strong className="text-stone-700">{config?.companyLegalName || 'Tasty Foods'}</strong> &bull; FSSAI: {config?.fssaiCentralLicense || 'Pending'} &bull; GSTIN: {config?.gstin || 'Pending'}
          </div>
          <div className="flex flex-wrap gap-4 font-semibold">
            <a href="/privacy-policy" className="hover:text-orange-600 inline-flex items-center gap-1">Privacy Policy <ExternalLink className="w-3 h-3" /></a>
            <a href="/terms" className="hover:text-orange-600">Terms</a>
            <a href="/refund-policy" className="hover:text-orange-600">Refunds</a>
            <a href="/delete-account" className="hover:text-orange-600">Delete Account</a>
          </div>
        </div>
      </footer>

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="p-5 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-stone-900">Your Cart</h3>
                {cart[0] && <p className="text-xs text-stone-500">From {cart[0].restaurantName}</p>}
              </div>
              <button onClick={() => setCartOpen(false)} className="p-2 hover:bg-stone-100 rounded-xl cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-stone-500 text-sm">Your cart is empty. Add dishes from a restaurant!</div>
              ) : (
                <>
                  {cart.map((c) => (
                    <div key={c.item.id} className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
                      <div>
                        <div className="font-semibold text-sm text-stone-900">{c.item.name}</div>
                        <div className="text-xs text-stone-500">₹{c.item.price} each</div>
                      </div>
                      <div className="flex items-center gap-2 bg-orange-50 text-orange-700 rounded-lg px-2 py-1 text-xs font-bold">
                        <button onClick={() => updateQty(c.item.id, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                        <span>{c.quantity}</span>
                        <button onClick={() => updateQty(c.item.id, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                  <div className="space-y-2.5 pt-2">
                    <input placeholder="Coupon code (e.g. TASTY50)" className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm uppercase" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
                    <input placeholder="Delivery Address" className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="City" className="px-3 py-2 border border-stone-200 rounded-xl text-sm" value={addressCity} onChange={(e) => setAddressCity(e.target.value)} />
                      <input placeholder="Pincode" className="px-3 py-2 border border-stone-200 rounded-xl text-sm" value={addressPincode} onChange={(e) => setAddressPincode(e.target.value)} />
                    </div>
                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-orange-900">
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
                        className="w-full accent-orange-600"
                      />
                      <div className="text-[11px] font-medium text-orange-800">
                        {cartSubtotal >= freeMinOrder
                          ? `₹${freeMinOrder}+ unlocked: First ${freeKm} km FREE, then ₹${rateAfter}/km`
                          : `Add ₹${(freeMinOrder - cartSubtotal).toFixed(0)} more for first ${freeKm} km FREE delivery`}
                      </div>
                      {!meetsMinOrder && (
                        <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          Minimum order for {distanceKm} km is ₹{minOrderRequired}. Add ₹{(minOrderRequired - cartSubtotal).toFixed(0)} more.
                        </div>
                      )}
                    </div>
                    {user && walletBalance > 0 && (
                      <label className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-900 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={useCashback}
                            onChange={(e) => setUseCashback(e.target.checked)}
                          />
                          Use Tasty Cashback Coins (Balance ₹{walletBalance.toFixed(2)})
                        </span>
                        <span className="font-extrabold">-₹{Math.min(walletBalance, cartSubtotal).toFixed(2)}</span>
                      </label>
                    )}
                    <select className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm bg-white" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      <option value="COD">Cash on Delivery (COD)</option>
                      <option value="UPI_RAZORPAY">
                        {config?.razorpayConfigured
                          ? 'UPI / Card / Netbanking (Razorpay)'
                          : 'UPI / Card (Razorpay — Pending KYC Keys)'}
                      </option>
                    </select>
                  </div>
                  <div className="bg-stone-50 rounded-2xl p-4 text-xs space-y-1.5 text-stone-600">
                    <div className="flex justify-between"><span>Item Subtotal</span><span>₹{cartSubtotal}</span></div>
                    {cashbackApplied > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold"><span>Tasty Cashback Used</span><span>-₹{cashbackApplied.toFixed(2)}</span></div>
                    )}
                    <div className="flex justify-between gap-2"><span>Delivery ({deliveryRuleLabel})</span><span>₹{cartDeliveryFee}</span></div>
                    <div className="flex justify-between"><span>Platform Fee</span><span>₹{cartPlatformFee}</span></div>
                    <div className="flex justify-between"><span>GST (5% u/s 9(5))</span><span>₹{cartGstPreview}</span></div>
                    <div className="flex justify-between font-extrabold text-sm text-stone-900 pt-2 border-t border-stone-200">
                      <span>Est. Total (before coupon)</span><span>₹{cartTotalPreview}</span>
                    </div>
                    {estCashbackEarn > 0 && (
                      <div className="text-[11px] font-semibold text-emerald-700 pt-1">
                        Earn ₹{estCashbackEarn.toFixed(2)} Tasty Cashback on delivery! (non-withdrawable)
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            {cart.length > 0 && (
              <div className="p-5 border-t border-stone-200">
                <button
                  onClick={handleCheckout}
                  disabled={placingOrder || !meetsMinOrder}
                  className="w-full py-3 rounded-2xl bg-orange-600 text-white font-bold text-sm hover:bg-orange-700 cursor-pointer disabled:opacity-60"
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
