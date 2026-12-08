import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Eye,
  Printer,
  Edit,
  Search,
  User,
  LayoutGrid,
  List,
  FileText,
  ArrowRightLeft,
  Trash2,
  CheckSquare,
  Calendar,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import InvoicePrintModal from '../../components/InvoicePrintModal';
import { useSettings } from '../../contexts/SettingsContext';
import ViewSalesModal from './ViewSalesModal';
import ViewOrderModal from './ViewOrderModal';
import PaginationControls from '../../components/PaginationControls';
import TableLoader from '../../components/TableLoader';
import { isWithinEditWindow } from '../../utils/invoiceEdit';

const toYmd = (value: any): string => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};

const SalesList = () => {
  const { settings, formatCurrency } = useSettings();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [viewSaleId, setViewSaleId] = useState<number | null>(null);
  const [viewOrder, setViewOrder] = useState<any>(null);
  const [paymentFilter, setPaymentFilter] = useState<string>('All');
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [mobileView, setMobileView] = useState<'cards' | 'table'>('cards');

  // Fetch Sales from API
  const { data: sales = [], isLoading } = useQuery({
    queryKey: ['sales'],
    queryFn: async () => {
      const { data } = await api.get('/sales');
      return data;
    },
  });

  // Fetch Sales Orders from Mobile App / Orders API
  const { data: saleOrders = [], isLoading: isOrdersLoading } = useQuery({
    queryKey: ['orders', 'SALE'],
    queryFn: async () => {
      const { data } = await api.get('/orders?orderType=SALE');
      return data;
    },
    refetchInterval: 15000,
  });

  const bulkConvertMutation = useMutation({
    mutationFn: (orderIds: number[]) => api.post('/orders/bulk-convert-to-sale', { orderIds }),
    onSuccess: (res: any) => {
      const count = res?.data?.count ?? selectedOrderIds.length;
      toast.success(`Converted ${count} order(s) to Sales Invoices!`);
      setSelectedOrderIds([]);
      queryClient.invalidateQueries({ queryKey: ['sales'] });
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
  const pendingSaleOrdersCount = saleOrders.filter((o: any) => o.status !== 'Converted').length;

  // Collect unique payment mode names for filter buttons
  const paymentModeNames: string[] = Array.from(
    new Set(sales.map((s: any) => s.paymentMode?.name).filter(Boolean)),
  ) as string[];

  const matchesDateRange = (rawDate: any) => {
    const ymd = toYmd(rawDate);
    if (!ymd) return true;
    if (fromDate && ymd < fromDate) return false;
    if (toDate && ymd > toDate) return false;
    return true;
  };

  const filteredSales = sales.filter((sale: any) => {
    const modeMatch = paymentFilter === 'All' || sale.paymentMode?.name === paymentFilter;
    if (!modeMatch || !matchesDateRange(sale.date)) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const invoiceMatch = sale.invoiceNo?.toLowerCase().includes(term);
      const customerMatch = sale.customer?.name?.toLowerCase().includes(term);
      return invoiceMatch || customerMatch;
    }
    return true;
  });

  const filteredOrders = saleOrders.filter((order: any) => {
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

  const activeList = isOrdersTab ? filteredOrders : filteredSales;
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

  return (
    <div className="absolute inset-0 bg-[#F8FAFC] flex flex-col font-sans overflow-y-auto lg:overflow-hidden z-10">
      {/* Top Header (Hidden on print) */}
      <div className="bg-[#0B355B] text-white px-3 sm:px-4 py-2.5 flex justify-between items-center shrink-0 shadow-sm print:hidden">
        <div className="flex items-center gap-2 text-[12px] sm:text-[13px] font-bold">
          <span
            className="opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
            onClick={() => navigate('/dashboard')}
          >
            Home
          </span>
          <span className="opacity-50">/</span>
          <span className="opacity-70 hidden sm:inline">Transactions</span>
          <span className="opacity-50 hidden sm:inline">/</span>
          <span className="text-[#60A5FA]">Sales Invoices</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/sales/pos')}
          className="bg-[#22C55E] hover:bg-[#16A34A] text-white px-3 sm:px-4 py-1.5 rounded flex items-center gap-1.5 font-bold text-[12px] sm:text-[13px] transition-colors shadow-sm"
        >
          <Plus size={15} /> <span>New POS Sale</span>
        </button>
      </div>

      <div className="flex flex-col flex-1 overflow-hidden min-h-0">
        {/* Controls / Filters (Hidden on print) */}
        <div className="bg-white p-2.5 sm:p-3 border-b border-[#E2E8F0] shrink-0 flex flex-col gap-2.5 shadow-sm print:hidden">
          {/* Payment Mode + Orders Filter Buttons */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar shrink-0">
              {['All', ...paymentModeNames].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPaymentFilter(mode);
                    setSelectedOrderIds([]);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] sm:text-[12px] font-bold border transition-colors whitespace-nowrap shrink-0 ${
                    paymentFilter === mode
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-sm'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {mode} ({mode === 'All' ? sales.length : sales.filter((s: any) => s.paymentMode?.name === mode).length})
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setPaymentFilter('Orders');
                  setSelectedOrderIds([]);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-full text-[11px] sm:text-[12px] font-bold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isOrdersTab
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-sm'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                <span>Orders ({saleOrders.length})</span>
                {pendingSaleOrdersCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white font-bold">
                    {pendingSaleOrdersCount} New
                  </span>
                )}
              </button>
            </div>

            {isOrdersTab && selectedOrderIds.length > 0 && (
              <button
                type="button"
                disabled={bulkConvertMutation.isPending}
                onClick={() => bulkConvertMutation.mutate(selectedOrderIds)}
                className="bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-white px-3.5 py-1.5 rounded-lg text-[12px] font-bold flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <CheckSquare size={14} />
                <span>
                  {bulkConvertMutation.isPending
                    ? 'Converting...'
                    : `Bulk Convert to Sale (${selectedOrderIds.length})`}
                </span>
              </button>
            )}
          </div>

          {/* Date-wise Filter (Left) + Search + Entries + View Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Date-wise Filter */}
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              <div className="flex items-center gap-1 text-[11px] font-bold text-gray-700 bg-gray-50 border border-[#CBD5E1] rounded px-2 h-[34px]">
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
              <div className="flex items-center gap-1 text-[11px] font-bold text-gray-700 bg-gray-50 border border-[#CBD5E1] rounded px-2 h-[34px]">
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
                  className="px-2.5 h-[34px] rounded border border-gray-300 text-[11px] font-bold text-gray-700 hover:bg-gray-100"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder={
                  isOrdersTab
                    ? 'Search order #, customer name, payment...'
                    : 'Search by invoice no, customer name...'
                }
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-8 pr-3 py-1.5 border border-[#CBD5E1] rounded-md outline-none text-[12px] text-black font-bold placeholder:font-normal focus:border-[#3B82F6] h-[34px]"
              />
              <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Show Entries */}
              <div className="hidden sm:flex items-center gap-1.5 text-[12px] font-bold text-black">
                <span>Show</span>
                <select
                  className="border border-[#CBD5E1] rounded px-2 py-1 outline-none text-black font-bold bg-white h-[34px]"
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
              </div>

              {/* Mobile View Toggle */}
              <div className="flex md:hidden bg-gray-100 p-0.5 rounded border border-gray-200 h-[34px] items-center">
                <button
                  type="button"
                  onClick={() => setMobileView('cards')}
                  className={`p-1.5 rounded transition-all ${
                    mobileView === 'cards' ? 'bg-white text-[#1E3A8A] shadow-sm' : 'text-gray-500 hover:text-black'
                  }`}
                  title="Card View"
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView('table')}
                  className={`p-1.5 rounded transition-all ${
                    mobileView === 'table' ? 'bg-white text-[#1E3A8A] shadow-sm' : 'text-gray-500 hover:text-black'
                  }`}
                  title="Table View"
                >
                  <List size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto bg-[#F8FAFC]">
          {activeLoading ? (
            <div className="p-8">
              <TableLoader columns={6} />
            </div>
          ) : activeList.length === 0 ? (
            <div className="p-12 text-center text-gray-500 font-bold flex flex-col items-center justify-center gap-2">
              <FileText size={32} className="text-gray-300" />
              <span>
                {isOrdersTab
                  ? 'No sales orders found matching your criteria.'
                  : 'No sales invoices found matching your criteria.'}
              </span>
            </div>
          ) : isOrdersTab ? (
            <>
              {/* Mobile Cards for Orders */}
              <div className={`p-2.5 sm:p-3 flex flex-col gap-2.5 ${mobileView === 'cards' ? 'md:hidden' : 'hidden'}`}>
                {pagePendingOrderIds.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllOnPage}
                    className="self-start text-[11px] font-bold text-[#1E3A8A] bg-blue-50 border border-blue-200 px-3 py-1 rounded"
                  >
                    {allPagePendingSelected ? 'Deselect All Pending' : 'Select All Pending'}
                  </button>
                )}
                {paginatedItems.map((order: any) => {
                  const isConverted = order.status === 'Converted';
                  const isSelected = selectedOrderIds.includes(Number(order.id));
                  return (
                    <div
                      key={order.id}
                      className={`bg-white rounded-lg border p-3 shadow-sm flex flex-col gap-2 ${
                        isSelected ? 'border-[#10B981] ring-1 ring-[#10B981]' : 'border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {!isConverted && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleOrderSelection(Number(order.id))}
                              className="w-4 h-4 accent-[#10B981]"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => setViewOrder(order)}
                            className="font-mono font-bold text-[13px] text-[#2563EB] bg-blue-50 px-2 py-0.5 rounded border border-blue-200"
                          >
                            {order.orderNo}
                          </button>
                        </div>
                        <span className="text-[11px] font-bold text-[#64748B]">
                          {toYmd(order.date) || '-'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[12px]">
                        <div className="font-bold text-black truncate max-w-[200px]">
                          {order.customer?.name || 'Cash Customer'}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">
                            {order.paymentMode?.name || 'Cash'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${
                              isConverted ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                            }`}
                          >
                            {isConverted ? `CONVERTED ${order.convertedRef || ''}` : 'PENDING'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                        <div>
                          <span className="text-[10px] font-bold text-gray-500 uppercase block">Total</span>
                          <span className="text-[15px] font-bold text-[#0F172A]">
                            {formatCurrency(Number(order.grandTotal || 0))}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!isConverted && (
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/pos?orderId=${order.id}`)}
                              className="flex items-center gap-1 text-[#10B981] border border-[#10B981] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#10B981] hover:text-white"
                            >
                              <ArrowRightLeft size={12} /> Convert to Sale
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setViewOrder(order)}
                            className="text-[#3B82F6] border border-[#3B82F6] rounded p-1.5"
                          >
                            <Eye size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table for Orders */}
              <div className={`overflow-x-auto bg-white ${mobileView === 'table' ? 'block' : 'hidden md:block'}`}>
                <table className="w-full text-left text-[13px] whitespace-nowrap">
                  <thead>
                    <tr className="bg-[#0F172A] text-white font-bold">
                      <th className="px-3 py-3 border-r border-[#1E293B] w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allPagePendingSelected}
                          onChange={toggleSelectAllOnPage}
                          title="Select all pending orders on this page"
                          className="w-4 h-4 accent-[#10B981]"
                        />
                      </th>
                      <th className="px-4 py-3 border-r border-[#1E293B]">Date</th>
                      <th className="px-4 py-3 border-r border-[#1E293B]">Order No</th>
                      <th className="px-4 py-3 border-r border-[#1E293B]">Customer</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-center">Payment</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-center">Items</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-right">Total Amount</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-center">Status</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedItems.map((order: any, index: number) => {
                      const isConverted = order.status === 'Converted';
                      const isSelected = selectedOrderIds.includes(Number(order.id));
                      return (
                        <tr
                          key={order.id}
                          className={`border-b border-[#E2E8F0] ${
                            isSelected
                              ? 'bg-emerald-50/70'
                              : index % 2 === 0
                              ? 'bg-white'
                              : 'bg-[#F8FAFC]'
                          } hover:bg-[#EFF6FF]`}
                        >
                          <td className="px-3 py-3 border-r border-[#E2E8F0] text-center">
                            {!isConverted && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleOrderSelection(Number(order.id))}
                                className="w-4 h-4 accent-[#10B981]"
                              />
                            )}
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold">
                            {toYmd(order.date) || '-'}
                          </td>
                          <td
                            className="px-4 py-3 border-r border-[#E2E8F0] text-[#3B82F6] font-bold font-mono cursor-pointer hover:underline"
                            onClick={() => setViewOrder(order)}
                          >
                            {order.orderNo}
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold">
                            {order.customer?.name || 'Cash Customer'}
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded text-[11px] font-bold tracking-wide ${
                                order.paymentMode?.name?.toLowerCase() === 'credit'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-[#22C55E] text-white'
                              }`}
                            >
                              {order.paymentMode?.name?.toUpperCase() || 'CASH'}
                            </span>
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-center font-bold">
                            {order.items?.length || 0}
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold text-right">
                            {formatCurrency(Number(order.grandTotal || 0))}
                          </td>
                          <td className="px-4 py-3 border-r border-[#E2E8F0] text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded text-[11px] font-bold text-white ${
                                isConverted ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                              }`}
                            >
                              {(order.status || 'PENDING').toUpperCase()}
                            </span>
                            {order.convertedRef && (
                              <div className="text-[10px] text-gray-500 font-bold mt-0.5">
                                {order.convertedRef}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex justify-center items-center gap-1.5">
                              {!isConverted && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/sales/pos?orderId=${order.id}`)}
                                  className="flex items-center gap-1 text-[#10B981] border border-[#10B981] rounded px-2 py-1 text-[11px] font-bold hover:bg-[#10B981] hover:text-white transition-colors"
                                  title="Convert to Sale"
                                >
                                  <ArrowRightLeft size={12} /> Convert to Sale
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
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              {/* Mobile Cards View (Sales Invoices) */}
              <div className={`p-2.5 sm:p-3 flex flex-col gap-2.5 ${mobileView === 'cards' ? 'md:hidden' : 'hidden'}`}>
                {paginatedItems.map((sale: any) => (
                  <div
                    key={sale.id}
                    className="bg-white rounded-lg border border-[#E2E8F0] p-3 shadow-sm hover:border-[#3B82F6] transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setViewSaleId(sale.id)}
                        className="font-mono font-bold text-[13px] text-[#2563EB] bg-blue-50 hover:bg-blue-100 active:scale-95 px-2 py-0.5 rounded border border-blue-200 transition-all text-left"
                        title="Click to view invoice details"
                      >
                        {sale.invoiceNo}
                      </button>
                      <span className="text-[11px] font-bold text-[#64748B]">
                        {toYmd(sale.date) || '-'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[12px]">
                      <div className="flex items-center gap-1.5 font-bold text-black truncate max-w-[210px]">
                        <User size={13} className="text-gray-400 shrink-0" />
                        <span className="truncate">{sale.customer?.name || 'Counter Sale'}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                          sale.paymentMode?.name?.toLowerCase() === 'credit'
                            ? 'bg-rose-500 text-white'
                            : sale.paymentMode?.name?.toLowerCase() === 'cash'
                            ? 'bg-[#22C55E] text-white'
                            : 'bg-[#3B82F6] text-white'
                        }`}
                      >
                        {sale.paymentMode?.name?.toUpperCase() || '-'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                      <div>
                        <span className="text-[10px] font-bold text-gray-500 uppercase block">Total Amount</span>
                        <span className="text-[15px] font-bold text-[#0F172A]">
                          {formatCurrency(sale.grandTotal)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSale(sale);
                            setIsPrintModalOpen(true);
                          }}
                          className="text-[#F59E0B] border border-[#F59E0B] bg-amber-50 hover:bg-[#F59E0B] hover:text-white rounded p-1.5 transition-colors"
                          title="Print Invoice"
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewSaleId(sale.id)}
                          className="text-[#3B82F6] border border-[#3B82F6] bg-blue-50 hover:bg-[#3B82F6] hover:text-white rounded p-1.5 transition-colors"
                          title="View Invoice Details"
                        >
                          <Eye size={13} />
                        </button>
                        {isWithinEditWindow(sale.date, settings) && (
                          <button
                            type="button"
                            onClick={() => navigate(`/sales/pos?editId=${sale.id}`)}
                            className="text-[#64748B] border border-[#64748B] bg-gray-50 hover:bg-[#64748B] hover:text-white rounded p-1.5 transition-colors"
                            title="Edit Invoice"
                          >
                            <Edit size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View (Sales Invoices) */}
              <div className={`overflow-x-auto bg-white print:overflow-visible ${mobileView === 'table' ? 'block' : 'hidden md:block'}`}>
                <table className="w-full text-left text-[13px] whitespace-nowrap">
                  <thead>
                    <tr className="bg-[#0F172A] text-white font-bold">
                      <th className="px-4 py-3 border-r border-[#1E293B]">Date</th>
                      <th className="px-4 py-3 border-r border-[#1E293B]">Invoice No</th>
                      <th className="px-4 py-3 border-r border-[#1E293B]">Customer</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-right">Total Amount</th>
                      <th className="px-4 py-3 border-r border-[#1E293B] text-center">Payment Mode</th>
                      <th className="px-4 py-3 text-center w-32">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedItems.map((sale: any, index: number) => (
                      <tr
                        key={sale.id}
                        className={`border-b border-[#E2E8F0] ${
                          index % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]'
                        } hover:bg-[#EFF6FF]`}
                      >
                        <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold">
                          {toYmd(sale.date) || '-'}
                        </td>
                        <td
                          className="px-4 py-3 border-r border-[#E2E8F0] text-[#3B82F6] font-bold font-mono cursor-pointer hover:underline"
                          onClick={() => setViewSaleId(sale.id)}
                        >
                          {sale.invoiceNo}
                        </td>
                        <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold">
                          {sale.customer?.name || 'Counter Sale'}
                        </td>
                        <td className="px-4 py-3 border-r border-[#E2E8F0] text-black font-bold text-right">
                          {formatCurrency(sale.grandTotal)}
                        </td>
                        <td className="px-4 py-3 border-r border-[#E2E8F0] text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded text-[11px] font-bold tracking-wide ${
                              sale.paymentMode?.name?.toLowerCase() === 'credit'
                                ? 'bg-rose-500 text-white'
                                : sale.paymentMode?.name?.toLowerCase() === 'cash'
                                ? 'bg-[#22C55E] text-white'
                                : 'bg-[#3B82F6] text-white'
                            }`}
                          >
                            {sale.paymentMode?.name?.toUpperCase() || '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSale(sale);
                                setIsPrintModalOpen(true);
                              }}
                              className="text-[#F59E0B] border border-[#F59E0B] rounded p-1 hover:bg-[#F59E0B] hover:text-white transition-colors"
                              title="Print Invoice"
                            >
                              <Printer size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewSaleId(sale.id)}
                              className="text-[#3B82F6] border border-[#3B82F6] rounded p-1 hover:bg-[#3B82F6] hover:text-white transition-colors"
                              title="View Invoice Details"
                            >
                              <Eye size={14} />
                            </button>
                            {isWithinEditWindow(sale.date, settings) && (
                              <button
                                type="button"
                                onClick={() => navigate(`/sales/pos?editId=${sale.id}`)}
                                className="text-[#64748B] border border-[#64748B] rounded p-1 hover:bg-[#64748B] hover:text-white transition-colors"
                                title="Edit Invoice"
                              >
                                <Edit size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {!activeLoading && (
          <div className="bg-white border-t border-[#E2E8F0] shrink-0">
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              totalEntries={activeList.length}
              entriesPerPage={entriesPerPage}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Visual Modal for Printing */}
      <InvoicePrintModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setSelectedSale(null);
        }}
        sale={selectedSale}
      />

      {/* View Sale Details Modal */}
      {viewSaleId && <ViewSalesModal saleId={viewSaleId} onClose={() => setViewSaleId(null)} />}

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

export default SalesList;
