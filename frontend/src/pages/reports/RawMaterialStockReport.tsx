import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, FileText, Download, Calendar, RotateCcw, Layers, AlertTriangle } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import api from '../../services/api';
import ReportTabs from '../../components/ReportTabs';
import { exportToExcel } from '../../utils/exportExcel';
import { exportTableToPdf, type PdfColumn } from '../../utils/exportPdf';
import PaginationControls from '../../components/PaginationControls';
import TableLoader from '../../components/TableLoader';

const RawMaterialStockReport = () => {
  const { formatCurrency, settings } = useSettings();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'IN_STOCK' | 'OUT_OF_STOCK'>('ALL');
  const [quickSearch, setQuickSearch] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const { data: materialCategories = [] } = useQuery({
    queryKey: ['rawMaterialCategories'],
    queryFn: async () => (await api.get('/raw-material-categories')).data,
  });

  const { data: reportData, isLoading, refetch } = useQuery({
    queryKey: ['rawMaterialStockReport', categoryId, fromDate, toDate],
    queryFn: async () => {
      const { data } = await api.get('/reports/raw-material-stock', {
        params: {
          categoryId: categoryId || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        },
      });
      return data;
    },
  });

  const allItems: any[] = reportData?.items || [];

  const filteredItems = allItems.filter((item) => {
    if (stockFilter === 'IN_STOCK' && Number(item.currentStock || 0) <= 0) return false;
    if (stockFilter === 'OUT_OF_STOCK' && Number(item.currentStock || 0) > 0) return false;
    if (!quickSearch) return true;
    const term = quickSearch.toLowerCase();
    return (
      item.code?.toLowerCase().includes(term) ||
      item.name?.toLowerCase().includes(term) ||
      item.categoryName?.toLowerCase().includes(term) ||
      item.usedInProducts?.some((p: string) => p.toLowerCase().includes(term))
    );
  });

  const totalPages = Math.ceil(filteredItems.length / entriesPerPage);
  const paginatedItems = filteredItems.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);

  const totalStockVal = filteredItems.reduce((s, it) => s + Number(it.stockValue || 0), 0);
  const totalPurchasedVal = filteredItems.reduce((s, it) => s + Number(it.purchasedAmount || 0), 0);
  const totalConsumedVal = filteredItems.reduce((s, it) => s + Number(it.consumedCost || 0), 0);
  const zeroStockCount = filteredItems.filter((it) => Number(it.currentStock || 0) <= 0).length;

  return (
    <div className="absolute inset-0 bg-[#F8FAFC] flex flex-col font-sans overflow-y-auto lg:overflow-hidden z-10 p-2 sm:p-4">
      <ReportTabs />

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-md mb-4 p-4 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end mb-4">
          <div>
            <label className="flex items-center gap-1 text-[12px] text-[#3B82F6] mb-1 font-bold">
              <Layers size={12} /> Material Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-[#334155] bg-white focus:border-[#3B82F6]"
            >
              <option value="">All Categories</option>
              {materialCategories.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-[#64748B] mb-1 font-bold">
              <Calendar size={12} /> Usage From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-[#334155] focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-[#64748B] mb-1 font-bold">
              <Calendar size={12} /> Usage To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-[#334155] focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-[12px] text-[#64748B] mb-1 font-bold">Stock Status</label>
            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-[#334155] bg-white focus:border-[#3B82F6]"
            >
              <option value="ALL">All Materials</option>
              <option value="IN_STOCK">In Stock Only</option>
              <option value="OUT_OF_STOCK">Out of Stock (0)</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] text-[#64748B] mb-1 font-bold">Show</label>
            <select
              value={entriesPerPage}
              onChange={(e) => {
                setEntriesPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-[#334155] bg-white focus:border-[#3B82F6]"
            >
              <option value={10}>10 Entries</option>
              <option value={25}>25 Entries</option>
              <option value={50}>50 Entries</option>
              <option value={100}>100 Entries</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-dashed border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => refetch()}
            className="bg-[#0F172A] hover:bg-[#1E293B] text-white px-4 py-1.5 rounded-md flex items-center gap-2 text-[13px] font-bold transition-colors"
          >
            <Search size={14} /> Apply Filter
          </button>
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              setCategoryId('');
              setStockFilter('ALL');
              setQuickSearch('');
              setCurrentPage(1);
            }}
            className="text-[#64748B] hover:text-[#334155] flex items-center gap-1 text-[13px] font-bold transition-colors"
          >
            <RotateCcw size={14} /> Reset Filters
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4 shrink-0">
        <div className="bg-white p-3.5 rounded-md border border-[#E2E8F0] shadow-sm">
          <p className="text-[#64748B] text-[11px] font-bold uppercase">Total Materials</p>
          <p className="text-[20px] font-black text-[#0F172A] mt-0.5">{filteredItems.length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-md border border-[#E2E8F0] shadow-sm">
          <p className="text-[#64748B] text-[11px] font-bold uppercase">Current Stock Value</p>
          <p className="text-[20px] font-black text-[#15803D] mt-0.5">{formatCurrency(totalStockVal)}</p>
        </div>
        <div className="bg-white p-3.5 rounded-md border border-[#E2E8F0] shadow-sm">
          <p className="text-[#64748B] text-[11px] font-bold uppercase">Purchased Value</p>
          <p className="text-[20px] font-black text-[#1E3A8A] mt-0.5">{formatCurrency(totalPurchasedVal)}</p>
        </div>
        <div className="bg-white p-3.5 rounded-md border border-[#E2E8F0] shadow-sm">
          <p className="text-[#64748B] text-[11px] font-bold uppercase">Consumed Cost</p>
          <p className="text-[20px] font-black text-amber-700 mt-0.5">{formatCurrency(totalConsumedVal)}</p>
        </div>
        <div className="bg-white p-3.5 rounded-md border border-[#E2E8F0] shadow-sm col-span-2 lg:col-span-1">
          <p className="text-[#64748B] text-[11px] font-bold uppercase flex items-center gap-1">
            <AlertTriangle size={12} className="text-red-500" /> Out of Stock
          </p>
          <p className="text-[20px] font-black text-red-600 mt-0.5">{zeroStockCount}</p>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-md overflow-hidden flex flex-col flex-1">
        <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-3 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-0 shrink-0">
          <div className="flex items-center gap-2 text-[#64748B]">
            <FileText size={16} />
            <h2 className="font-bold text-[13px] tracking-wide">RAW MATERIAL STOCK & CONSUMPTION REPORT</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => {
                  setQuickSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search material, category, product..."
                className="pl-8 pr-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[12px] w-64 focus:border-[#3B82F6]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const exportData = filteredItems.map((it) => ({
                  Code: it.code,
                  'Raw Material': it.name,
                  Category: it.categoryName,
                  Unit: it.unitName,
                  'Pur Rate': it.purchaseRate,
                  'Purchased Qty': it.purchasedQty,
                  'Consumed Qty': it.consumedQty,
                  'Current Stock': it.currentStock,
                  'Stock Value': it.stockValue,
                  'Used In Products': (it.usedInProducts || []).join(', ') || '-',
                }));
                exportData.push({
                  Code: '',
                  'Raw Material': 'TOTAL:',
                  Category: '',
                  Unit: '',
                  'Pur Rate': '',
                  'Purchased Qty': '',
                  'Consumed Qty': '',
                  'Current Stock': '',
                  'Stock Value': totalStockVal,
                  'Used In Products': '',
                } as any);
                exportToExcel(exportData, `RM_Stock_Consumption_${fromDate || 'all'}_to_${toDate || 'all'}`, {
                  shopName: settings?.shopName || 'MY SHOP',
                  title: 'Raw Material Stock & Consumption Report',
                  totalCount: filteredItems.length,
                });
              }}
              className="bg-[#10B981] hover:bg-[#059669] text-white px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[12px] font-bold transition-colors"
            >
              <Download size={14} /> <span className="hidden sm:inline">Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const cols: PdfColumn[] = [
                  { header: 'Code', dataKey: 'code' },
                  { header: 'Raw Material', dataKey: 'name' },
                  { header: 'Category', dataKey: 'categoryName' },
                  { header: 'Unit', dataKey: 'unitName' },
                  { header: 'Purchased', dataKey: 'purchasedQty' },
                  { header: 'Consumed', dataKey: 'consumedQty' },
                  { header: 'Stock', dataKey: 'currentStock' },
                  { header: 'Stock Value', dataKey: 'stockValueDisplay' },
                ];
                const pdfData = [
                  ...filteredItems.map((it) => ({
                    ...it,
                    stockValueDisplay: formatCurrency(it.stockValue),
                  })),
                  {
                    code: '',
                    name: 'TOTAL:',
                    categoryName: '',
                    unitName: '',
                    purchasedQty: '',
                    consumedQty: '',
                    currentStock: '',
                    stockValueDisplay: formatCurrency(totalStockVal),
                  },
                ];
                exportTableToPdf(
                  cols,
                  pdfData,
                  `RM_Stock_Consumption_${fromDate || 'all'}_to_${toDate || 'all'}`,
                  'Raw Material Stock & Consumption Report',
                  settings?.shopName,
                  filteredItems.length,
                );
              }}
              className="bg-[#EF4444] hover:bg-[#DC2626] text-white px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[12px] font-bold transition-colors"
            >
              <Download size={14} /> <span className="hidden sm:inline">Export PDF</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto overflow-x-auto">
          <table className="w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr className="bg-[#0F172A] text-white font-bold">
                <th className="px-3 py-3 border-r border-[#1E293B] text-center">S.No</th>
                <th className="px-3 py-3 border-r border-[#1E293B]">Code</th>
                <th className="px-3 py-3 border-r border-[#1E293B]">Raw Material</th>
                <th className="px-3 py-3 border-r border-[#1E293B]">Category</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-center">Unit</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-right">Pur Rate</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-right">Purchased Qty</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-right">Consumed Qty</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-right">Current Stock</th>
                <th className="px-3 py-3 border-r border-[#1E293B] text-right">Stock Value</th>
                <th className="px-3 py-3 border-[#1E293B]">Used In Products</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <TableLoader columns={11} />
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center p-6 text-gray-500">
                    No raw materials found.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((it, index) => (
                  <tr
                    key={it.id}
                    className={`border-b border-[#E2E8F0] ${index % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]'} hover:bg-[#EFF6FF]`}
                  >
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-center text-[#64748B]">
                      {(currentPage - 1) * entriesPerPage + index + 1}
                    </td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] font-bold text-[#3B82F6]">{it.code}</td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] font-bold text-[#1E293B]">{it.name}</td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0]">
                      <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-full">
                        {it.categoryName || '-'}
                      </span>
                    </td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-center text-[#475569]">{it.unitName}</td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-right text-[#475569]">
                      {formatCurrency(it.purchaseRate)}
                    </td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-right font-bold text-blue-700">
                      {it.purchasedQty}
                    </td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-right font-bold text-amber-700">
                      {it.consumedQty}
                    </td>
                    <td
                      className={`px-3 py-3 border-r border-[#E2E8F0] text-right font-black ${
                        Number(it.currentStock) <= 0 ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {it.currentStock}
                    </td>
                    <td className="px-3 py-3 border-r border-[#E2E8F0] text-right font-bold text-[#0F172A]">
                      {formatCurrency(it.stockValue)}
                    </td>
                    <td className="px-3 py-3 whitespace-normal max-w-xs">
                      {it.usedInProducts?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {it.usedInProducts.map((pname: string) => (
                            <span
                              key={pname}
                              className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded"
                            >
                              {pname}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && (
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            totalEntries={filteredItems.length}
            entriesPerPage={entriesPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </div>
    </div>
  );
};

export default RawMaterialStockReport;
