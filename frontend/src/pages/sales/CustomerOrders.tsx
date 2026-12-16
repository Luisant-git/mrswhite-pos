import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Eye, Trash2, ArrowRightLeft, FileText, RefreshCw, ShoppingBag, X,
  Copy, ExternalLink, QrCode, Share2, Phone, Package, CheckSquare, Square
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useSettings } from '../../contexts/SettingsContext';
import PaginationControls from '../../components/PaginationControls';
import DeleteConfirmationModal from '../../components/DeleteConfirmationModal';
import { resolveProductImageUrl } from '../../components/ProductImageUpload';

const CustomerOrders = () => {
  const { formatCurrency, settings } = useSettings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Converted'>('ALL');
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [viewOrder, setViewOrder] = useState<any>(null);
  const [itemToDelete, setItemToDelete] = useState<any>(null);
  const [showQrModal, setShowQrModal] = useState(false);

  const catalogUrl = `${window.location.origin}/shop`;

  const { data: orders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['customerOrders'],
    queryFn: async () => (await api.get('/orders', { params: { orderSource: 'CATALOG' } })).data,
    refetchInterval: 15000,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/orders/${id}`),
    onSuccess: () => {
      toast.success('Order cancelled and stock restored');
      queryClient.invalidateQueries({ queryKey: ['customerOrders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setItemToDelete(null);
      if (viewOrder) setViewOrder(null);
    },
    onError: () => {
      toast.error('Failed to cancel order');
      setItemToDelete(null);
    },
  });

  const bulkSaleMutation = useMutation({
    mutationFn: (orderIds: number[]) => api.post('/orders/bulk-convert-to-sale', { orderIds }),
    onSuccess: (res) => {
      const count = res?.data?.count ?? selectedIds.length;
      toast.success(`Converted ${count} order(s) to Sale Invoices!`);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['customerOrders'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Bulk conversion to Sale failed');
    },
  });

  const bulkEstMutation = useMutation({
    mutationFn: (orderIds: number[]) => api.post('/orders/bulk-convert-to-estimation', { orderIds }),
    onSuccess: (res) => {
      const count = res?.data?.count ?? selectedIds.length;
      toast.success(`Converted ${count} order(s) to Estimations!`);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['customerOrders'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Bulk conversion to Estimation failed');
    },
  });

  const copyCatalogLink = async () => {
    try {
      await navigator.clipboard.writeText(catalogUrl);
      toast.success('Customer catalog link copied!');
    } catch {
      toast.error('Could not copy link automatically');
    }
  };

  const shareOnWhatsApp = () => {
    const storeName = settings?.shopName || 'our store';
    const text = `Shop products from ${storeName} online:\n${catalogUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const filteredOrders = orders.filter((order: any) => {
    if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const custName = (order.customerName || order.customer?.name || '').toLowerCase();
    const custPhone = (order.customerPhone || order.customer?.phone || '').toLowerCase();
    return (
      order.orderNo?.toLowerCase().includes(term) ||
      custName.includes(term) ||
      custPhone.includes(term) ||
      order.items?.some((it: any) => it.product?.name?.toLowerCase().includes(term))
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / entriesPerPage));
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * entriesPerPage,
    currentPage * entriesPerPage,
  );

  const pagePendingIds = paginatedOrders
    .filter((o: any) => o.status !== 'Converted')
    .map((o: any) => Number(o.id));
  const allPageSelected =
    pagePendingIds.length > 0 && pagePendingIds.every((id: number) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pagePendingIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pagePendingIds])));
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const pendingCount = orders.filter((o: any) => o.status === 'Pending').length;

  return (
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col font-sans overflow-hidden z-10">
      {/* Top Header */}
      <div className="bg-[#0B355B] text-white px-3 sm:px-5 py-2.5 flex flex-wrap gap-2 justify-between items-center shrink-0">
        <div className="flex items-center gap-2 text-[12px] sm:text-[13px] font-bold">
          <span
            className="opacity-70 hover:opacity-100 cursor-pointer"
            onClick={() => navigate('/dashboard')}
          >
            Home
          </span>
          <span className="opacity-50">/</span>
          <span className="text-[#60A5FA] flex items-center gap-1.5">
            <ShoppingBag size={14} /> Customer Orders ({orders.length})
          </span>
          {pendingCount > 0 && (
            <span className="bg-amber-500 text-white text-[11px] font-black px-2 py-0.5 rounded-full">
              {pendingCount} Pending
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Shareable Customer Catalog Link Banner */}
      <div className="bg-white border-b border-gray-200 px-3 sm:px-5 py-3 shrink-0">
        <div className="bg-gradient-to-r from-blue-50 to-emerald-50 border border-blue-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase text-blue-900 tracking-wide">
              Shareable Customer Product Catalog Link
            </p>
            <p className="text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5" title={catalogUrl}>
              {catalogUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyCatalogLink}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Copy size={13} /> Copy Link
            </button>
            <button
              type="button"
              onClick={shareOnWhatsApp}
              className="bg-[#16A34A] hover:bg-[#15803D] text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Share2 size={13} /> Share on WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <QrCode size={13} /> Store QR
            </button>
            <a
              href="/shop"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
            >
              <ExternalLink size={13} /> Open Catalog
            </a>
          </div>
        </div>
      </div>

      {/* Filters & Bulk Actions */}
      <div className="bg-white border-b border-gray-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search order no, name, phone, product..."
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs w-60 sm:w-72 outline-none focus:border-blue-500"
          />
          <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-[11px] font-bold">
            {(['ALL', 'Pending', 'Converted'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStatusFilter(s);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  statusFilter === s ? 'bg-white text-blue-700 shadow-2xs' : 'text-gray-600'
                }`}
              >
                {s === 'ALL' ? 'All' : s}
              </button>
            ))}
          </div>
          <select
            value={entriesPerPage}
            onChange={(e) => {
              setEntriesPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-semibold"
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkSaleMutation.isPending}
              onClick={() => bulkSaleMutation.mutate(selectedIds)}
              className="bg-[#10B981] hover:bg-[#059669] text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
            >
              <ArrowRightLeft size={13} /> Convert {selectedIds.length} to Sale
            </button>
            <button
              type="button"
              disabled={bulkEstMutation.isPending}
              onClick={() => bulkEstMutation.mutate(selectedIds)}
              className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
            >
              <FileText size={13} /> Convert {selectedIds.length} to Estimation
            </button>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="flex-1 overflow-auto p-3 sm:p-5">
        <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-[#0F172A] text-white font-bold">
                  <th className="px-3 py-3 text-center w-10">
                    {pagePendingIds.length > 0 && (
                      <button type="button" onClick={toggleSelectAll}>
                        {allPageSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                      </button>
                    )}
                  </th>
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">Order No</th>
                  <th className="px-3 py-3">Date & Time</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Products Ordered</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  <th className="px-3 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="text-center p-8 text-gray-500">
                      Loading customer orders...
                    </td>
                  </tr>
                ) : paginatedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center p-8 text-gray-500">
                      No customer orders yet. Share your catalog link above to start receiving orders!
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order: any, idx: number) => {
                    const custName = order.customerName || order.customer?.name || 'Customer';
                    const custPhone = order.customerPhone || order.customer?.phone || '-';
                    const isConverted = order.status === 'Converted';
                    const isSelected = selectedIds.includes(Number(order.id));

                    return (
                      <tr key={order.id} className="hover:bg-blue-50/50">
                        <td className="px-3 py-3 text-center">
                          {!isConverted && (
                            <button
                              type="button"
                              onClick={() => toggleOne(Number(order.id))}
                              className="text-blue-600"
                            >
                              {isSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3 font-bold text-gray-500">
                          {(currentPage - 1) * entriesPerPage + idx + 1}
                        </td>
                        <td className="px-3 py-3 font-black text-blue-700">{order.orderNo}</td>
                        <td className="px-3 py-3 text-gray-600">
                          {new Date(order.date).toLocaleDateString('en-GB')}{' '}
                          <span className="text-[10px] text-gray-400">
                            {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-gray-900">{custName}</div>
                          {custPhone !== '-' && (
                            <a
                              href={`tel:${custPhone}`}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-1"
                            >
                              <Phone size={10} /> {custPhone}
                            </a>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-normal max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {(order.items || []).map((it: any) => (
                              <span
                                key={it.id}
                                className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-800"
                              >
                                {it.product?.name} × <b>{Number(it.quantity)}</b>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-black text-gray-900">
                          {formatCurrency(Number(order.grandTotal || 0))}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              isConverted
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {isConverted ? `Converted (${order.convertedRef || order.convertedType || 'Done'})` : order.status}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewOrder(order)}
                              className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded"
                              title="View Order Details"
                            >
                              <Eye size={14} />
                            </button>
                            {!isConverted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/sales/pos?orderId=${order.id}`)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold flex items-center gap-1"
                                  title="Convert to Sale"
                                >
                                  <ArrowRightLeft size={12} /> Sale
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/sales/estimation?orderId=${order.id}`)}
                                  className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold flex items-center gap-1"
                                  title="Convert to Estimation"
                                >
                                  <FileText size={12} /> Est
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setItemToDelete(order)}
                              className="p-1.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded"
                              title="Delete / Cancel Order"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {!isLoading && (
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              totalEntries={filteredOrders.length}
              entriesPerPage={entriesPerPage}
              onPageChange={setCurrentPage}
            />
          )}
        </div>
      </div>

      {/* View Order Modal */}
      {viewOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0B355B] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base">Customer Order — {viewOrder.orderNo}</h3>
                <p className="text-xs text-blue-200">
                  {viewOrder.customerName || viewOrder.customer?.name} •{' '}
                  {viewOrder.customerPhone || viewOrder.customer?.phone}
                </p>
              </div>
              <button type="button" onClick={() => setViewOrder(null)} className="p-1 hover:bg-white/20 rounded-full">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-100 text-gray-700 font-bold">
                    <tr>
                      <th className="p-2.5">Product</th>
                      <th className="p-2.5 text-right">Qty</th>
                      <th className="p-2.5 text-right">Rate</th>
                      <th className="p-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(viewOrder.items || []).map((it: any) => {
                      const img = resolveProductImageUrl(it.product?.imageUrl);
                      return (
                        <tr key={it.id}>
                          <td className="p-2.5 flex items-center gap-2.5 font-bold text-gray-900">
                            <div className="w-9 h-9 bg-slate-50 rounded border flex items-center justify-center shrink-0 overflow-hidden">
                              {img ? (
                                <img src={img} alt={it.product?.name} className="w-full h-full object-contain" />
                              ) : (
                                <Package size={16} className="text-slate-300" />
                              )}
                            </div>
                            <span>{it.product?.name}</span>
                          </td>
                          <td className="p-2.5 text-right font-semibold">
                            {Number(it.quantity)} {it.product?.unit?.shortCode || ''}
                          </td>
                          <td className="p-2.5 text-right">{formatCurrency(Number(it.rate))}</td>
                          <td className="p-2.5 text-right font-black">{formatCurrency(Number(it.amount))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-black">
                <span>Order Total</span>
                <span className="text-emerald-700 text-lg">{formatCurrency(Number(viewOrder.grandTotal || 0))}</span>
              </div>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t flex flex-wrap justify-end gap-2 shrink-0">
              {viewOrder.status !== 'Converted' && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(`/sales/pos?orderId=${viewOrder.id}`)}
                    className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5"
                  >
                    <ArrowRightLeft size={14} /> Convert to Sale
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/sales/estimation?orderId=${viewOrder.id}`)}
                    className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5"
                  >
                    <FileText size={14} /> Convert to Estimation
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setViewOrder(null)}
                className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowQrModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <h3 className="font-black text-base text-slate-900">Store Catalog QR Code</h3>
              <button type="button" onClick={() => setShowQrModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="inline-block p-4 bg-white border-2 border-slate-200 rounded-2xl shadow-xs">
              <QRCodeCanvas value={catalogUrl} size={200} />
            </div>
            <p className="text-xs text-slate-500 break-all">{catalogUrl}</p>
            <button
              type="button"
              onClick={copyCatalogLink}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
            >
              <Copy size={14} /> Copy Link
            </button>
          </div>
        </div>
      )}

      <DeleteConfirmationModal
        isOpen={!!itemToDelete}
        itemName={itemToDelete ? `${itemToDelete.orderNo} (${itemToDelete.customerName || itemToDelete.customer?.name})` : ''}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
};

export default CustomerOrders;
