import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Trash2, ArrowRightLeft, FileText, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useSettings } from '../../contexts/SettingsContext';
import PaginationControls from '../../components/PaginationControls';

const OrdersList = () => {
  const { formatCurrency } = useSettings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'SALE' | 'ESTIMATION'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Converted'>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewOrder, setViewOrder] = useState<any>(null);

  const { data: orders = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => {
      const { data } = await api.get('/orders', { params: { orderSource: 'MOBILE' } });
      return data;
    },
    refetchInterval: 15000,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/orders/${id}`),
    onSuccess: () => {
      toast.success('Order deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      if (viewOrder) setViewOrder(null);
    },
    onError: () => {
      toast.error('Failed to delete order');
    },
  });

  const vehicleUsers = Array.from(
    new Map<number, { id: number; label: string }>(
      orders
        .filter((o: any) => o.userId > 0)
        .map((o: any) => {
          const name = o.user?.name || o.user?.username || `User #${o.userId}`;
          const vNo = o.vehicleNo || o.user?.vehicleNo;
          return [o.userId, { id: o.userId, label: vNo ? `${name} (${vNo})` : name }];
        }),
    ).values(),
  );

  const filteredOrders = orders.filter((order: any) => {
    const matchesType = typeFilter === 'ALL' || order.orderType === typeFilter;
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
    const matchesUser = userFilter === 'ALL' || String(order.userId) === String(userFilter);
    if (!matchesType || !matchesStatus || !matchesUser) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      order.orderNo?.toLowerCase().includes(term) ||
      order.customer?.name?.toLowerCase().includes(term) ||
      order.customer?.phone?.toLowerCase().includes(term) ||
      order.paymentMode?.name?.toLowerCase().includes(term) ||
      order.user?.name?.toLowerCase().includes(term) ||
      order.vehicleNo?.toLowerCase().includes(term) ||
      order.user?.vehicleNo?.toLowerCase().includes(term) ||
      order.notes?.toLowerCase().includes(term)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / entriesPerPage));
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * entriesPerPage,
    currentPage * entriesPerPage,
  );

  const saleOrderCount = orders.filter((o: any) => o.orderType === 'SALE').length;
  const estOrderCount = orders.filter((o: any) => o.orderType === 'ESTIMATION').length;
  const pendingCount = orders.filter((o: any) => o.status === 'Pending').length;

  return (
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col font-sans overflow-hidden z-10">
      {/* Top Header */}
      <div className="bg-[#0B355B] text-white px-2 sm:px-4 py-2 flex flex-wrap gap-2 justify-between items-center shrink-0">
        <div className="flex items-center gap-2 text-[12px] sm:text-[13px] font-bold">
          <span
            className="opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
            onClick={() => navigate('/dashboard')}
          >
            Home
          </span>
          <span className="opacity-50">/</span>
          <span className="text-[#60A5FA] flex items-center gap-1.5">
            <ShoppingBag size={14} /> Mobile Orders ({orders.length})
          </span>
          {pendingCount > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-500 text-white font-bold">
              {pendingCount} Pending
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded flex items-center gap-1.5 font-bold text-[12px] transition-colors"
        >
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white px-3 pt-3 pb-2 border-b border-[#E5E7EB] shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'ALL', label: `All (${orders.length})` },
            { key: 'SALE', label: `Sales Orders (${saleOrderCount})` },
            { key: 'ESTIMATION', label: `Estimation Orders (${estOrderCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setTypeFilter(tab.key as any);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded text-[12px] font-bold border transition-colors ${
                typeFilter === tab.key
                  ? 'bg-[#0B355B] text-white border-[#0B355B]'
                  : 'bg-white text-[#0B355B] border-[#0B355B] hover:bg-[#0B355B] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Pending', 'Converted'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status);
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
                statusFilter === status
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
              }`}
            >
              {status === 'ALL' ? 'All Status' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white p-3 border-b border-[#E5E7EB] shrink-0 flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="flex items-center gap-2 text-[12px] font-bold text-gray-700">
          <span>Show</span>
          <select
            value={entriesPerPage}
            onChange={(e) => {
              setEntriesPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-gray-300 rounded px-2 py-1 text-[12px] focus:outline-none focus:border-[#0B355B]"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span>entries</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={userFilter}
            onChange={(e) => {
              setUserFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full sm:w-52 border border-gray-300 rounded px-2.5 py-1.5 text-[12px] font-bold bg-white focus:outline-none focus:border-[#0B355B]"
          >
            <option value="ALL">All Users</option>
            {vehicleUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search order #, customer, vehicle..."
            className="w-full sm:w-72 border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-[#0B355B]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto bg-white">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#F9FAFB] sticky top-0 z-10 border-b border-[#E5E7EB]">
            <tr className="text-[11px] font-bold uppercase text-gray-600">
              <th className="px-3 py-2.5">Order No</th>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5">Customer</th>
              <th className="px-3 py-2.5">Taken By (User)</th>
              <th className="px-3 py-2.5">Order Type</th>
              <th className="px-3 py-2.5">Payment</th>
              <th className="px-3 py-2.5 text-center">Items</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
              <th className="px-3 py-2.5 text-center">Status</th>
              <th className="px-3 py-2.5 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6] text-[12px]">
            {isLoading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  Loading orders...
                </td>
              </tr>
            ) : paginatedOrders.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  No orders found.
                </td>
              </tr>
            ) : (
              paginatedOrders.map((order: any) => {
                const isCredit = order.paymentMode?.name?.toLowerCase() === 'credit';
                const isEstimation = order.orderType === 'ESTIMATION';
                return (
                  <tr key={order.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-3 py-2.5 font-bold text-[#0B355B]">{order.orderNo}</td>
                    <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap">
                      {new Date(order.date).toLocaleDateString('en-IN')}{' '}
                      <span className="text-[10px] text-gray-400">
                        {new Date(order.createdAt || order.date).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-gray-900">{order.customer?.name || 'Cash Customer'}</div>
                      {order.customer?.phone && (
                        <div className="text-[11px] text-gray-500">{order.customer.phone}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-gray-800">{order.user?.name || '-'}</div>
                      {(order.vehicleNo || order.user?.vehicleNo) && (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-[#0B355B] border border-indigo-200">
                          {order.vehicleNo || order.user?.vehicleNo}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          isEstimation
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {isEstimation ? 'ESTIMATION' : 'SALES'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          isCredit
                            ? 'bg-purple-100 text-purple-800 border border-purple-200'
                            : 'bg-sky-100 text-sky-800 border border-sky-200'
                        }`}
                      >
                        {order.paymentMode?.name || 'Cash'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-gray-700">
                      {order.items?.length || 0}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                      {formatCurrency(Number(order.grandTotal || 0))}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold text-white ${
                          order.status === 'Converted'
                            ? 'bg-[#22C55E]'
                            : order.status === 'Cancelled'
                            ? 'bg-[#EF4444]'
                            : 'bg-[#F59E0B]'
                        }`}
                      >
                        {(order.status || 'PENDING').toUpperCase()}
                      </span>
                      {order.convertedRef && (
                        <div className="text-[10px] text-gray-500 font-semibold mt-0.5">
                          {order.convertedRef}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className="flex flex-wrap justify-center items-center gap-1.5">
                        {order.status !== 'Converted' && (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/pos?orderId=${order.id}`)}
                              className="flex items-center gap-1 text-[#10B981] border border-[#10B981] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#10B981] hover:text-white transition-colors"
                              title="Convert to Sales Invoice"
                            >
                              <ArrowRightLeft size={12} /> Convert to Sale
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/estimation?orderId=${order.id}`)}
                              className="flex items-center gap-1 text-[#2563EB] border border-[#2563EB] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#2563EB] hover:text-white transition-colors"
                              title="Convert to Estimation"
                            >
                              <FileText size={12} /> Convert to Estimation
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewOrder(order)}
                          className="text-[#3B82F6] border border-[#3B82F6] rounded p-1 hover:bg-[#3B82F6] hover:text-white transition-colors"
                          title="View Order Details"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete order ${order.orderNo}?`)) {
                              deleteMutation.mutate(order.id);
                            }
                          }}
                          className="text-[#EF4444] border border-[#EF4444] rounded p-1 hover:bg-[#EF4444] hover:text-white transition-colors"
                          title="Delete Order"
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

      {/* View Order Details Modal */}
      {viewOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0B355B] text-white px-5 py-3.5 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base">Order Details — {viewOrder.orderNo}</h3>
                <p className="text-xs text-blue-200">
                  Created on {new Date(viewOrder.createdAt || viewOrder.date).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewOrder(null)}
                className="p-1 rounded hover:bg-white/15"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
                <div>
                  <div className="text-[11px] text-gray-500 font-semibold">Customer</div>
                  <div className="font-bold text-gray-900">{viewOrder.customer?.name}</div>
                  <div className="text-xs text-gray-500">{viewOrder.customer?.phone}</div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 font-semibold">Order Type</div>
                  <div className="font-bold text-gray-900">{viewOrder.orderType}</div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 font-semibold">Payment Mode</div>
                  <div className="font-bold text-gray-900">{viewOrder.paymentMode?.name || 'Cash'}</div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 font-semibold">Taken By</div>
                  <div className="font-bold text-gray-900">{viewOrder.user?.name || 'Mobile User'}</div>
                </div>
              </div>

              {viewOrder.notes && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
                  <span className="font-bold">Notes:</span> {viewOrder.notes}
                </div>
              )}

              <table className="w-full text-left border-collapse border border-gray-200 text-xs">
                <thead className="bg-gray-100 text-gray-700 font-bold">
                  <tr>
                    <th className="p-2 border-b">#</th>
                    <th className="p-2 border-b">Product</th>
                    <th className="p-2 border-b text-right">Qty</th>
                    <th className="p-2 border-b text-right">Rate</th>
                    <th className="p-2 border-b text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {(viewOrder.items || []).map((item: any, idx: number) => (
                    <tr key={item.id || idx}>
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2 font-semibold">{item.product?.name || `Product #${item.productId}`}</td>
                      <td className="p-2 text-right">
                        {Number(item.quantity)} {item.product?.unit?.shortCode || ''}
                        {Number(item.freeQuantity) > 0 && (
                          <span className="text-emerald-600 ml-1">(+{Number(item.freeQuantity)} Free)</span>
                        )}
                      </td>
                      <td className="p-2 text-right">{formatCurrency(Number(item.rate))}</td>
                      <td className="p-2 text-right font-bold">{formatCurrency(Number(item.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 text-right space-y-1 min-w-[200px]">
                  <div className="text-xs text-gray-600 flex justify-between gap-6">
                    <span>Subtotal:</span>
                    <span className="font-semibold">{formatCurrency(Number(viewOrder.subtotal || 0))}</span>
                  </div>
                  {Number(viewOrder.tax || 0) > 0 && (
                    <div className="text-xs text-gray-600 flex justify-between gap-6">
                      <span>Tax / GST:</span>
                      <span className="font-semibold">{formatCurrency(Number(viewOrder.tax || 0))}</span>
                    </div>
                  )}
                  <div className="text-sm font-bold text-[#0B355B] flex justify-between gap-6 border-t pt-1">
                    <span>Total:</span>
                    <span>{formatCurrency(Number(viewOrder.grandTotal || 0))}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t flex flex-wrap justify-end gap-2">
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
    </div>
  );
};

export default OrdersList;

