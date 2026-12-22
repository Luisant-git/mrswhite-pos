import { useState, useMemo, useEffect } from 'react';
import axios from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  ShoppingCart, Search, Plus, Minus, Trash2, X, CheckCircle2, Package,
  Phone, MapPin, Store, ArrowRight, Sparkles, Tag, UserCheck, AlertCircle, ZoomIn
} from 'lucide-react';
import toast from 'react-hot-toast';
import { resolveProductImageUrl } from '../../components/ProductImageUpload';
import { ZoomableImageModal } from '../../components/ZoomableImageModal';
import {
  DEFAULT_FAVICON,
  DEFAULT_TITLE,
  SHOP_FAVICON,
  SHOP_TITLE,
  setPageBranding,
} from '../../utils/branding';

const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
});

const STORAGE_PHONE_KEY = 'catalogCustomerPhone';

const CustomerCatalog = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [verifiedPhone, setVerifiedPhone] = useState<string>(() => {
    const paramPhone = searchParams.get('phone')?.trim();
    if (paramPhone) return paramPhone;
    return localStorage.getItem(STORAGE_PHONE_KEY) || '';
  });
  const [phoneInput, setPhoneInput] = useState(verifiedPhone);
  const [regCustomerName, setRegCustomerName] = useState('');
  const [regShopName, setRegShopName] = useState('');
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc'>('name');

  // Store productId -> quantity so customer-wise prices update dynamically on phone verification
  const [cartQtyMap, setCartQtyMap] = useState<Record<number, number>>({});
  const [qtyDrafts, setQtyDrafts] = useState<Record<number, string>>({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<any>(null);
  const [previewQty, setPreviewQty] = useState<string>('1');
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['publicCatalog', verifiedPhone],
    queryFn: async () => {
      try {
        const res = await publicApi.get('/public/catalog', {
          params: verifiedPhone ? { phone: verifiedPhone } : undefined,
        });
        return res.data;
      } catch (err: any) {
        if (verifiedPhone && (err?.response?.status === 404 || err?.response?.status === 400)) {
          localStorage.removeItem(STORAGE_PHONE_KEY);
          setVerifiedPhone('');
          setVerifyError(
            err?.response?.data?.message ||
              'Phone number not found in Customer Master.',
          );
          const fallback = await publicApi.get('/public/catalog');
          return fallback.data;
        }
        throw err;
      }
    },
  });

  useEffect(() => {
    const paramPhone = searchParams.get('phone')?.trim();
    if (paramPhone && paramPhone !== verifiedPhone) {
      setVerifiedPhone(paramPhone);
      setPhoneInput(paramPhone);
      localStorage.setItem(STORAGE_PHONE_KEY, paramPhone);
    }
  }, [searchParams, verifiedPhone]);

  const store = data?.store || { shopName: 'Our Store', currencySymbol: '₹', currencyPosition: 'BEFORE' };

  useEffect(() => {
    const shopFavicon = resolveProductImageUrl(store.logoImage) || SHOP_FAVICON;
    setPageBranding(SHOP_TITLE, shopFavicon);
    return () => {
      setPageBranding(DEFAULT_TITLE, DEFAULT_FAVICON);
    };
  }, [store.logoImage]);
  const customer = data?.customer || null;
  const products: any[] = data?.products || [];
  const categories: any[] = data?.categories || [];
  const brands: any[] = data?.brands || [];

  const productById = useMemo(() => {
    const map = new Map<number, any>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const formatMoney = (amount: number | string) => {
    const num = Number(amount) || 0;
    const sym = store.currencySymbol || '₹';
    const fixed = num.toFixed(2);
    return store.currencyPosition === 'AFTER' ? `${fixed} ${sym}` : `${sym} ${fixed}`;
  };

  const verifyPhoneNumber = async (rawPhone: string, silentSuccess = false): Promise<string | null> => {
    const trimmed = rawPhone.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7) {
      setVerifyError('Please enter a valid registered phone number.');
      return null;
    }

    setVerifyError('');
    setIsVerifying(true);
    try {
      const res = await publicApi.get('/public/catalog/verify-customer', {
        params: { phone: trimmed },
      });
      const resolvedPhone = res.data.phone || trimmed;
      localStorage.setItem(STORAGE_PHONE_KEY, resolvedPhone);
      setVerifiedPhone(resolvedPhone);
      setPhoneInput(resolvedPhone);
      setNeedsRegistration(false);
      setIsRegisterModalOpen(false);
      if (!silentSuccess) {
        toast.success(`Welcome back, ${res.data.name}!`);
      }
      return resolvedPhone;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setNeedsRegistration(true);
        setVerifyError('');
        if (!silentSuccess) {
          toast('New retail customer — please enter your Name and Shop Name.');
        }
        return null;
      }
      setVerifyError(
        err?.response?.data?.message ||
          'Unable to verify phone number. Please check and try again.',
      );
      return null;
    } finally {
      setIsVerifying(false);
    }
  };

  const registerRetailCustomer = async (): Promise<string | null> => {
    const trimmedPhone = phoneInput.trim();
    const digits = trimmedPhone.replace(/\D/g, '');
    if (digits.length < 7 || /^0+$/.test(digits)) {
      setVerifyError('Please enter a valid phone number.');
      return null;
    }
    if (!regCustomerName.trim()) {
      setVerifyError('Please enter Customer Name.');
      return null;
    }
    if (!regShopName.trim()) {
      setVerifyError('Please enter Shop Name.');
      return null;
    }

    setVerifyError('');
    setIsRegistering(true);
    try {
      const res = await publicApi.post('/public/catalog/register-customer', {
        phone: trimmedPhone,
        customerName: regCustomerName.trim(),
        shopName: regShopName.trim(),
      });
      const resolvedPhone = res.data.phone || trimmedPhone;
      localStorage.setItem(STORAGE_PHONE_KEY, resolvedPhone);
      setVerifiedPhone(resolvedPhone);
      setPhoneInput(resolvedPhone);
      setNeedsRegistration(false);
      setIsRegisterModalOpen(false);
      setRegCustomerName('');
      setRegShopName('');
      toast.success(
        res.data.alreadyRegistered
          ? `Welcome back, ${res.data.name}!`
          : `Registered ${res.data.name} successfully!`,
      );
      return resolvedPhone;
    } catch (err: any) {
      setVerifyError(err?.response?.data?.message || 'Registration failed. Please try again.');
      return null;
    } finally {
      setIsRegistering(false);
    }
  };

  const handleSwitchCustomer = () => {
    localStorage.removeItem(STORAGE_PHONE_KEY);
    setVerifiedPhone('');
    setPhoneInput('');
    setRegCustomerName('');
    setRegShopName('');
    setNeedsRegistration(false);
    setVerifyError('');
  };

  const activeCategories = useMemo(() => {
    const usedIds = new Set(products.map((p) => p.categoryId).filter(Boolean));
    return categories.filter((c) => usedIds.has(c.id) && c.name?.trim().toUpperCase() !== 'ALL');
  }, [categories, products]);

  const activeBrands = useMemo(() => {
    const usedIds = new Set(products.map((p) => p.brandId).filter(Boolean));
    return brands.filter((b) => usedIds.has(b.id) && b.name?.trim().toUpperCase() !== 'ALL');
  }, [brands, products]);

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (selectedCategory !== 'ALL' && String(p.categoryId || '') !== selectedCategory) return false;
      if (selectedBrand !== 'ALL' && String(p.brandId || '') !== selectedBrand) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const match =
          p.name?.toLowerCase().includes(q) ||
          p.code?.toLowerCase().includes(q) ||
          p.category?.name?.toLowerCase().includes(q) ||
          p.brand?.name?.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return Number(a.sellingRate) - Number(b.sellingRate);
      if (sortBy === 'price_desc') return Number(b.sellingRate) - Number(a.sellingRate);
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [products, selectedCategory, selectedBrand, searchTerm, sortBy]);

  const cartItems = useMemo(() => {
    return Object.entries(cartQtyMap)
      .map(([pidStr, qty]) => {
        const product = productById.get(Number(pidStr));
        if (!product || qty <= 0) return null;
        return { product, quantity: qty };
      })
      .filter(Boolean) as { product: any; quantity: number }[];
  }, [cartQtyMap, productById]);

  const totalCartCount = cartItems.reduce((s, it) => s + it.quantity, 0);
  const totalCartAmount = cartItems.reduce(
    (s, it) => s + it.quantity * Number(it.product.sellingRate || 0),
    0,
  );

  // No stock restriction: retail customers can order any bulk quantity
  const setProductQuantity = (product: any, targetQty: number) => {
    const cleanQty = Math.floor(Number(targetQty) || 0);
    if (cleanQty <= 0) {
      setCartQtyMap((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      setQtyDrafts((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      return;
    }
    setCartQtyMap((prev) => ({ ...prev, [product.id]: cleanQty }));
    setQtyDrafts((prev) => ({ ...prev, [product.id]: String(cleanQty) }));
  };

  const handleManualQtyChange = (product: any, rawVal: string) => {
    setQtyDrafts((prev) => ({ ...prev, [product.id]: rawVal }));
    if (rawVal === '') return;
    const parsed = parseInt(rawVal, 10);
    if (!isNaN(parsed) && parsed > 0) {
      setCartQtyMap((prev) => ({ ...prev, [product.id]: parsed }));
    }
  };

  const handleManualQtyBlur = (product: any) => {
    const draft = qtyDrafts[product.id];
    if (draft === undefined) return;
    const parsed = parseInt(draft, 10);
    if (isNaN(parsed) || parsed <= 0) {
      setProductQuantity(product, 0);
    } else {
      setProductQuantity(product, parsed);
    }
  };

  const placeOrderMutation = useMutation({
    mutationFn: async (params: { phone: string; customerName?: string; shopName?: string }) => {
      const payload = {
        customerPhone: params.phone,
        ...(params.customerName ? { customerName: params.customerName } : {}),
        ...(params.shopName ? { shopName: params.shopName } : {}),
        items: cartItems.map((it) => ({
          productId: it.product.id,
          quantity: it.quantity,
        })),
      };
      const res = await publicApi.post('/public/catalog/orders', payload);
      return res.data;
    },
    onSuccess: (order, vars) => {
      setConfirmedOrder(order);
      setCartQtyMap({});
      setQtyDrafts({});
      setIsCartOpen(false);
      if (vars.phone && !verifiedPhone) {
        localStorage.setItem(STORAGE_PHONE_KEY, vars.phone);
        setVerifiedPhone(vars.phone);
        setPhoneInput(vars.phone);
      }
      setNeedsRegistration(false);
      setRegCustomerName('');
      setRegShopName('');
      queryClient.invalidateQueries({ queryKey: ['publicCatalog'] });
      toast.success(`Order ${order.orderNo} placed successfully!`);
    },
    onError: (err: any) => {
      if (err?.response?.status === 404) {
        setNeedsRegistration(true);
      }
      toast.error(err?.response?.data?.message || 'Could not place order. Please try again.');
    },
  });

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }

    if (customer) {
      placeOrderMutation.mutate({ phone: customer.phone });
      return;
    }

    if (needsRegistration) {
      const trimmedPhone = phoneInput.trim();
      const digits = trimmedPhone.replace(/\D/g, '');
      if (digits.length < 7 || /^0+$/.test(digits)) {
        setVerifyError('Please enter a valid phone number.');
        return;
      }
      if (!regCustomerName.trim()) {
        setVerifyError('Please enter Customer Name.');
        return;
      }
      if (!regShopName.trim()) {
        setVerifyError('Please enter Shop Name.');
        return;
      }
      setVerifyError('');
      placeOrderMutation.mutate({
        phone: trimmedPhone,
        customerName: regCustomerName.trim(),
        shopName: regShopName.trim(),
      });
      return;
    }

    const resolved = await verifyPhoneNumber(phoneInput, true);
    if (!resolved) return;
    placeOrderMutation.mutate({ phone: resolved });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans text-slate-900">
      {/* Static Top Header (scrolls naturally with page) */}
      <header className="bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 space-y-2 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
          {/* Top Row on Mobile: Store Brand + Cart */}
          <div className="flex items-center justify-between gap-2.5 min-w-0 sm:flex-initial">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {resolveProductImageUrl(store.logoImage) ? (
                <img
                  src={resolveProductImageUrl(store.logoImage)}
                  alt={store.shopName}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Store size={18} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h1 className="font-black text-[13px] sm:text-lg text-slate-900 line-clamp-1 sm:truncate leading-tight">
                  {store.shopName || 'Product Catalog'}
                </h1>
                {/* Desktop subtitle */}
                <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-slate-500 mt-0.5">
                  {customer ? (
                    <span className="truncate flex items-center gap-1 font-bold text-emerald-700 max-w-xs">
                      <UserCheck size={11} className="shrink-0" />
                      {customer.name}
                      {customer.contactPerson ? ` (${customer.contactPerson})` : ''} • {customer.phone}
                    </span>
                  ) : (
                    <>
                      {(store.city || store.shopAddress) && (
                        <span className="truncate flex items-center gap-1 max-w-xs">
                          <MapPin size={10} className="text-blue-600 shrink-0" />
                          {store.city || store.shopAddress}
                        </span>
                      )}
                      {store.phone && (
                        <a href={`tel:${store.phone}`} className="flex items-center gap-1 font-semibold text-blue-600 hover:underline shrink-0">
                          <Phone size={10} /> {store.phone}
                        </a>
                      )}
                    </>
                  )}
                </div>
                {/* Mobile compact phone / verified shop */}
                <div className="sm:hidden flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                  {customer ? (
                    <span className="truncate flex items-center gap-1 font-bold text-emerald-700">
                      <UserCheck size={11} className="shrink-0" />
                      {customer.name} • {customer.phone}
                    </span>
                  ) : store.phone ? (
                    <a href={`tel:${store.phone}`} className="flex items-center gap-1 font-bold text-blue-600">
                      <Phone size={10} /> {store.phone}
                    </a>
                  ) : (store.city || store.shopAddress) ? (
                    <span className="truncate flex items-center gap-1">
                      <MapPin size={10} className="text-blue-600 shrink-0" />
                      {store.city || store.shopAddress}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Mobile-only Cart Button right-aligned cleanly */}
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="sm:hidden relative bg-[#0F172A] hover:bg-[#1E293B] text-white px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm shrink-0"
            >
              <ShoppingCart size={15} />
              <span>Cart</span>
              {totalCartCount > 0 && (
                <span className="bg-emerald-500 text-white text-[11px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {totalCartCount}
                </span>
              )}
            </button>
          </div>

          {/* Search + Mobile Retailer Action */}
          <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1 sm:max-w-md sm:ml-auto">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search product name or code..."
                className="w-full pl-9 pr-8 py-2 bg-slate-100 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs sm:text-sm font-medium outline-none transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Mobile Retailer Login / Switch button next to Search */}
            {!customer ? (
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(true)}
                className="sm:hidden bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-2 rounded-xl font-bold text-[11px] flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap"
              >
                <UserCheck size={13} />
                <span>Login / Reg</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSwitchCustomer}
                className="sm:hidden bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 px-2.5 py-2 rounded-xl font-bold text-[11px] shrink-0 whitespace-nowrap"
              >
                Switch
              </button>
            )}
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {!customer ? (
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <UserCheck size={14} />
                <span>Retailer Login / Register</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSwitchCustomer}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl font-bold text-xs transition-colors"
              >
                Switch Shop
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="relative bg-[#0F172A] hover:bg-[#1E293B] text-white px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm transition-colors"
            >
              <ShoppingCart size={16} />
              <span>Cart</span>
              {totalCartCount > 0 && (
                <span className="bg-emerald-500 text-white text-[11px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {totalCartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 pb-24">
        {/* Compact Hero Banner (hidden while searching so matching products appear right at the top) */}
        {!searchTerm.trim() && (
          <div className="bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#0EA5E9] text-white rounded-2xl p-3 sm:p-5 mb-3 sm:mb-4 shadow-md flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold mb-1">
                <Sparkles size={11} /> {customer ? `Welcome, ${customer.name}` : 'Retailer Bulk Order Catalog'}
              </div>
              <h2 className="text-sm sm:text-2xl font-black tracking-tight leading-snug">
                Bulk Wholesale & Retail Ordering
              </h2>
              <p className="text-[11px] sm:text-sm text-blue-100 mt-0.5 line-clamp-2">
                {customer
                  ? `Ordering for ${customer.name}${customer.contactPerson ? ` (${customer.contactPerson})` : ''} • ${customer.phone}`
                  : 'Order any quantity in bulk. Enter your phone number (or register your shop) at checkout.'}
              </p>
            </div>
            <div className="bg-white/15 backdrop-blur-xs rounded-xl px-3 sm:px-4 py-2 text-center shrink-0">
              <div className="text-[10px] sm:text-[11px] uppercase font-bold text-blue-100">Items</div>
              <div className="text-lg sm:text-2xl font-black leading-tight">{products.length}</div>
            </div>
          </div>
        )}

        {/* Active Search Results Banner */}
        {searchTerm.trim() && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 mb-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-blue-900 truncate">
              Found {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'} for &ldquo;{searchTerm.trim()}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="px-2.5 py-1 bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg font-bold shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {/* Category Pills & Aligned Filter Controls */}
        <div className="space-y-2.5 mb-4 sm:mb-5">
          {activeCategories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all shrink-0 ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All ({products.length})
              </button>
              {activeCategories.map((cat) => {
                const count = products.filter((p) => Number(p.categoryId) === Number(cat.id)).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(String(cat.id))}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all shrink-0 ${
                      selectedCategory === String(cat.id)
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:px-3.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
            <div className={`grid gap-2 w-full sm:w-auto sm:flex sm:items-center ${activeBrands.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {activeBrands.length > 0 && (
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="w-full sm:w-auto h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="ALL">All Brands</option>
                  {activeBrands.map((b) => (
                    <option key={b.id} value={String(b.id)}>{b.name}</option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full sm:w-auto h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="name">Sort: Name (A–Z)</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t border-slate-100 sm:border-t-0">
              <span className="text-[11px] font-bold text-slate-500">
                Showing {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
              </span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                Bulk Orders Open
              </span>
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 p-3 animate-pulse space-y-3">
                <div className="h-40 bg-slate-200 rounded-xl" />
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-4 bg-slate-200 rounded w-1/2" />
                <div className="h-9 bg-slate-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
            <p className="text-red-600 font-bold mb-2">Unable to load products right now.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold"
            >
              Try Again
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center text-slate-500">
            <Package size={40} className="mx-auto mb-2 text-slate-300" />
            <p className="font-bold text-slate-700">No products matched your filter</p>
            <p className="text-xs mt-1">Try clearing your search or selecting All.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredProducts.map((product) => {
              const imgUrl = resolveProductImageUrl(product.imageUrl);
              const inCart = cartQtyMap[product.id] || 0;
              const sellingRate = Number(product.sellingRate || 0);

              return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 transition-all overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => {
                      setPreviewProduct(product);
                      setPreviewQty(String(inCart > 0 ? inCart : 1));
                    }}
                    className="relative h-36 sm:h-48 bg-slate-50 flex items-center justify-center p-3 cursor-pointer group overflow-hidden border-b border-slate-100"
                  >
                    {imgUrl ? (
                      <>
                        <img
                          src={imgUrl}
                          alt={product.name}
                          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoomedImage({ src: imgUrl, alt: product.name });
                          }}
                          title="Zoom product image"
                          aria-label={`Zoom ${product.name}`}
                          className="absolute bottom-2 right-2 bg-white/90 hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 px-2 py-1 rounded-full shadow-xs flex items-center gap-1 text-[10px] font-bold transition-colors"
                        >
                          <ZoomIn size={12} />
                          <span className="hidden sm:inline">Zoom</span>
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-300">
                        <Package size={42} />
                      </div>
                    )}

                    {product.isCustomerRate && (
                      <span className="absolute top-2.5 left-2.5 bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                        Your Rate
                      </span>
                    )}
                  </div>

                  <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1 mb-1">
                        {product.category?.name && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                            {product.category.name}
                          </span>
                        )}
                        {product.packSize && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            {product.packSize} {product.packUnit || ''}
                          </span>
                        )}
                      </div>
                      <h3
                        onClick={() => {
                          setPreviewProduct(product);
                          setPreviewQty(String(inCart > 0 ? inCart : 1));
                        }}
                        className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-2 cursor-pointer hover:text-blue-700"
                        title={product.name}
                      >
                        {product.name}
                      </h3>
                      {product.unit?.name && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Unit: {product.unit.shortCode || product.unit.name}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-base sm:text-lg font-black text-slate-900">
                            {formatMoney(sellingRate)}
                          </span>
                          {product.isCustomerRate &&
                            Number(product.baseSellingRate || 0) > 0 &&
                            Number(product.baseSellingRate) !== sellingRate && (
                              <span className="text-xs text-slate-400 line-through">
                                {formatMoney(product.baseSellingRate)}
                              </span>
                            )}
                          {Number(product.taxPercent || 0) > 0 && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Incl. {Number(product.taxPercent)}% Tax
                            </span>
                          )}
                        </div>
                        {Number(product.mrp || 0) > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="font-bold uppercase tracking-wide text-slate-500">MRP:</span>
                            <span className={`font-bold text-slate-500 ${Number(product.mrp) > sellingRate ? 'line-through' : ''}`}>
                              {formatMoney(product.mrp)}
                            </span>
                          </div>
                        )}
                      </div>

                      {inCart > 0 ? (
                        <div className="flex items-center justify-between gap-1 bg-emerald-50 border border-emerald-300 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => setProductQuantity(product, inCart - 1)}
                            className="w-8 h-8 rounded-lg bg-white text-emerald-700 hover:bg-emerald-600 hover:text-white flex items-center justify-center shadow-xs transition-colors shrink-0"
                          >
                            <Minus size={14} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={qtyDrafts[product.id] ?? String(inCart)}
                            onChange={(e) => handleManualQtyChange(product, e.target.value)}
                            onBlur={() => handleManualQtyBlur(product)}
                            onFocus={(e) => e.target.select()}
                            className="w-full min-w-[36px] text-center font-black text-sm text-emerald-900 bg-white border border-emerald-200 rounded-lg py-1 outline-none focus:border-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => setProductQuantity(product, inCart + 1)}
                            className="w-8 h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center shadow-xs transition-colors shrink-0"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setProductQuantity(product, 1)}
                          className="w-full py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                        >
                          <ShoppingCart size={14} />
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Mobile Floating Cart Bar */}
      {totalCartCount > 0 && !isCartOpen && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-[#0F172A] hover:bg-[#1E293B] text-white px-4 py-3.5 rounded-2xl shadow-2xl flex items-center justify-between font-bold text-sm"
          >
            <span className="flex items-center gap-2">
              <span className="bg-emerald-500 text-white text-xs font-black px-2 py-0.5 rounded-full">
                {totalCartCount}
              </span>
              <span>{totalCartCount === 1 ? '1 item in cart' : `${totalCartCount} items in cart`}</span>
            </span>
            <span className="flex items-center gap-1.5 text-emerald-400 font-black">
              {formatMoney(totalCartAmount)} <ArrowRight size={16} />
            </span>
          </button>
        </div>
      )}

      {/* Product Preview Modal with Editable Qty */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onClick={() => {
                const previewImgUrl = resolveProductImageUrl(previewProduct.imageUrl);
                if (previewImgUrl) {
                  setZoomedImage({ src: previewImgUrl, alt: previewProduct.name });
                }
              }}
              className={`relative bg-slate-50 h-60 flex items-center justify-center p-4 border-b ${
                resolveProductImageUrl(previewProduct.imageUrl) ? 'cursor-zoom-in group' : ''
              }`}
            >
              {resolveProductImageUrl(previewProduct.imageUrl) ? (
                <>
                  <img
                    src={resolveProductImageUrl(previewProduct.imageUrl)}
                    alt={previewProduct.name}
                    className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute bottom-3 left-3 bg-white/95 border border-slate-200 text-slate-700 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1">
                    <ZoomIn size={13} className="text-blue-600" />
                    Tap to Zoom
                  </span>
                </>
              ) : (
                <Package size={64} className="text-slate-300" />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewProduct(null);
                }}
                className="absolute top-3 right-3 bg-white/90 hover:bg-white text-slate-700 p-1.5 rounded-full shadow"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {previewProduct.category?.name && (
                  <span className="text-[11px] font-bold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full">
                    {previewProduct.category.name}
                  </span>
                )}
                {previewProduct.brand?.name && (
                  <span className="text-[11px] font-bold bg-amber-50 text-amber-700 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Tag size={10} /> {previewProduct.brand.name}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-black text-slate-900">{previewProduct.name}</h3>
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-2xl font-black text-slate-900">
                      {formatMoney(previewProduct.sellingRate)}
                    </span>
                    {previewProduct.isCustomerRate &&
                      Number(previewProduct.baseSellingRate || 0) > 0 &&
                      Number(previewProduct.baseSellingRate) !== Number(previewProduct.sellingRate) && (
                        <span className="text-sm text-slate-400 line-through">
                          {formatMoney(previewProduct.baseSellingRate)}
                        </span>
                      )}
                    {Number(previewProduct.taxPercent || 0) > 0 && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        Incl. {Number(previewProduct.taxPercent)}% Tax
                      </span>
                    )}
                  </div>
                  {Number(previewProduct.mrp || 0) > 0 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-bold uppercase tracking-wide text-slate-500">MRP Rate:</span>
                      <span className={`font-bold text-slate-600 ${Number(previewProduct.mrp) > Number(previewProduct.sellingRate) ? 'line-through' : ''}`}>
                        {formatMoney(previewProduct.mrp)}
                      </span>
                    </div>
                  )}
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 shrink-0">
                  Bulk Order Available
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs font-bold text-slate-600">Quantity:</span>
                <div className="flex items-center gap-1.5 bg-slate-100 rounded-xl p-1 flex-1 max-w-[180px]">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewQty((q) => String(Math.max(1, (parseInt(q || '1', 10) || 1) - 1)))
                    }
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    min="1"
                    value={previewQty}
                    onChange={(e) => setPreviewQty(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="w-full text-center font-black text-sm bg-white border border-slate-200 rounded-lg py-1 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewQty((q) => String((parseInt(q || '1', 10) || 1) + 1))
                    }
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const qtyNum = Math.max(1, parseInt(previewQty || '1', 10) || 1);
                  setProductQuantity(previewProduct, qtyNum);
                  setPreviewProduct(null);
                  setIsCartOpen(true);
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <ShoppingCart size={16} />
                Add to Cart & Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Registered-Phone Checkout Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end"
          onClick={() => setIsCartOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0F172A] text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <ShoppingCart size={20} className="text-emerald-400" />
                <div>
                  <h2 className="font-bold text-base">Your Cart</h2>
                  <p className="text-[11px] text-slate-300">{totalCartCount} item(s) selected</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="p-1.5 hover:bg-white/15 rounded-full"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
              {cartItems.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <ShoppingCart size={44} className="mx-auto mb-2 opacity-40" />
                  <p className="font-bold text-slate-600">Your cart is empty</p>
                  <p className="text-xs mt-1">Add products from the catalog to place an order.</p>
                </div>
              ) : (
                cartItems.map(({ product, quantity }) => {
                  const imgUrl = resolveProductImageUrl(product.imageUrl);
                  return (
                    <div
                      key={product.id}
                      className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-3 shadow-2xs"
                    >
                      <div className="w-14 h-14 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-center p-1 shrink-0">
                        {imgUrl ? (
                          <img src={imgUrl} alt={product.name} className="max-h-full max-w-full object-contain" />
                        ) : (
                          <Package size={22} className="text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-xs sm:text-sm text-slate-900 truncate">{product.name}</p>
                          {product.isCustomerRate && (
                            <span className="text-[9px] font-black bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded shrink-0">
                              Your Rate
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {formatMoney(product.sellingRate)}
                          {Number(product.mrp || 0) > 0 && (
                            <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                              (MRP: {formatMoney(product.mrp)})
                            </span>
                          )}
                          {product.isCustomerRate &&
                            Number(product.baseSellingRate || 0) > 0 &&
                            Number(product.baseSellingRate) !== Number(product.sellingRate) && (
                              <span className="ml-1 text-[11px] text-slate-400 line-through">
                                {formatMoney(product.baseSellingRate)}
                              </span>
                            )}{' '}
                          × {quantity} ={' '}
                          <b className="text-slate-900">{formatMoney(Number(product.sellingRate) * quantity)}</b>
                        </p>
                        <div className="flex items-center gap-1.5 mt-2">
                          <button
                            type="button"
                            onClick={() => setProductQuantity(product, quantity - 1)}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-200 flex items-center justify-center shrink-0"
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={qtyDrafts[product.id] ?? String(quantity)}
                            onChange={(e) => handleManualQtyChange(product, e.target.value)}
                            onBlur={() => handleManualQtyBlur(product)}
                            onFocus={(e) => e.target.select()}
                            className="w-16 text-center font-black text-xs border border-slate-300 rounded-lg py-1 outline-none focus:border-blue-500 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setProductQuantity(product, quantity + 1)}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-200 flex items-center justify-center shrink-0"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setProductQuantity(product, 0)}
                        className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg shrink-0"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {cartItems.length > 0 && (
              <form onSubmit={handlePlaceOrder} className="p-4 border-t border-slate-200 bg-white space-y-3 shrink-0">
                {customer ? (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-blue-900 uppercase text-[10px] tracking-wide flex items-center gap-1">
                        <UserCheck size={12} /> Retail Shop Details
                      </span>
                      <button
                        type="button"
                        onClick={handleSwitchCustomer}
                        className="text-[11px] font-bold text-blue-700 hover:underline"
                      >
                        Change Phone
                      </button>
                    </div>
                    <p className="font-black text-slate-900 text-sm">{customer.name}</p>
                    {customer.contactPerson && (
                      <p className="text-slate-700 font-semibold">Contact: {customer.contactPerson}</p>
                    )}
                    <p className="text-slate-600 font-semibold">{customer.phone}</p>
                    {customer.address && <p className="text-slate-500">{customer.address}</p>}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setNeedsRegistration(false);
                          setVerifyError('');
                        }}
                        className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-all ${
                          !needsRegistration
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Existing Customer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNeedsRegistration(true);
                          setVerifyError('');
                        }}
                        className={`py-2 px-2 rounded-lg text-xs font-black transition-all ${
                          needsRegistration
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                        }`}
                      >
                        + New Customer? Register
                      </button>
                    </div>
                    <label className="block text-xs font-bold text-slate-700">
                      Retailer Phone Number *
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={phoneInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPhoneInput(val);
                            if (verifyError) setVerifyError('');
                          }}
                          placeholder="Enter phone number"
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isVerifying}
                        onClick={() => verifyPhoneNumber(phoneInput)}
                        className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shrink-0 disabled:opacity-50"
                      >
                        {isVerifying ? '...' : 'Get Details'}
                      </button>
                    </div>

                    {needsRegistration && (
                      <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2.5">
                        <p className="text-[11px] font-black text-blue-900 uppercase tracking-wide">
                          New Retail Shop Registration
                        </p>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Customer Name *
                          </label>
                          <input
                            type="text"
                            required={needsRegistration}
                            value={regCustomerName}
                            onChange={(e) => {
                              setRegCustomerName(e.target.value);
                              if (verifyError) setVerifyError('');
                            }}
                            placeholder="Enter your name"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Shop Name *
                          </label>
                          <input
                            type="text"
                            required={needsRegistration}
                            value={regShopName}
                            onChange={(e) => {
                              setRegShopName(e.target.value);
                              if (verifyError) setVerifyError('');
                            }}
                            placeholder="Enter your retail shop / store name"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    )}

                    {verifyError && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-xs text-red-700 flex items-start gap-2">
                        <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-600" />
                        <p className="font-bold">{verifyError}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between items-center text-sm font-black text-slate-900 pt-1">
                  <span>Order Total <span className="text-[11px] font-semibold text-slate-500">(Incl. Tax)</span></span>
                  <span className="text-lg text-emerald-700">{formatMoney(totalCartAmount)}</span>
                </div>

                <button
                  type="submit"
                  disabled={placeOrderMutation.isPending || isVerifying || isRegistering}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={18} />
                  {placeOrderMutation.isPending
                    ? 'Placing Order...'
                    : needsRegistration && !customer
                      ? 'Register Shop & Place Order'
                      : 'Place Order'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Order Confirmation Modal */}
      {confirmedOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-emerald-600 text-white p-6 text-center">
              <CheckCircle2 size={48} className="mx-auto mb-2" />
              <h2 className="text-xl font-black">Order Placed Successfully!</h2>
              <p className="text-emerald-100 text-xs mt-1">
                Order No: <b className="text-white text-sm">{confirmedOrder.orderNo}</b>
              </p>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 border border-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-500">Shop Name:</span>
                  <span className="font-bold text-slate-900">{confirmedOrder.shopName || confirmedOrder.customerName}</span>
                </div>
                {confirmedOrder.contactPerson && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer Name:</span>
                    <span className="font-bold text-slate-900">{confirmedOrder.contactPerson}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Phone:</span>
                  <span className="font-bold text-slate-900">{confirmedOrder.customerPhone}</span>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl px-3">
                {(confirmedOrder.items || []).map((it: any, idx: number) => (
                  <div key={idx} className="py-2 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-800">{it.productName}</p>
                      <p className="text-slate-500">
                        {it.quantity} {it.unit} × {formatMoney(it.rate)}
                      </p>
                    </div>
                    <span className="font-black text-slate-900">{formatMoney(it.amount)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center text-base font-black pt-1">
                <span>Total Amount</span>
                <span className="text-emerald-700">{formatMoney(confirmedOrder.grandTotal)}</span>
              </div>

              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                className="w-full py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-bold text-sm"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Retailer Login / Registration Modal */}
      {isRegisterModalOpen && !customer && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsRegisterModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0F172A] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store size={18} className="text-emerald-400" />
                <div>
                  <h3 className="font-bold text-sm">Retailer Login / New Registration</h3>
                  <p className="text-[11px] text-slate-300">For retail & wholesale shop buyers</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                className="p-1 hover:bg-white/15 rounded-full"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setNeedsRegistration(false);
                    setVerifyError('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-all ${
                    !needsRegistration
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Existing Customer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNeedsRegistration(true);
                    setVerifyError('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-black transition-all ${
                    needsRegistration
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  + New Customer? Register
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (verifyError) setVerifyError('');
                    }}
                    placeholder="Enter mobile number"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold outline-none focus:border-blue-500"
                  />
                  {!needsRegistration && (
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={() => verifyPhoneNumber(phoneInput)}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                    >
                      {isVerifying ? '...' : 'Verify'}
                    </button>
                  )}
                </div>
              </div>

              {needsRegistration && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
                    <input
                      type="text"
                      value={regCustomerName}
                      onChange={(e) => {
                        setRegCustomerName(e.target.value);
                        if (verifyError) setVerifyError('');
                      }}
                      placeholder="Enter owner / contact person name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Shop Name *</label>
                    <input
                      type="text"
                      value={regShopName}
                      onChange={(e) => {
                        setRegShopName(e.target.value);
                        if (verifyError) setVerifyError('');
                      }}
                      placeholder="Enter retail shop / store name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isRegistering}
                    onClick={registerRetailCustomer}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm disabled:opacity-50"
                  >
                    {isRegistering ? 'Registering...' : 'Register Retail Shop'}
                  </button>
                </>
              )}

              {verifyError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-600" />
                  <p className="font-bold">{verifyError}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {zoomedImage && (
        <ZoomableImageModal
          src={zoomedImage.src}
          alt={zoomedImage.alt}
          onClose={() => setZoomedImage(null)}
        />
      )}
    </div>
  );
};

export default CustomerCatalog;
