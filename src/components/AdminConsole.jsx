import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Store,
  UtensilsCrossed,
  ShoppingBag,
  Tag,
  MessageSquareWarning,
  Settings,
  Plus,
  Trash2,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Megaphone,
  Bike,
  Activity,
  ShieldAlert,
  Download,
  UserCheck,
} from 'lucide-react';
import { auth, apiRequest } from '../firebase';

const ORDER_STATUSES = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'delivered',
  'cancelled',
];

const STATUS_STYLES = {
  placed: 'bg-[#F0D9A0]/40 text-[#4A0712] border-[#D8B66B]',
  accepted: 'bg-[#4A0712]/10 text-[#4A0712] border-[#4A0712]/30',
  preparing: 'bg-[#F36B21]/10 text-[#F36B21] border-[#F36B21]/30',
  ready: 'bg-[#650D1C]/15 text-[#650D1C] border-[#650D1C]/30',
  picked_up: 'bg-[#D8B66B]/30 text-[#30040B] border-[#D8B66B]',
  delivered: 'bg-[#4A0712] text-[#F0D9A0] border-[#4A0712]',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  open: 'bg-[#F0D9A0]/40 text-[#4A0712] border-[#D8B66B]',
  acknowledged: 'bg-[#4A0712]/10 text-[#4A0712] border-[#4A0712]/30',
  resolved: 'bg-[#4A0712] text-[#F0D9A0] border-[#4A0712]',
};

const AD_PLAN_OPTIONS = [
  { key: 'starter', label: 'Starter — Search Boost', fee: 1499 },
  { key: 'growth', label: 'Growth — Featured Card', fee: 2499 },
  { key: 'top_banner', label: 'Top Banner — Home + Search', fee: 3999 },
];

