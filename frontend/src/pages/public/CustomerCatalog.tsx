import { useState, useMemo, useEffect } from 'react';
import axios from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  ShoppingCart, Search, Plus, Minus, Trash2, X, CheckCircle2, Package,
  Phone, MapPin, Store, ArrowRight, Sparkles, Tag, UserCheck, LogOut, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { resolveProductImageUrl } from '../../components/ProductImageUpload';

const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
});

const STORAGE_PHONE_KEY = 'catalogCustomerPhone';

interface CartItem {
  product: any;
  quantity: number;
}

const CustomerCatalog = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [verifiedPhone, setVerifiedPhone] = useState<string>(() => {
    const paramPhone = searchParams.get('phone')?.trim();
    if (paramPhone) return paramPhone;
    return localStorage.getItem(STORAGE_PHONE_KEY) || '';
  });
  const [phoneInput, setPhoneInput] = useState(verifiedPhone);
  const [verifyError, setVerifyError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc'>('name');
  const [onlyInStock, setOnlyInStock] = useState(false);

  const [cart, setCart] = useState<Record<number, CartItem>>({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<any>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);

  // Store-only query first, or full customer-priced catalog when verifiedPhone is present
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
              'Phone number is not registered in Customer Master.',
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
  const customer = data?.customer || null;
  const products: any[] = data?.products || [];
  const categories: any[] = data?.categories || [];
  const brands: any[] = data?.brands || [];

  const formatMoney = (amount: number | string) => {
    const num = Number(amount) || 0;
    const sym = store.currencySymbol || '₹';
    const fixed = num.toFixed(2);
    return store.currencyPosition === 'AFTER' ? `${fixed} ${sym}` : `${sym} ${fixed}`;
  };

  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phoneInput.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7) {
      setVerifyError('Please enter a valid registered phone number.');
      return;
    }

    setVerifyError('');
    setIsVerifying(true);
    try {
      const res = await publicApi.get('/public/catalog/verify-customer', {
        params: { phone: trimmed },
      });
      localStorage.setItem(STORAGE_PHONE_KEY, res.data.phone || trimmed);
      setVerifiedPhone(res.data.phone || trimmed);
      setCart({});
      toast.success(`Welcome, ${res.data.name}!`);
    } catch (err: any) {
      setVerifyError(
        err?.response?.data?.message ||
          'Phone number not found in Customer Master. Please contact the store.',
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSwitchCustomer = () => {
    localStorage.removeItem(STORAGE_PHONE_KEY);
    setVerifiedPhone('');
    setPhoneInput('');
    setVerifyError('');
    setCart({});
    setIsCartOpen(false);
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
      if (onlyInStock && Number(p.currentStock || 0) <= 0) return false;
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
  }, [products, selectedCategory, selectedBrand, onlyInStock, searchTerm, sortBy]);

  const cartItems = Object.values(cart);
  const totalCartCount = cartItems.reduce((s, it) => s + it.quantity, 0);
  const totalCartAmount = cartItems.reduce(
    (s, it) => s + it.quantity * Number(it.product.sellingRate || 0),
    0,
  );

  const addToCart = (product: any) => {
    const stock = Number(product.currentStock || 0);
    if (stock <= 0) {
      toast.error('This product is currently out of stock.');
      return;
    }
    setCart((prev) => {
      const existing = prev[product.id];
      const nextQty = (existing?.quantity || 0) + 1;
      if (nextQty > stock) {
        toast.error(`Only ${stock} ${product.unit?.shortCode || ''} available.`);
        return prev;
      }
      return { ...prev, [product.id]: { product, quantity: nextQty } };
    });
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) => {
      const existing = prev[productId];
      if (!existing) return prev;
      const stock = Number(existing.product.currentStock || 0);
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      if (nextQty > stock) {
        toast.error(`Maximum available stock is ${stock}.`);
        return prev;
      }
      return { ...prev, [productId]: { ...existing, quantity: nextQty } };
    });
  };

  const removeFromCart = (productId: number) => {
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        customerPhone: customer?.phone || verifiedPhone,
        items: cartItems.map((it) => ({
          productId: it.product.id,
          quantity: it.quantity,
        })),
      };
      const res = await publicApi.post('/public/catalog/orders', payload);
      return res.data;
    },
    onSuccess: (order) => {
      setConfirmedOrder(order);
      setCart({});
      setIsCartOpen(false);
      queryClient.invalidateQueries({ queryKey: ['publicCatalog', verifiedPhone] });
      toast.success(`Order ${order.orderNo} placed successfully!`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Could not place order. Please try again.');
    },
  });

  // Phone verification gate when customer is not yet verified in Customer Master
  if (!isLoading && !customer) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-emerald-50 flex items-center justify-center p-4 font-sans">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
          <div className="bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white p-6 text-center space-y-2">
            {resolveProductImageUrl(store.logoImage) ? (
              <img
                src={resolveProductImageUrl(store.logoImage)}
                alt={store.shopName}
                className="w-16 h-16 mx-auto rounded-2xl object-contain bg-white p-1.5 shadow-md"
              />
            ) : (
              <div className="w-14 h-14 mx-auto rounded-2xl bg-white/15 flex items-center justify-center">
                <Store size={28} />
              </div>
            )}
            <h1 className="text-xl font-black tracking-tight">{store.shopName || 'Customer Catalog'}</h1>
            {(store.city || store.shopAddress) && (
              <p className="text-xs text-blue-100 flex items-center justify-center gap-1">
                <MapPin size={12} /> {store.city || store.shopAddress}
              </p>
            )}
          </div>

          <form onSubmit={handleVerifyPhone} className="p-6 space-y-4">
            <div className="text-center">
              <h2 className="text-base font-black text-slate-900">Enter Your Mobile Number</h2>
              <p className="text-xs text-slate-500 mt-1">
                Verify your registered phone number to view products and your customer pricing.
              </p>
            </div>

            {verifyError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-bold">{verifyError}</p>
                  {store.phone && (
                    <a href={`tel:${store.phone}`} className="inline-flex items-center gap-1 text-red-800 underline font-bold mt-1">
                      <Phone size={11} /> Call Store: {store.phone}
                    </a>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Registered Phone Number *</label>
              <div className="relative">
                <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  required
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (verifyError) setVerifyError('');
                  }}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-colors disabled:opacity-50"
            >
              {isVerifying ? 'Checking...' : 'Continue to Catalog'} <ArrowRight size={16} />
            </button>

            {store.phone && (
              <p className="text-center text-[11px] text-slate-500 pt-1">
                Need help? Contact{' '}
                <a href={`tel:${store.phone}`} className="font-bold text-blue-600 hover:underline">
                  {store.phone}
                </a>
              </p>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans text-slate-900">
      {/* Sticky E-Commerce Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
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
            <div className="min-w-0">
              <h1 className="font-black text-sm sm:text-lg text-slate-900 truncate leading-tight">
                {store.shopName || 'Product Catalog'}
              </h1>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                {customer && (
                  <span className="truncate flex items-center gap-1 font-bold text-emerald-700 max-w-[170px] sm:max-w-xs">
                    <UserCheck size={11} className="shrink-0" /> {customer.name} ({customer.phone})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:order-last shrink-0">
            <button
              type="button"
              onClick={handleSwitchCustomer}
              title="Switch Customer Phone"
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1"
            >
              <LogOut size={14} />
              <span className="hidden md:inline">Switch</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="relative bg-[#0F172A] hover:bg-[#1E293B] text-white px-3 sm:px-4 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm transition-colors"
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

          <div className="w-full sm:w-64 md:w-80 sm:ml-auto">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products, brands, categories..."
                className="w-full pl-9 pr-8 py-2 bg-slate-100 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs sm:text-sm outline-none transition-all"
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
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-6 pb-24">
        {/* Customer Banner */}
        <div className="bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#0EA5E9] text-white rounded-2xl p-3.5 sm:p-6 mb-4 shadow-md flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold mb-1.5">
              <Sparkles size={11} /> Welcome, {customer?.name}
            </div>
            <h2 className="text-base sm:text-2xl font-black tracking-tight leading-snug">
              Product Catalog
            </h2>
            <p className="text-[11px] sm:text-sm text-blue-100 mt-0.5 line-clamp-2">
              Showing rates configured for your account ({customer?.phone}). Add items and order in 1 click.
            </p>
          </div>
          <div className="bg-white/15 backdrop-blur-xs rounded-xl px-3 sm:px-4 py-2 text-center shrink-0">
            <div className="text-[10px] sm:text-[11px] uppercase font-bold text-blue-100">Items</div>
            <div className="text-lg sm:text-2xl font-black leading-tight">{products.length}</div>
          </div>
        </div>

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
              <button
                type="button"
                onClick={() => setOnlyInStock(!onlyInStock)}
                className={`h-8 px-3 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                  onlyInStock
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${onlyInStock ? 'bg-white' : 'bg-emerald-500'}`} />
                In Stock Only
              </button>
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
              const stock = Number(product.currentStock || 0);
              const inCart = cart[product.id]?.quantity || 0;
              const sellingRate = Number(product.sellingRate || 0);
              const mrp = Number(product.mrp || 0);
              const hasDiscount = mrp > sellingRate && mrp > 0;
              const discountPct = hasDiscount ? Math.round(((mrp - sellingRate) / mrp) * 100) : 0;

              return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 transition-all overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => setPreviewProduct(product)}
                    className="relative h-36 sm:h-48 bg-slate-50 flex items-center justify-center p-3 cursor-pointer group overflow-hidden border-b border-slate-100"
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={product.name}
                        className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-300">
                        <Package size={42} />
                      </div>
                    )}

                    {product.isCustomerRate ? (
                      <span className="absolute top-2.5 left-2.5 bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                        Your Rate
                      </span>
                    ) : hasDiscount && discountPct > 0 ? (
                      <span className="absolute top-2.5 left-2.5 bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                        {discountPct}% OFF
                      </span>
                    ) : null}

                    {stock <= 0 ? (
                      <span className="absolute top-2.5 right-2.5 bg-slate-800/85 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Out of Stock
                      </span>
                    ) : stock <= 5 ? (
                      <span className="absolute top-2.5 right-2.5 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Only {stock} left
                      </span>
                    ) : null}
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
                        onClick={() => setPreviewProduct(product)}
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
                      <div className="flex items-baseline gap-2">
                        <span className="text-base sm:text-lg font-black text-slate-900">
                          {formatMoney(sellingRate)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatMoney(mrp)}
                          </span>
                        )}
                      </div>

                      {inCart > 0 ? (
                        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, -1)}
                            className="w-8 h-8 rounded-lg bg-white text-emerald-700 hover:bg-emerald-600 hover:text-white flex items-center justify-center shadow-xs transition-colors"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="font-black text-sm text-emerald-900">{inCart}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, 1)}
                            disabled={inCart >= stock}
                            className="w-8 h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 flex items-center justify-center shadow-xs transition-colors"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={stock <= 0}
                          onClick={() => addToCart(product)}
                          className={`w-full py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                            stock <= 0
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                          }`}
                        >
                          <ShoppingCart size={14} />
                          {stock <= 0 ? 'Out of Stock' : 'Add to Cart'}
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

      {/* Product Preview Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-50 h-60 flex items-center justify-center p-4 border-b">
              {resolveProductImageUrl(previewProduct.imageUrl) ? (
                <img
                  src={resolveProductImageUrl(previewProduct.imageUrl)}
                  alt={previewProduct.name}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <Package size={64} className="text-slate-300" />
              )}
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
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
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-black text-slate-900">
                    {formatMoney(previewProduct.sellingRate)}
                  </span>
                  {Number(previewProduct.mrp) > Number(previewProduct.sellingRate) && (
                    <span className="ml-2 text-sm text-slate-400 line-through">
                      {formatMoney(previewProduct.mrp)}
                    </span>
                  )}
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    Number(previewProduct.currentStock) > 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-600'
                  }`}
                >
                  {Number(previewProduct.currentStock) > 0
                    ? `In Stock (${previewProduct.currentStock} ${previewProduct.unit?.shortCode || ''})`
                    : 'Out of Stock'}
                </span>
              </div>
              <button
                type="button"
                disabled={Number(previewProduct.currentStock) <= 0}
                onClick={() => {
                  addToCart(previewProduct);
                  setPreviewProduct(null);
                  setIsCartOpen(true);
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <ShoppingCart size={16} />
                {Number(previewProduct.currentStock) <= 0 ? 'Out of Stock' : 'Add to Cart & Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & 1-Click Order Drawer (No Name/Phone Inputs — Auto-Linked to Customer Master) */}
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
                        <p className="font-bold text-xs sm:text-sm text-slate-900 truncate">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatMoney(product.sellingRate)} × {quantity} ={' '}
                          <b className="text-slate-900">{formatMoney(Number(product.sellingRate) * quantity)}</b>
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, -1)}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-200 flex items-center justify-center"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="font-black text-xs w-6 text-center">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, 1)}
                            disabled={quantity >= Number(product.currentStock || 0)}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(product.id)}
                        className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {cartItems.length > 0 && customer && (
              <div className="p-4 border-t border-slate-200 bg-white space-y-3 shrink-0">
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-blue-900 uppercase text-[10px] tracking-wide flex items-center gap-1">
                      <UserCheck size={12} /> Customer Account
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchCustomer}
                      className="text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      Change
                    </button>
                  </div>
                  <p className="font-bold text-slate-900 text-sm">{customer.name}</p>
                  <p className="text-slate-600 font-semibold">{customer.phone}</p>
                  {customer.address && <p className="text-slate-500">{customer.address}</p>}
                </div>

                <div className="flex justify-between items-center text-sm font-black text-slate-900 pt-1">
                  <span>Order Total</span>
                  <span className="text-lg text-emerald-700">{formatMoney(totalCartAmount)}</span>
                </div>

                <button
                  type="button"
                  disabled={placeOrderMutation.isPending}
                  onClick={() => placeOrderMutation.mutate()}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={18} />
                  {placeOrderMutation.isPending ? 'Placing Order...' : 'Place Order'}
                </button>
              </div>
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
                  <span className="text-slate-500">Customer:</span>
                  <span className="font-bold text-slate-900">{confirmedOrder.customerName}</span>
                </div>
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
    </div>
  );
};

export default CustomerCatalog;
