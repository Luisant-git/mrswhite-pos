import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Eye, Printer, Edit, ArrowRightLeft, FileText, Trash2, CheckSquare, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import InvoicePrintModal from '../../components/InvoicePrintModal';
import { useSettings } from '../../contexts/SettingsContext';
import PaginationControls from '../../components/PaginationControls';
import ViewEstimationModal from './ViewEstimationModal';
import ViewOrderModal from './ViewOrderModal';
import { isWithinEditWindow } from '../../utils/invoiceEdit';
import { getEstimationDisplayTotal } from '../../utils/estimationTotal';

const toYmd = (value: any): string => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};

const EstimationList = () => {
  const { settings, formatCurrency } = useSettings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [selectedEstimation, setSelectedEstimation] = useState<any>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [viewEstimationId, setViewEstimationId] = useState<number | null>(null);
  const [viewOrder, setViewOrder] = useState<any>(null);

  // Fetch Estimations from API
  const { data: estimations = [], isLoading } = useQuery({
    queryKey: ['estimations'],
    queryFn: async () => {
      const { data } = await api.get('/estimations');
      return data;
    },
  });

  // Fetch Estimation Orders from Mobile App / Orders API
  const { data: estOrders = [], isLoading: isOrdersLoading } = useQuery({
    queryKey: ['orders', 'ESTIMATION'],
    queryFn: async () => {
      const { data } = await api.get('/orders?orderType=ESTIMATION');
      return data;
    },
    refetchInterval: 15000,
  });

  const bulkConvertMutation = useMutation({
    mutationFn: (orderIds: number[]) =>
      api.post('/orders/bulk-convert-to-estimation', { orderIds }),
    onSuccess: (res: any) => {
      const count = res?.data?.count ?? selectedOrderIds.length;
      toast.success(`Converted ${count} order(s) to Estimations!`);
      setSelectedOrderIds([]);
      queryClient.invalidateQueries({ queryKey: ['estimations'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to bulk convert orders.');
    },
  });

  const deleteOrderMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/orders/${id}`),
    onSuccess: () => {
      toast.success('Order deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: () => toast.error('Failed to delete order'),
  });

  // Pagination & Filtering Logic
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const isOrdersTab = paymentFilter === 'Orders';
  const pendingEstOrdersCount = estOrders.filter((o: any) => o.status !== 'Converted').length;

  const paymentModeNames = [
    'All',
    ...(Array.from(new Set(estimations.map((e: any) => e.paymentMode?.name).filter(Boolean))) as string[]),
  ];

  const matchesDateRange = (rawDate: any) => {
    const ymd = toYmd(rawDate);
    if (!ymd) return true;
    if (fromDate && ymd < fromDate) return false;
    if (toDate && ymd > toDate) return false;
    return true;
  };

  const filteredEstimations = estimations.filter((est: any) => {
    const modeMatch = paymentFilter === 'All' || est.paymentMode?.name === paymentFilter;
    if (!modeMatch || !matchesDateRange(est.date)) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        est.estimationNo?.toLowerCase().includes(term) ||
        est.customer?.name?.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const filteredOrders = estOrders.filter((order: any) => {
    if (!matchesDateRange(order.date)) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        order.orderNo?.toLowerCase().includes(term) ||
        order.customer?.name?.toLowerCase().includes(term) ||
        order.paymentMode?.name?.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const activeList = isOrdersTab ? filteredOrders : filteredEstimations;
  const activeLoading = isOrdersTab ? isOrdersLoading : isLoading;
  const totalPages = Math.max(1, Math.ceil(activeList.length / entriesPerPage));
  const paginatedItems = activeList.slice(
    (currentPage - 1) * entriesPerPage,
    currentPage * entriesPerPage,
  );

  const pagePendingOrderIds = isOrdersTab
    ? paginatedItems.filter((o: any) => o.status !== 'Converted').map((o: any) => Number(o.id))
    : [];
  const allPagePendingSelected =
    pagePendingOrderIds.length > 0 &&
    pagePendingOrderIds.every((id: number) => selectedOrderIds.includes(id));

  const toggleOrderSelection = (id: number) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllOnPage = () => {
    if (allPagePendingSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !pagePendingOrderIds.includes(id)));
    } else {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...pagePendingOrderIds])));
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Converted':
        return 'bg-[#22C55E]';
      case 'Cancelled':
        return 'bg-[#EF4444]';
      default:
        return 'bg-[#F59E0B]';
    }
  };

  return (
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col font-sans overflow-hidden z-10">
      {/* Top Header (Hidden on print) */}
      <div className="bg-[#0B355B] text-white px-2 sm:px-4 py-2 flex flex-wrap gap-2 justify-between items-center shrink-0 print:hidden">
        <div className="flex items-center gap-2 text-[12px] sm:text-[13px] font-bold">
          <span
            className="opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
            onClick={() => navigate('/dashboard')}
          >
            Home
          </span>
          <span className="opacity-50">/</span>
          <span className="opacity-70">Transactions</span>
          <span className="opacity-50">/</span>
          <span className="text-[#60A5FA]">Estimation List</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/sales/estimation')}
          className="bg-[#22C55E] hover:bg-[#16A34A] text-white px-3 sm:px-4 py-1.5 rounded flex items-center gap-2 font-bold text-[12px] sm:text-[13px] transition-colors"
        >
          <Plus size={16} /> <span className="hidden sm:inline">New Estimation</span>
        </button>
      </div>

      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Payment + Orders Filter Buttons */}
        <div className="bg-white px-3 pt-3 pb-2 border-b border-[#E5E7EB] shrink-0 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap gap-2">
            {paymentModeNames.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setPaymentFilter(mode);
                  setSelectedOrderIds([]);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded text-[12px] font-bold border transition-colors ${
                  paymentFilter === mode
                    ? 'bg-[#0B355B] text-white border-[#0B355B]'
                    : 'bg-white text-[#0B355B] border-[#0B355B] hover:bg-[#0B355B] hover:text-white'
                }`}
              >
                {mode} (
                {mode === 'All'
                  ? estimations.length
                  : estimations.filter((e: any) => e.paymentMode?.name === mode).length}
                )
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setPaymentFilter('Orders');
                setSelectedOrderIds([]);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded text-[12px] font-bold border transition-colors flex items-center gap-1.5 ${
                isOrdersTab
                  ? 'bg-[#0B355B] text-white border-[#0B355B]'
                  : 'bg-white text-[#0B355B] border-[#0B355B] hover:bg-[#0B355B] hover:text-white'
              }`}
            >
              <span>Orders ({estOrders.length})</span>
              {pendingEstOrdersCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white font-bold">
                  {pendingEstOrdersCount} New
                </span>
              )}
            </button>
          </div>

          {isOrdersTab && selectedOrderIds.length > 0 && (
            <button
              type="button"
              disabled={bulkConvertMutation.isPending}
              onClick={() => bulkConvertMutation.mutate(selectedOrderIds)}
              className="bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white px-3.5 py-1.5 rounded text-[12px] font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <CheckSquare size={14} />
              <span>
                {bulkConvertMutation.isPending
                  ? 'Converting...'
                  : `Bulk Convert to Estimation (${selectedOrderIds.length})`}
              </span>
            </button>
          )}
        </div>

        {/* Date-wise Filter (Left) / Show Entries / Search (Hidden on print) */}
        <div className="bg-white p-3 border-b border-[#E5E7EB] shrink-0 flex flex-wrap justify-between items-center gap-3 print:hidden">
          {/* Date-wise Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1 text-[11px] font-bold text-gray-700 bg-gray-50 border border-[#ccc] rounded px-2 py-1">
              <Calendar size={13} className="text-gray-500" />
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent outline-none text-[11px] font-bold text-black"
              />
            </div>
            <div className="flex items-center gap-1 text-[11px] font-bold text-gray-700 bg-gray-50 border border-[#ccc] rounded px-2 py-1">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent outline-none text-[11px] font-bold text-black"
              />
            </div>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1 rounded border border-gray-300 text-[11px] font-bold text-gray-700 hover:bg-gray-100"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto justify-end">
            <div className="flex items-center gap-2 text-[12px] font-bold text-gray-700">
              <span>Show</span>
              <select
                className="border border-[#ccc] rounded px-2 py-1 outline-none text-[#1F2937] bg-white"
                value={entriesPerPage}
                onChange={(e) => {
                  setEntriesPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
              <span>entries</span>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <label className="text-[12px] font-bold text-[#1F2937] hidden sm:block">Search:</label>
              <input
                type="text"
                placeholder={isOrdersTab ? 'Search orders...' : 'Search estimations...'}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full sm:w-64 px-3 py-1.5 border border-[#ccc] rounded outline-none text-[12px] focus:border-[#3B82F6]"
              />
            </div>
          </div>
        </div>

        {/* Table Container */}
        <div className="flex-1 overflow-auto overflow-x-auto bg-white print:overflow-visible">
          {isOrdersTab ? (
            <table className="w-full text-left text-[13px] whitespace-nowrap">
              <thead>
                <tr className="bg-[#2A2A2A] text-white font-bold">
                  <th className="px-3 py-2.5 border-r border-[#444] w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allPagePendingSelected}
                      onChange={toggleSelectAllOnPage}
                      title="Select all pending orders on this page"
                      className="w-4 h-4 accent-[#2563EB]"
                    />
                  </th>
                  <th className="px-3 py-2.5 border-r border-[#444]">Date</th>
                  <th className="px-3 py-2.5 border-r border-[#444]">Order No</th>
                  <th className="px-3 py-2.5 border-r border-[#444]">Customer</th>
                  <th className="px-3 py-2.5 border-r border-[#444] text-center">Payment</th>
                  <th className="px-3 py-2.5 border-r border-[#444] text-center">Items</th>
                  <th className="px-3 py-2.5 border-r border-[#444] text-right">Total Amount (₹)</th>
                  <th className="px-3 py-2.5 border-r border-[#444] text-center">Status</th>
                  <th className="px-3 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeLoading ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-4 text-center text-[#73879C]">
                      Loading...
                    </td>
                  </tr>
                ) : activeList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-4 text-center text-[#73879C]">
                      No estimation orders found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((order: any, index: number) => {
                    const isConverted = order.status === 'Converted';
                    const isSelected = selectedOrderIds.includes(Number(order.id));
                    return (
                      <tr
                        key={order.id}
                        className={`border-b border-[#E5E7EB] ${
                          isSelected
                            ? 'bg-blue-50'
                            : index % 2 === 0
                            ? 'bg-[#F9F9F9]'
                            : 'bg-white'
                        } hover:bg-blue-50`}
                      >
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-center">
                          {!isConverted && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleOrderSelection(Number(order.id))}
                              className="w-4 h-4 accent-[#2563EB]"
                            />
                          )}
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-medium">
                          {toYmd(order.date) || '-'}
                        </td>
                        <td
                          className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#3B82F6] font-bold cursor-pointer hover:underline"
                          onClick={() => setViewOrder(order)}
                        >
                          {order.orderNo}
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-medium">
                          {order.customer?.name || 'Cash Customer'}
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              order.paymentMode?.name?.toLowerCase() === 'credit'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {order.paymentMode?.name || 'Cash'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-center font-bold">
                          {order.items?.length || 0}
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-bold text-right">
                          {formatCurrency(Number(order.grandTotal || 0))}
                        </td>
                        <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-center">
                          <span
                            className={`${getStatusColor(order.status)} text-white px-2 py-0.5 rounded text-[11px] font-bold tracking-wide`}
                          >
                            {order.status?.toUpperCase() || 'PENDING'}
                          </span>
                          {order.convertedRef && (
                            <div className="text-[10px] text-gray-500 font-bold mt-0.5">
                              {order.convertedRef}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex justify-center items-center gap-1.5">
                            {!isConverted && (
                              <button
                                type="button"
                                onClick={() => navigate(`/sales/estimation?orderId=${order.id}`)}
                                className="flex items-center gap-1 text-[#2563EB] border border-[#2563EB] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#2563EB] hover:text-white transition-colors"
                                title="Convert to Estimation"
                              >
                                <FileText size={12} /> Convert to Estimation
                              </button>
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
                                  deleteOrderMutation.mutate(order.id);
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
          ) : (
            <table className="w-full text-left text-[13px] whitespace-nowrap">
              <thead>
                <tr className="bg-[#2A2A2A] text-white font-bold">
                  <th className="px-3 py-2.5 border-r border-[#444] relative">Date</th>
                  <th className="px-3 py-2.5 border-r border-[#444] relative">Estimation No</th>
                  <th className="px-3 py-2.5 border-r border-[#444] relative">Customer</th>
                  <th className="px-3 py-2.5 border-r border-[#444] relative text-right">
                    Total Amount (₹)
                  </th>
                  <th className="px-3 py-2.5 border-r border-[#444] relative text-center">Status</th>
                  <th className="px-3 py-2.5 text-center w-32">Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeLoading ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-[#73879C]">
                      Loading...
                    </td>
                  </tr>
                ) : activeList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-[#73879C]">
                      No estimations found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((est: any, index: number) => (
                    <tr
                      key={est.id}
                      className={`border-b border-[#E5E7EB] ${
                        index % 2 === 0 ? 'bg-[#F9F9F9]' : 'bg-white'
                      } hover:bg-blue-50`}
                    >
                      <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-medium">
                        {toYmd(est.date) || '-'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#3B82F6] font-bold cursor-pointer hover:underline">
                        {est.estimationNo}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-medium">
                        {est.customer?.name || 'Counter Sale'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-[#333] font-bold text-right">
                        {formatCurrency(getEstimationDisplayTotal(est, settings?.estimationShowGst))}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E5E7EB] text-center">
                        <span
                          className={`${getStatusColor(est.status)} text-white px-2 py-0.5 rounded text-[11px] font-bold tracking-wide`}
                        >
                          {est.status?.toUpperCase() || 'PENDING'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <div className="flex justify-center items-center gap-2">
                          {est.status !== 'Converted' && (
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/pos?estimationId=${est.id}`)}
                              className="flex items-center gap-1 text-[#10B981] border border-[#10B981] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#10B981] hover:text-white transition-colors"
                              title="Convert to Sale"
                            >
                              <ArrowRightLeft size={12} /> Convert to Sale
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEstimation(est);
                              setIsPrintModalOpen(true);
                            }}
                            className="text-[#F59E0B] border border-[#F59E0B] rounded p-1 hover:bg-[#F59E0B] hover:text-white transition-colors"
                            title="Print Estimation"
                          >
                            <Printer size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewEstimationId(est.id)}
                            className="text-[#3B82F6] border border-[#3B82F6] rounded p-1 hover:bg-[#3B82F6] hover:text-white transition-colors"
                            title="View Estimation Details"
                          >
                            <Eye size={14} />
                          </button>
                          {isWithinEditWindow(est.date, settings) && (
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/estimation?editId=${est.id}`)}
                              className="text-[#64748B] border border-[#64748B] rounded p-1 hover:bg-[#64748B] hover:text-white transition-colors"
                              title="Edit Estimation"
                            >
                              <Edit size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        {!activeLoading && (
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            totalEntries={activeList.length}
            entriesPerPage={entriesPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </div>

      {/* Visual Modal for Printing */}
      <InvoicePrintModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setSelectedEstimation(null);
        }}
        sale={selectedEstimation}
        isEstimation={true}
      />

      {/* View Estimation Details Modal */}
      {viewEstimationId && (
        <ViewEstimationModal
          estimationId={viewEstimationId}
          onClose={() => setViewEstimationId(null)}
        />
      )}

      {/* View Order Details Modal */}
      {viewOrder && (
        <ViewOrderModal
          order={viewOrder}
          onClose={() => setViewOrder(null)}
          onConvertToSale={(id) => navigate(`/sales/pos?orderId=${id}`)}
          onConvertToEstimation={(id) => navigate(`/sales/estimation?orderId=${id}`)}
        />
      )}
    </div>
  );
};

export default EstimationList;