export default function AdminConsole({ onNotify, onCatalogChanged }) {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [selectedRestId, setSelectedRestId] = useState('');
  const [orders, setOrders] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [riders, setRiders] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [settings, setSettings] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [errorsData, setErrorsData] = useState(null);
  const [auditData, setAuditData] = useState(null);

  const [newCampaign, setNewCampaign] = useState({
    restaurantId: '',
    plan: 'starter',
    paymentStatus: 'pending',
  });

  const [newRest, setNewRest] = useState({
    name: '',
    cuisine: '',
    city: 'Chakdaha',
    address: '',
    deliveryFee: '25',
    deliveryTimeMins: '30',
    commissionPct: '0',
    fssaiNumber: '',
    gstNumber: '',
    imageUrl: '',
    isVegOnly: false,
  });

  const [newItem, setNewItem] = useState({
    restaurantId: '',
    name: '',
    description: '',
    category: 'Recommended',
    price: '',
    imageUrl: '',
    isVeg: true,
    isBestseller: false,
  });

  const [newCoupon, setNewCoupon] = useState({
    code: '',
    title: '',
    discountType: 'flat',
    discountValue: '50',
    minOrder: '199',
    maxDiscount: '100',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, rs, ms, os, cs, cp, rd, gs, st, mt, er, al] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/admin/restaurants'),
        apiRequest('/api/admin/menu-items'),
        apiRequest('/api/admin/orders'),
        apiRequest('/api/admin/coupons'),
        apiRequest('/api/admin/campaigns'),
        apiRequest('/api/admin/riders'),
        apiRequest('/api/admin/grievances'),
        apiRequest('/api/admin/settings'),
        apiRequest('/api/admin/metrics'),
        apiRequest('/api/admin/errors'),
        apiRequest('/api/admin/audit-logs'),
      ]);
      setStats(ov.stats);
      setRestaurants(rs.restaurants);
      setMenuItems(ms.menuItems);
      setOrders(os.orders);
      setCoupons(cs.coupons);
      setCampaigns(cp.campaigns || []);
      setRiders(rd.riders || []);
      setGrievances(gs.grievances);
      setSettings(st.settings);
      setMetrics(mt);
      setErrorsData(er);
      setAuditData(al);
      if (rs.restaurants.length > 0 && !selectedRestId) {
        setSelectedRestId(rs.restaurants[0].id);
        setNewItem((prev) => ({ ...prev, restaurantId: rs.restaurants[0].id }));
        setNewCampaign((prev) => ({ ...prev, restaurantId: rs.restaurants[0].id }));
      }
    } catch (err) {
      onNotify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify, selectedRestId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSeed() {
    try {
      const res = await apiRequest('/api/admin/seed', { method: 'POST' });
      onNotify(res.seeded ? 'Loaded 4 sample Indian restaurants, 16 dishes & 3 coupons.' : res.message);
      await loadAll();
      onCatalogChanged?.();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAddRestaurant(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/restaurants', {
        method: 'POST',
        body: JSON.stringify({
          ...newRest,
          deliveryFee: Number(newRest.deliveryFee),
          deliveryTimeMins: Number(newRest.deliveryTimeMins),
          commissionPct: Number(newRest.commissionPct),
        }),
      });
      onNotify(`Added "${newRest.name}"`);
      setNewRest({
        name: '', cuisine: '', city: 'Chakdaha', address: '', deliveryFee: '25',
        deliveryTimeMins: '30', commissionPct: '0', fssaiNumber: '', gstNumber: '', imageUrl: '', isVegOnly: false,
      });
      await loadAll();
      onCatalogChanged?.();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function toggleRestField(rest, field) {
    try {
      await apiRequest(`/api/admin/restaurants/${rest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !rest[field] }),
      });
      await loadAll();
      onCatalogChanged?.();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleDeleteRest(id) {
    try {
      await apiRequest(`/api/admin/restaurants/${id}`, { method: 'DELETE' });
      onNotify('Restaurant and its menu deleted.');
      await loadAll();
      onCatalogChanged?.();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAddItem(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/menu-items', {
        method: 'POST',
        body: JSON.stringify({
          ...newItem,
          restaurantId: newItem.restaurantId || selectedRestId,
          price: Number(newItem.price),
        }),
      });
      onNotify(`Added dish "${newItem.name}"`);
      setNewItem((prev) => ({ ...prev, name: '', description: '', price: '', imageUrl: '' }));
      await loadAll();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleOrderUpdate(orderId, patch) {
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify('Order updated.');
      await loadAll();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAutoAssign(orderId) {
    try {
      const res = await apiRequest(`/api/admin/orders/${orderId}/auto-assign`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const dist = res.distanceKm != null ? ` (${res.distanceKm} km away)` : '';
      onNotify(`Assigned ${res.riderName}${dist}.`);
      await loadAll();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleDownloadCsv(endpoint, filename) {
    try {
      if (!auth.currentUser) throw new Error('Sign in required.');
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Downloaded ${filename}.`);
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAssignOwner(rest) {
    const uid = window.prompt(
      `Enter Firebase Owner UID for "${rest.name}" (syncs menu_items.vendorId automatically):`,
      rest.ownerId || ''
    );
    if (!uid || !uid.trim()) return;
    try {
      const res = await apiRequest(`/api/admin/restaurants/${rest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ownerId: uid.trim() }),
      });
      onNotify(`Owner synced (${res.syncedMenuCount || 0} menu items updated).`);
      await loadAll();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAddCoupon(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          ...newCoupon,
          discountValue: Number(newCoupon.discountValue),
          minOrder: Number(newCoupon.minOrder),
          maxDiscount: Number(newCoupon.maxDiscount),
        }),
      });
      onNotify(`Coupon ${newCoupon.code.toUpperCase()} created.`);
      setNewCoupon({ code: '', title: '', discountType: 'flat', discountValue: '50', minOrder: '199', maxDiscount: '100' });
      await loadAll();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleAddCampaign(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...newCampaign,
          restaurantId: newCampaign.restaurantId || selectedRestId,
        }),
      });
      onNotify('Sponsored ad campaign created.');
      await loadAll();
      onCatalogChanged?.();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...settings,
          maxDeliveryRadiusKm: Number(settings.maxDeliveryRadiusKm),
          ratePerKmBelowThreshold: Number(settings.ratePerKmBelowThreshold),
          freeDeliveryMinOrder: Number(settings.freeDeliveryMinOrder),
          freeDeliveryKm: Number(settings.freeDeliveryKm),
          ratePerKmAfterFreeKm: Number(settings.ratePerKmAfterFreeKm),
          minOrder0To5Km: Number(settings.minOrder0To5Km),
          minOrder5To10Km: Number(settings.minOrder5To10Km),
          minOrder10To18Km: Number(settings.minOrder10To18Km),
          cashbackPct: Number(settings.cashbackPct),
          maxCashbackPerOrder: Number(settings.maxCashbackPerOrder),
          platformFee: Number(settings.platformFee),
          baseDeliveryFee: Number(settings.baseDeliveryFee),
          gstFoodPct: Number(settings.gstFoodPct),
          gstDeliveryPct: Number(settings.gstDeliveryPct),
          defaultCommissionPct: Number(settings.defaultCommissionPct),
        }),
      });
      onNotify('Settings & legal page disclosures updated.');
    } catch (err) {
      onNotify(err.message, 'error');
    }
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'restaurants', label: 'Restaurants', icon: Store },
    { id: 'menu', label: 'Menu Items', icon: UtensilsCrossed },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'riders', label: 'Riders Fleet', icon: Bike },
    { id: 'ads', label: 'Sponsored Ads', icon: Megaphone },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'grievances', label: 'Grievances', icon: MessageSquareWarning },
    { id: 'settings', label: 'Settings & Legal', icon: Settings },
    { id: 'health', label: 'Health & Audit', icon: Activity },
  ];

  const visibleMenu = selectedRestId
    ? menuItems.filter((m) => m.restaurantId === selectedRestId)
    : menuItems;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E9E1D8] rounded-2xl p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#F36B21] text-white shadow-sm'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-stone-700 border border-[#E9E1D8] rounded-xl hover:bg-[#F7F3EA] cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Gross Order Value', value: `₹${(stats?.gmv || 0).toLocaleString('en-IN')}` },
              { label: 'Ad Revenue (Paid)', value: `₹${(stats?.adRevenue || 0).toLocaleString('en-IN')}` },
              { label: 'Cashback Issued', value: `₹${(stats?.totalCashbackIssued || 0).toLocaleString('en-IN')}` },
              { label: 'GST u/s 9(5) Collected', value: `₹${(stats?.gstCollected || 0).toLocaleString('en-IN')}` },
              { label: 'Active Orders', value: stats?.activeOrders ?? 0 },
              { label: 'Active Ad Campaigns', value: stats?.activeCampaigns ?? 0 },
              { label: 'Partner Restaurants', value: `${stats?.approvedRestaurants ?? 0} / ${stats?.restaurants ?? 0}` },
              { label: 'Open Grievances', value: stats?.openGrievances ?? 0 },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 shadow-xs">
                <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{card.label}</div>
                <div className="mt-2 text-2xl font-extrabold text-[#292525]">{card.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-gradient-to-br from-orange-50 to-amber-50 border border-[#D8B66B] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-[#292525]">Quick Launch Controls</h3>
              <p className="text-sm text-stone-600 mt-1">
                Seed 4 sample Indian restaurants, 16 dishes, and 3 promo coupons to test checkout immediately.
              </p>
            </div>
            <button
              onClick={handleSeed}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F36B21] text-white font-semibold rounded-xl hover:bg-[#dc5b16] cursor-pointer shadow-sm"
            >
              <Sparkles className="w-4 h-4" />
              Load Sample Catalog
            </button>
          </div>
        </div>
      )}

      {tab === 'restaurants' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddRestaurant} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 space-y-3 h-fit shadow-xs">
            <h3 className="font-bold text-[#292525] flex items-center gap-2"><Plus className="w-4 h-4 text-[#F36B21]" /> Add Restaurant</h3>
            <input required placeholder="Restaurant Name" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.name} onChange={(e) => setNewRest({ ...newRest, name: e.target.value })} />
            <input required placeholder="Cuisines (e.g. Biryani, North Indian)" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.cuisine} onChange={(e) => setNewRest({ ...newRest, cuisine: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="City" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.city} onChange={(e) => setNewRest({ ...newRest, city: e.target.value })} />
              <input placeholder="Delivery Fee ₹" type="number" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.deliveryFee} onChange={(e) => setNewRest({ ...newRest, deliveryFee: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="FSSAI License #" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.fssaiNumber} onChange={(e) => setNewRest({ ...newRest, fssaiNumber: e.target.value })} />
              <input placeholder="Commission %" type="number" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.commissionPct} onChange={(e) => setNewRest({ ...newRest, commissionPct: e.target.value })} />
            </div>
            <input placeholder="GSTIN (Optional)" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.gstNumber} onChange={(e) => setNewRest({ ...newRest, gstNumber: e.target.value })} />
            <input placeholder="Cover Image URL (https://...)" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newRest.imageUrl} onChange={(e) => setNewRest({ ...newRest, imageUrl: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input type="checkbox" checked={newRest.isVegOnly} onChange={(e) => setNewRest({ ...newRest, isVegOnly: e.target.checked })} />
              Pure Veg Only
            </label>
            <button type="submit" className="w-full py-2.5 bg-[#F36B21] text-white font-semibold rounded-xl hover:bg-[#dc5b16] cursor-pointer text-sm">
              Save Restaurant
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {restaurants.length === 0 ? (
              <div className="bg-white border border-[#E9E1D8] rounded-2xl p-8 text-center text-stone-500">
                No restaurants yet. Add one or click “Load Sample Catalog” in Overview.
              </div>
            ) : restaurants.map((r) => (
              <div key={r.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  {r.imageUrl ? (
                    <img src={r.imageUrl} alt={r.name} className="w-16 h-16 rounded-xl object-cover border border-[#E9E1D8]" />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-[#4A0712] flex items-center justify-center text-[#4A0712] font-bold text-lg">{r.name[0]}</div>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-[#292525] truncate">{r.name}</div>
                    <div className="text-xs text-stone-500">{r.cuisine} &bull; {r.city}</div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      FSSAI: {r.fssaiNumber || 'Pending'} &bull; Comm: {r.commissionPct}% &bull; Delivery: ₹{r.deliveryFee}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => toggleRestField(r, 'isApproved')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${r.isApproved ? 'bg-[#F0D9A0]/35 text-[#4A0712] border-[#D8B66B]' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {r.isApproved ? 'Approved' : 'Pending Approval'}
                  </button>
                  <button onClick={() => toggleRestField(r, 'isOpen')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${r.isOpen ? 'bg-[#4A0712]/10 text-[#4A0712] border-[#4A0712]/25' : 'bg-stone-100 text-stone-600 border-[#E9E1D8]'}`}>
                    {r.isOpen ? 'Open' : 'Paused'}
                  </button>
                  <button onClick={() => handleAssignOwner(r)} className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8B66B] bg-[#F0D9A0]/30 text-[#4A0712] hover:bg-[#F0D9A0]/60 cursor-pointer inline-flex items-center gap-1" title="Reassign vendor owner UID &amp; sync menu items">
                    <UserCheck className="w-3.5 h-3.5" /> Owner UID
                  </button>
                  <button onClick={() => handleDeleteRest(r.id)} className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddItem} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 space-y-3 h-fit shadow-xs">
            <h3 className="font-bold text-[#292525]">Add Menu Dish</h3>
            <select required className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm bg-white" value={newItem.restaurantId || selectedRestId} onChange={(e) => setNewItem({ ...newItem, restaurantId: e.target.value })}>
              <option value="">Select Restaurant</option>
              {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <input required placeholder="Dish Name" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Category" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} />
              <input required type="number" min="1" placeholder="Price ₹" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: e.target.value })} />
            </div>
            <textarea rows="2" placeholder="Description" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} />
            <input placeholder="Image URL (https://...)" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newItem.imageUrl} onChange={(e) => setNewItem({ ...newItem, imageUrl: e.target.value })} />
            <div className="flex gap-4 text-sm text-stone-700">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={newItem.isVeg} onChange={(e) => setNewItem({ ...newItem, isVeg: e.target.checked })} /> Veg</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={newItem.isBestseller} onChange={(e) => setNewItem({ ...newItem, isBestseller: e.target.checked })} /> Bestseller</label>
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#F36B21] text-white font-bold rounded-xl hover:bg-[#dc5b16] cursor-pointer text-sm">Add Dish</button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-stone-600">Filter:</span>
              <select className="px-3 py-1.5 border border-[#E9E1D8] rounded-xl text-sm bg-white" value={selectedRestId} onChange={(e) => setSelectedRestId(e.target.value)}>
                <option value="">All Restaurants</option>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {visibleMenu.map((item) => (
                <div key={item.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-4 flex justify-between gap-3 shadow-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${item.isVeg ? 'bg-[#D8B66B] border border-[#4A0712]' : 'bg-[#B91C1C]'}`} />
                      <div className="font-bold text-[#292525] truncate text-sm">{item.name}</div>
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">{item.category} &bull; ₹{item.price}</div>
                    <div className="text-xs text-stone-500 line-clamp-1 mt-1">{item.description}</div>
                  </div>
                  <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        await apiRequest(`/api/admin/menu-items/${item.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isAvailable: !item.isAvailable }),
                        });
                        loadAll();
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${item.isAvailable ? 'bg-[#F0D9A0]/35 text-[#4A0712] border-[#D8B66B]' : 'bg-stone-100 text-stone-500 border-[#E9E1D8]'}`}
                    >
                      {item.isAvailable ? 'In Stock' : 'Sold Out'}
                    </button>
                    <button
                      onClick={async () => {
                        await apiRequest(`/api/admin/menu-items/${item.id}`, { method: 'DELETE' });
                        loadAll();
                      }}
                      className="text-rose-600 hover:bg-rose-50 p-1 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E9E1D8] rounded-2xl p-3.5">
            <div className="text-xs font-bold text-[#4A0712]">
              Reconciliation Exports &amp; Live Dispatch ({orders.length} orders)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleDownloadCsv('/api/admin/exports/orders.csv', `tasty-orders-${new Date().toISOString().slice(0, 10)}.csv`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4A0712] text-[#F0D9A0] text-xs font-bold hover:bg-[#30040B] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Orders CSV
              </button>
              <button
                onClick={() => handleDownloadCsv('/api/admin/exports/settlements.csv', `tasty-settlements-${new Date().toISOString().slice(0, 10)}.csv`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D8B66B] bg-[#F0D9A0]/35 text-[#4A0712] text-xs font-bold hover:bg-[#F0D9A0]/60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 0% Settlements CSV
              </button>
            </div>
          </div>
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E9E1D8] rounded-2xl p-8 text-center text-stone-500">
              No orders placed yet. Switch to “Customer Storefront” to place a test order!
            </div>
          ) : orders.map((o) => (
            <div key={o.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-extrabold text-[#292525]">{o.orderNumber}</span>
                  <span className="text-sm text-stone-500 ml-2">&bull; {o.restaurantName}</span>
                  <div className="text-xs text-stone-500 mt-0.5">
                    Customer: {o.customerName} &bull; {o.deliveryAddress?.line1}, {o.deliveryAddress?.city} &bull; OTP: Pickup {o.pickupOtp} / Drop {o.dropOtp}
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold border uppercase ${STATUS_STYLES[o.orderStatus] || 'bg-stone-100'}`}>
                  {o.orderStatus.replace('_', ' ')}
                </span>
              </div>
              <div className="text-sm text-stone-700">
                {o.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 text-xs text-stone-600">
                <div>
                  Subtotal ₹{o.subtotal} &minus; Discount ₹{o.discountAmount} + Delivery ₹{o.deliveryFee} + Platform ₹{o.platformFee} + GST (5%) ₹{o.gstAmount} = <strong className="text-[#292525] text-sm">₹{o.totalAmount}</strong> ({o.paymentMethod})
                  {o.riderName && <span className="ml-2 text-[#4A0712] font-bold">&bull; Rider: {o.riderName}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!o.riderId && !['delivered', 'cancelled'].includes(o.orderStatus) && (
                    <button
                      onClick={() => handleAutoAssign(o.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F36B21] text-white text-xs font-bold hover:bg-[#dc5b16] cursor-pointer"
                    >
                      <Bike className="w-3.5 h-3.5" /> Auto-Assign Rider
                    </button>
                  )}
                  <select
                    className="px-2.5 py-1.5 border border-[#E9E1D8] rounded-lg text-xs bg-white font-semibold"
                    value={o.orderStatus}
                    onChange={(e) => handleOrderUpdate(o.id, { orderStatus: e.target.value })}
                  >
                    {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <select
                    className="px-2.5 py-1.5 border border-[#E9E1D8] rounded-lg text-xs bg-white font-semibold"
                    value={o.paymentStatus}
                    onChange={(e) => handleOrderUpdate(o.id, { paymentStatus: e.target.value })}
                  >
                    <option value="pending">Payment Pending</option>
                    <option value="paid">Paid</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'riders' && (
        <div className="space-y-3">
          {riders.length === 0 ? (
            <div className="bg-white border border-[#E9E1D8] rounded-2xl p-8 text-center text-stone-500">
              No delivery partners registered yet. Riders appear here automatically when they sign into the Tasty Rider app.
            </div>
          ) : riders.map((rd) => (
            <div key={rd.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${rd.isOnline ? 'bg-[#D8B66B]' : 'bg-stone-300'}`} />
                  <span className="font-bold text-[#292525]">{rd.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-stone-100 text-stone-600 font-semibold uppercase">{rd.vehicleType}</span>
                </div>
                <div className="text-xs text-stone-500 mt-1">
                  Phone: {rd.phone || '—'} &bull; Vehicle: {rd.vehicleNumber || '—'} &bull; Deliveries: {rd.completedDeliveries || 0} &bull; Earnings: ₹{rd.totalEarnings || 0}
                </div>
                <div className="text-xs text-stone-600 mt-1">
                  COD Cash in Hand: <strong className={Number(rd.codCashInHand || 0) > 0 ? 'text-rose-700' : 'text-[#4A0712]'}>₹{rd.codCashInHand || 0}</strong>
                  {rd.location && (
                    <span className="ml-3 text-[#650D1C]">
                      GPS: {Number(rd.location.lat).toFixed(4)}, {Number(rd.location.lng).toFixed(4)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="px-3 py-1.5 border border-[#E9E1D8] rounded-xl text-xs bg-white font-semibold"
                  value={rd.kycStatus || 'pending'}
                  onChange={async (e) => {
                    await apiRequest(`/api/admin/riders/${rd.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ kycStatus: e.target.value }),
                    });
                    loadAll();
                  }}
                >
                  <option value="pending">KYC Pending</option>
                  <option value="approved">KYC Approved</option>
                  <option value="rejected">KYC Rejected</option>
                </select>
                {Number(rd.codCashInHand || 0) > 0 && (
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/admin/riders/${rd.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ settleCod: true }),
                      });
                      onNotify(`Settled COD cash for ${rd.name}`);
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#4A0712] text-[#F0D9A0] text-xs font-bold hover:bg-[#30040B] cursor-pointer"
                  >
                    Settle COD (₹{rd.codCashInHand})
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'ads' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddCampaign} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 space-y-3 h-fit shadow-xs">
            <h3 className="font-bold text-[#292525] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#F36B21]" /> Launch Sponsored Ad
            </h3>
            <p className="text-xs text-stone-500">
              Promoted restaurants rank first with a clear “Sponsored” badge (E-Commerce Rules compliant).
            </p>
            <select
              required
              className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm bg-white"
              value={newCampaign.restaurantId || selectedRestId}
              onChange={(e) => setNewCampaign({ ...newCampaign, restaurantId: e.target.value })}
            >
              <option value="">Select Restaurant</option>
              {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select
              className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm bg-white"
              value={newCampaign.plan}
              onChange={(e) => setNewCampaign({ ...newCampaign, plan: e.target.value })}
            >
              {AD_PLAN_OPTIONS.map((p) => (
                <option key={p.key} value={p.key}>{p.label} — ₹{p.fee}/mo</option>
              ))}
            </select>
            <select
              className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm bg-white"
              value={newCampaign.paymentStatus}
              onChange={(e) => setNewCampaign({ ...newCampaign, paymentStatus: e.target.value })}
            >
              <option value="pending">Payment Pending</option>
              <option value="paid">Paid</option>
            </select>
            <button type="submit" className="w-full py-2.5 bg-[#F36B21] text-white font-semibold rounded-xl hover:bg-[#dc5b16] cursor-pointer text-sm">
              Create 30-Day Campaign
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {campaigns.length === 0 ? (
              <div className="bg-white border border-[#E9E1D8] rounded-2xl p-8 text-center text-stone-500">
                No sponsored ad campaigns yet. Promote a partner restaurant to start earning recurring ad revenue!
              </div>
            ) : campaigns.map((c) => (
              <div key={c.id} className="bg-white border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">Sponsored</span>
                    <span className="font-bold text-[#292525]">{c.restaurantName}</span>
                  </div>
                  <div className="text-xs text-stone-600 mt-1">
                    Plan: <strong className="uppercase">{c.plan.replace('_', ' ')}</strong> &bull; Placement: {c.placement.replace('_', ' ')} &bull; <strong>₹{c.feeInr}/mo</strong>
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {c.startDate} to {c.endDate}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/admin/campaigns/${c.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ paymentStatus: c.paymentStatus === 'paid' ? 'pending' : 'paid' }),
                      });
                      loadAll();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${c.paymentStatus === 'paid' ? 'bg-[#F0D9A0]/35 text-[#4A0712] border-[#D8B66B]' : 'bg-amber-50 text-amber-700 border-amber-200'}`}
                  >
                    {c.paymentStatus === 'paid' ? 'Paid' : 'Mark Paid'}
                  </button>
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/admin/campaigns/${c.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !c.isActive }),
                      });
                      loadAll();
                      onCatalogChanged?.();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${c.isActive ? 'bg-[#4A0712]/10 text-[#4A0712] border-[#4A0712]/25' : 'bg-stone-100 text-stone-500 border-[#E9E1D8]'}`}
                  >
                    {c.isActive ? 'Live' : 'Paused'}
                  </button>
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/admin/campaigns/${c.id}`, { method: 'DELETE' });
                      loadAll();
                      onCatalogChanged?.();
                    }}
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddCoupon} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 space-y-3 h-fit shadow-xs">
            <h3 className="font-bold text-[#292525]">Create Coupon</h3>
            <input required placeholder="CODE (e.g. TASTY100)" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm uppercase" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} />
            <input required placeholder="Offer description" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newCoupon.title} onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm bg-white" value={newCoupon.discountType} onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}>
                <option value="flat">Flat ₹</option>
                <option value="percent">Percent %</option>
              </select>
              <input type="number" min="1" required placeholder="Value" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newCoupon.discountValue} onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Min Order ₹" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newCoupon.minOrder} onChange={(e) => setNewCoupon({ ...newCoupon, minOrder: e.target.value })} />
              <input type="number" placeholder="Max Discount ₹" className="w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={newCoupon.maxDiscount} onChange={(e) => setNewCoupon({ ...newCoupon, maxDiscount: e.target.value })} />
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#F36B21] text-white font-semibold rounded-xl hover:bg-[#dc5b16] cursor-pointer text-sm">Create Coupon</button>
          </form>

          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3 h-fit">
            {coupons.map((c) => (
              <div key={c.id} className="bg-white border border-dashed border-[#D8B66B] rounded-2xl p-4 flex justify-between items-start gap-3">
                <div>
                  <div className="font-extrabold text-[#4A0712] tracking-wide">{c.code}</div>
                  <div className="text-sm text-stone-700 mt-1">{c.title}</div>
                  <div className="text-xs text-stone-500 mt-1">
                    {c.discountType === 'percent' ? `${c.discountValue}% off` : `₹${c.discountValue} off`} &bull; Min ₹{c.minOrder}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/admin/coupons/${c.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !c.isActive }) });
                      loadAll();
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${c.isActive ? 'bg-[#F0D9A0]/35 text-[#4A0712] border-[#D8B66B]' : 'bg-stone-100 text-stone-500 border-[#E9E1D8]'}`}
                  >
                    {c.isActive ? 'Active' : 'Off'}
                  </button>
                  <button onClick={async () => { await apiRequest(`/api/admin/coupons/${c.id}`, { method: 'DELETE' }); loadAll(); }} className="text-rose-600 p-1 hover:bg-rose-50 rounded-lg cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'grievances' && (
        <div className="space-y-3">
          {grievances.length === 0 ? (
            <div className="bg-white border border-[#E9E1D8] rounded-2xl p-8 text-center text-stone-500">
              No support tickets or account deletion requests yet.
            </div>
          ) : grievances.map((g) => (
            <div key={g.id} className="bg-white border border-[#E9E1D8] rounded-2xl p-5 flex flex-wrap justify-between gap-4 shadow-xs">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${STATUS_STYLES[g.status] || 'bg-stone-100'}`}>{g.status}</span>
                  <span className="text-xs font-semibold uppercase text-stone-500">{g.type.replace('_', ' ')}</span>
                </div>
                <div className="font-bold text-[#292525] mt-1">{g.subject}</div>
                <p className="text-sm text-stone-600 mt-1">{g.message}</p>
                <div className="text-xs text-stone-500 mt-1">{g.name} ({g.email || 'no email'})</div>
              </div>
              <select
                className="px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm h-fit bg-white font-semibold"
                value={g.status}
                onChange={async (e) => {
                  await apiRequest(`/api/admin/grievances/${g.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
                  loadAll();
                }}
              >
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged (48h SLA)</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {tab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-[#E9E1D8] rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#292525]">Tax, Fees &amp; Legal Compliance Settings</h3>
              <p className="text-sm text-stone-500">These values power checkout GST u/s 9(5) math and your live Play Store legal URLs.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              {['/privacy-policy', '/terms', '/refund-policy', '/delete-account'].map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0D9A0]/30 text-[#4A0712] hover:bg-[#4A0712] border border-[#D8B66B]">
                  {u} <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              ['brandName', 'Brand Name', 'text'],
              ['launchCity', 'Launch City / Hub', 'text'],
              ['maxDeliveryRadiusKm', 'Max Delivery Radius (km)', 'number'],
              ['ratePerKmBelowThreshold', 'Rate Below Threshold (₹/km)', 'number'],
              ['freeDeliveryMinOrder', 'Free-km Order Threshold (₹)', 'number'],
              ['freeDeliveryKm', 'Free Distance Above Threshold (km)', 'number'],
              ['ratePerKmAfterFreeKm', 'Rate After Free km (₹/km)', 'number'],
              ['minOrder0To5Km', 'Min Order 0–5 km (₹)', 'number'],
              ['minOrder5To10Km', 'Min Order 5–10 km (₹)', 'number'],
              ['minOrder10To18Km', 'Min Order 10–18 km (₹)', 'number'],
              ['cashbackPct', 'Cashback Earned (%)', 'number'],
              ['maxCashbackPerOrder', 'Max Cashback per Order (₹)', 'number'],
              ['platformFee', 'Platform Fee (₹)', 'number'],
              ['gstFoodPct', 'Food GST u/s 9(5) (%)', 'number'],
              ['gstDeliveryPct', 'Rider Delivery GST (%)', 'number'],
              ['defaultCommissionPct', 'Default Commission (%)', 'number'],
              ['companyLegalName', 'Company Legal Name', 'text'],
              ['fssaiCentralLicense', 'Central FSSAI License #', 'text'],
              ['gstin', 'Platform GSTIN', 'text'],
              ['supportEmail', 'Support Email', 'email'],
              ['supportPhone', 'Support Phone', 'text'],
              ['grievanceOfficerName', 'Grievance Officer Name', 'text'],
              ['grievanceOfficerEmail', 'Grievance Officer Email', 'email'],
              ['grievanceOfficerPhone', 'Grievance Officer Phone', 'text'],
            ].map(([key, label, type]) => (
              <label key={key} className="block">
                <span className="text-xs font-semibold text-stone-600">{label}</span>
                <input
                  type={type}
                  step="any"
                  className="mt-1 w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm"
                  value={settings[key] ?? ''}
                  onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-stone-600">Registered Head Office Address</span>
            <input className="mt-1 w-full px-3 py-2 border border-[#E9E1D8] rounded-xl text-sm" value={settings.companyAddress ?? ''} onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })} />
          </label>
          <button type="submit" className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#F36B21] text-white font-semibold rounded-xl hover:bg-[#dc5b16] cursor-pointer">
            <CheckCircle2 className="w-4 h-4" />
            Save Settings &amp; Update Legal Pages
          </button>
        </form>
      )}

      {tab === 'health' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'p50 Latency', value: `${metrics?.latency?.p50Ms ?? 0} ms` },
              { label: 'p95 Latency', value: `${metrics?.latency?.p95Ms ?? 0} ms` },
              { label: 'p99 Latency', value: `${metrics?.latency?.p99Ms ?? 0} ms` },
              { label: 'Error Rate', value: `${metrics?.latency?.errorRatePct ?? 0}%` },
              { label: 'Cache Hit Rate', value: `${metrics?.cache?.hitRatePct ?? 0}%` },
              { label: 'Stampedes Coalesced', value: metrics?.cache?.coalesced ?? 0 },
              { label: 'Razorpay Breaker', value: (metrics?.circuitBreakers?.razorpay?.state || 'closed').toUpperCase() },
              { label: 'Admin MFA Enforced', value: metrics?.mfaEnforced ? 'YES' : 'OFF (Optional)' },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-[#E9E1D8] rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{card.label}</div>
                <div className="text-xl font-extrabold text-[#292525] mt-1">{card.value}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E9E1D8] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#292525] inline-flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  Tracked Errors ({errorsData?.summary?.uniqueIssues ?? 0})
                </h3>
                <span className="text-xs text-stone-500">{errorsData?.summary?.totalEvents ?? 0} events</span>
              </div>
              {(!errorsData?.issues || errorsData.issues.length === 0) ? (
                <div className="text-sm text-stone-500 py-4 text-center">No errors recorded since last restart.</div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {errorsData.issues.map((err) => (
                    <div key={err.fingerprint} className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 text-xs space-y-1">
                      <div className="flex justify-between font-bold text-[#292525]">
                        <span className="truncate">{err.message}</span>
                        <span className="text-rose-700 shrink-0 ml-2">&times;{err.count}</span>
                      </div>
                      <div className="text-stone-500">{err.source} &bull; {err.path || '/'} &bull; #{err.fingerprint}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E9E1D8] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#292525]">Tamper-Proof Audit Log</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  auditData?.chainStatus?.valid !== false
                    ? 'bg-[#F0D9A0]/35 text-[#4A0712] border-[#D8B66B]'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {auditData?.chainStatus?.valid !== false ? 'Chain Valid' : 'Chain Broken!'}
                </span>
              </div>
              {(!auditData?.logs || auditData.logs.length === 0) ? (
                <div className="text-sm text-stone-500 py-4 text-center">No audit entries yet.</div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {auditData.logs.map((entry) => (
                    <div key={entry.id} className="p-3 rounded-xl border border-[#E9E1D8] text-xs space-y-0.5">
                      <div className="flex justify-between font-bold text-[#292525]">
                        <span>#{entry.seq} {entry.action}</span>
                        <span className="text-stone-400 font-normal">{String(entry.createdAt || '').slice(0, 16).replace('T', ' ')}</span>
                      </div>
                      <div className="text-stone-600">{entry.summary}</div>
                      <div className="text-[10px] text-stone-400 truncate">hash: {entry.hash}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
