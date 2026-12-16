import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Edit, Trash2, CheckCircle, Box, Maximize, Minimize, Search, PlusCircle,
  RotateCcw, Eye, X, FileText
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmationModal from '../../components/DeleteConfirmationModal';
import LeaveConfirmModal from '../../components/LeaveConfirmModal';
import BatchViewModal from './BatchViewModal';
import { useSettings } from '../../contexts/SettingsContext';

interface InputRow {
  rawMaterialId: number;
  quantity: string;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  COMPLETED: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

const Production = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { formatCurrency } = useSettings();

  const [filterStatus, setFilterStatus] = useState<'ALL' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isFullTable, setIsFullTable] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<any>(null);
  const [viewingBatch, setViewingBatch] = useState<any>(null);

  // Form State
  const [editingBatch, setEditingBatch] = useState<any>(null);
  const [batchNo, setBatchNo] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [workName, setWorkName] = useState('');
  const [finishedProductId, setFinishedProductId] = useState<number>(0);
  const [productName, setProductName] = useState('');
  const [productUnit, setProductUnit] = useState('Pcs');
  const [producedQty, setProducedQty] = useState('');
  const [wastageQty, setWastageQty] = useState('');
  const [notes, setNotes] = useState('');
  const [inputs, setInputs] = useState<InputRow[]>([{ rawMaterialId: 0, quantity: '' }]);

  const { data: rawMaterials = [] } = useQuery({
    queryKey: ['rawMaterials'],
    queryFn: async () => (await api.get('/raw-materials')).data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => (await api.get('/products')).data,
  });

  const { data: batches = [], isLoading } = useQuery({
    queryKey: ['productionBatches'],
    queryFn: async () => (await api.get('/production/batches')).data,
  });

  const { data: nextCodeData } = useQuery({
    queryKey: ['nextBatchCode'],
    queryFn: async () => (await api.get('/production/batches/next-code')).data,
  });

  useEffect(() => {
    if (nextCodeData?.batchNo && !editingBatch && !batchNo) {
      setBatchNo(nextCodeData.batchNo);
    }
  }, [nextCodeData, editingBatch, batchNo]);

  const handleClear = () => {
    setEditingBatch(null);
    setBatchNo(nextCodeData?.batchNo || '');
    setDate(new Date().toISOString().split('T')[0]);
    setWorkName('');
    setFinishedProductId(0);
    setProductName('');
    setProductUnit('Pcs');
    setProducedQty('');
    setWastageQty('');
    setNotes('');
    setInputs([{ rawMaterialId: 0, quantity: '' }]);
  };

  const addInputRow = () => {
    setInputs([...inputs, { rawMaterialId: 0, quantity: '' }]);
  };

  const removeInputRow = (idx: number) => {
    if (inputs.length === 1) return;
    setInputs(inputs.filter((_, i) => i !== idx));
  };

  const updateInputRow = (idx: number, field: keyof InputRow, val: any) => {
    const next = [...inputs];
    next[idx] = { ...next[idx], [field]: val };
    setInputs(next);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingBatch) {
        return api.patch(`/production/batches/${editingBatch.id}`, {
          date,
          workName: workName.trim(),
          bulkProductName: productName.trim(),
          bulkUnit: productUnit,
          producedQty: parseFloat(producedQty || '0'),
          wastageQty: parseFloat(wastageQty || '0'),
          notes: notes.trim() || undefined,
        });
      }
      const validInputs = inputs
        .filter(i => i.rawMaterialId > 0 && parseFloat(i.quantity || '0') > 0)
        .map(i => ({
          rawMaterialId: Number(i.rawMaterialId),
          quantity: parseFloat(i.quantity),
        }));

      return api.post('/production/batches', {
        batchNo: batchNo.trim() || undefined,
        date,
        workName: workName.trim(),
        productionMode: 'DIRECT',
        finishedProductId,
        bulkProductName: productName.trim(),
        bulkUnit: productUnit,
        producedQty: parseFloat(producedQty || '0'),
        wastageQty: parseFloat(wastageQty || '0'),
        notes: notes.trim() || undefined,
        inputs: validInputs,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['nextBatchCode'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(editingBatch ? 'Batch updated successfully!' : 'Production batch saved!');
      handleClear();
      setIsMobileDrawerOpen(false);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save production batch');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/production/batches/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['nextBatchCode'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Batch deleted and raw material stock restored');
      setItemToDelete(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete batch');
      setItemToDelete(null);
    },
  });

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!workName.trim()) {
      toast.error('Please enter Batch / Work Name');
      return;
    }
    if (!finishedProductId && !editingBatch) {
      toast.error('Please select a Finished Product');
      return;
    }
    if (!editingBatch) {
      const validInputs = inputs.filter(i => i.rawMaterialId > 0 && parseFloat(i.quantity || '0') > 0);
      if (validInputs.length === 0) {
        toast.error('Please add at least one raw material with quantity > 0');
        return;
      }
      const totals = new Map<number, number>();
      for (const inp of validInputs) {
        totals.set(inp.rawMaterialId, (totals.get(inp.rawMaterialId) || 0) + parseFloat(inp.quantity || '0'));
      }
      for (const [rmId, need] of totals.entries()) {
        const rm = rawMaterials.find((r: any) => r.id === rmId);
        if (rm && need > Number(rm.currentStock || 0) + 0.0001) {
          toast.error(`Insufficient stock for "${rm.name}" (Available: ${rm.currentStock})`);
          return;
        }
      }
    }
    saveMutation.mutate();
  };

  const handleEdit = (batch: any) => {
    setIsFullTable(false);
    setEditingBatch(batch);
    setBatchNo(batch.batchNo);
    setDate(new Date(batch.date).toISOString().split('T')[0]);
    setWorkName(batch.workName || '');
    setFinishedProductId(batch.finishedProductId || 0);
    setProductName(batch.finishedProduct?.name || batch.bulkProductName || '');
    setProductUnit(batch.finishedProduct?.unit?.shortCode || batch.bulkUnit || 'Pcs');
    setProducedQty(batch.producedQty ? String(Number(batch.producedQty)) : '');
    setWastageQty(batch.wastageQty ? String(Number(batch.wastageQty)) : '');
    setNotes(batch.notes || '');
    setInputs(
      (batch.inputs || []).map((inp: any) => ({
        rawMaterialId: inp.rawMaterialId,
        quantity: String(Number(inp.quantity)),
      })),
    );
    setIsMobileDrawerOpen(true);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F10') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'F2' && !editingBatch) {
        e.preventDefault();
        addInputRow();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Escape') {
        if (isMobileDrawerOpen) setIsMobileDrawerOpen(false);
        else if (!showLeaveModal && !viewingBatch && !itemToDelete) setShowLeaveModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const liveInputCost = inputs.reduce((sum, row) => {
    const rm = rawMaterials.find((r: any) => r.id === Number(row.rawMaterialId));
    return sum + parseFloat(row.quantity || '0') * Number(rm?.purchaseRate || 0);
  }, 0);
  const liveProducedNum = parseFloat(producedQty || '0');
  const liveCostPerUnit = liveProducedNum > 0 ? liveInputCost / liveProducedNum : 0;

  const filteredBatches = batches.filter((b: any) => {
    const isCompleted = Number(b.producedQty || 0) > 0;
    if (filterStatus === 'IN_PROGRESS' && isCompleted) return false;
    if (filterStatus === 'COMPLETED' && !isCompleted) return false;
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      b.batchNo?.toLowerCase().includes(q) ||
      b.workName?.toLowerCase().includes(q) ||
      b.bulkProductName?.toLowerCase().includes(q) ||
      b.finishedProduct?.name?.toLowerCase().includes(q) ||
      b.inputs?.some((inp: any) => inp.rawMaterial?.name?.toLowerCase().includes(q))
    );
  });

  return (
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col z-10 font-sans">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-gray-300 shrink-0 bg-white shadow-sm px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-2 text-[#1E3A8A]">
          <Box size={18} />
          <h1 className="text-[13px] sm:text-[14px] font-bold tracking-wider uppercase">
            Production Entry (Multiple Raw Materials → Finished Product)
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate('/reports/production')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold border border-purple-300 text-purple-700 hover:bg-purple-50 transition-colors"
        >
          <FileText size={14} /> Report
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 flex-1 overflow-hidden p-2 sm:p-4 relative">
        {isMobileDrawerOpen && (
          <div
            className="xl:hidden fixed inset-0 bg-black/50 z-40 backdrop-blur-xs"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
        )}

        {/* Left Form */}
        {!isFullTable && (
          <div
            className={`
              bg-white border border-[#E6E9ED] shadow-sm rounded-sm
              xl:col-span-2 xl:static xl:h-full xl:flex xl:flex-col overflow-hidden
              ${
                isMobileDrawerOpen
                  ? 'fixed inset-y-0 right-0 z-50 w-full max-w-lg shadow-2xl flex flex-col h-full overflow-hidden'
                  : 'hidden xl:flex'
              }
            `}
          >
            <div className="bg-[#EBF5FF] border-b border-[#3B82F6] px-4 py-2.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Box size={16} className="text-[#1E3A8A]" />
                <h2 className="font-bold text-[14px] text-[#1E3A8A] uppercase">
                  {editingBatch ? `UPDATE BATCH ${editingBatch.batchNo}` : 'NEW PRODUCTION BATCH'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[#EF4444] hover:bg-red-50 px-2 py-1 rounded flex items-center gap-1 text-[11px] font-bold"
                >
                  <RotateCcw size={12} /> CLEAR (F4)
                </button>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="xl:hidden p-1 rounded hover:bg-blue-100 text-[#1E3A8A]"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-3.5 flex flex-col gap-3 overflow-y-auto custom-scrollbar flex-1">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#1F2937] mb-1">Batch No</label>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={e => setBatchNo(e.target.value)}
                    readOnly={!!editingBatch}
                    placeholder="BCH-0001"
                    className={`w-full px-2.5 py-1.5 border border-[#ccc] rounded text-[13px] font-bold outline-none ${
                      editingBatch ? 'bg-gray-100 text-gray-500' : 'focus:border-[#3B82F6] text-blue-800'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1F2937] mb-1">Production Date *</label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#ccc] rounded text-[13px] outline-none focus:border-[#3B82F6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1F2937] mb-1">Batch / Work Name *</label>
                <input
                  type="text"
                  value={workName}
                  onChange={e => setWorkName(e.target.value)}
                  placeholder="e.g. Morning Batch 1"
                  className="w-full px-2.5 py-1.5 border border-[#ccc] rounded text-[13px] outline-none focus:border-[#3B82F6]"
                />
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3">
                <label className="block text-[11px] font-bold text-emerald-900 mb-1">Finished Product *</label>
                <SearchableSelect
                  value={finishedProductId}
                  disabled={!!editingBatch}
                  onChange={val => {
                    const pid = Number(val);
                    setFinishedProductId(pid);
                    const p = products.find((x: any) => x.id === pid);
                    if (p) {
                      setProductName(p.name);
                      setProductUnit(p.unit?.shortCode || p.unit?.name || 'Pcs');
                    } else {
                      setProductName('');
                      setProductUnit('Pcs');
                    }
                  }}
                  options={[
                    { label: 'Select finished product...', value: 0 },
                    ...products.map((p: any) => ({ label: `${p.code} - ${p.name}`, value: p.id })),
                  ]}
                />
              </div>

              {/* Raw Material Inputs */}
              <div className="border-t border-gray-200 pt-2">
                <div className="flex justify-between items-center mb-2">
                  <span className="font-bold text-[12px] text-blue-900 uppercase">
                    Raw Materials Used ({inputs.length})
                  </span>
                  {!editingBatch && (
                    <button
                      type="button"
                      onClick={addInputRow}
                      className="text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded flex items-center gap-1 text-[11px] font-bold border border-blue-200"
                    >
                      <PlusCircle size={12} /> Add (F2)
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {inputs.map((inp, idx) => {
                    const rm = rawMaterials.find((r: any) => r.id === Number(inp.rawMaterialId));
                    const stock = Number(rm?.currentStock || 0);
                    const qtyNum = parseFloat(inp.quantity || '0');
                    const overStock = !editingBatch && rm && qtyNum > stock;

                    return (
                      <div key={idx} className={`p-2 rounded-md border ${overStock ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
                          <div className="flex-1 w-full">
                            <div className="flex justify-between text-[10px] font-bold mb-0.5">
                              <span className="text-gray-600">Material #{idx + 1}</span>
                              {rm && (
                                <span className={overStock ? 'text-red-600' : 'text-emerald-700'}>
                                  Stock: {stock} {rm.unit?.shortCode || ''}
                                </span>
                              )}
                            </div>
                            <SearchableSelect
                              value={inp.rawMaterialId}
                              disabled={!!editingBatch}
                              onChange={val => updateInputRow(idx, 'rawMaterialId', Number(val))}
                              options={[
                                { label: 'Select raw material...', value: 0 },
                                ...rawMaterials.map((m: any) => ({
                                  label: `${m.name} (${m.currentStock} ${m.unit?.shortCode || ''})`,
                                  value: m.id,
                                })),
                              ]}
                            />
                          </div>
                          <div className="flex gap-1.5 items-end w-full sm:w-auto">
                            <div className="w-28">
                              <label className="block text-[10px] font-bold text-gray-600 mb-0.5">
                                Qty ({rm?.unit?.shortCode || 'Unit'})
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={inp.quantity}
                                readOnly={!!editingBatch}
                                onChange={e => updateInputRow(idx, 'quantity', e.target.value)}
                                placeholder="0"
                                className={`w-full px-2 py-1.5 border rounded text-[13px] text-right font-bold outline-none ${
                                  editingBatch
                                    ? 'bg-gray-100 text-gray-500 border-gray-300'
                                    : 'bg-white border-gray-300 focus:border-blue-500 text-blue-800'
                                }`}
                              />
                            </div>
                            {!editingBatch && inputs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeInputRow(idx)}
                                className="p-2 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Produced Output & Wastage */}
              <div className="border-t-[3px] border-emerald-500 bg-emerald-50 p-3 rounded-lg space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-black text-emerald-900 mb-1 uppercase">
                      Produced Qty ({productUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={producedQty}
                      onChange={e => setProducedQty(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-1.5 border-2 border-emerald-500 bg-white rounded-md text-[16px] text-right font-black text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1 uppercase">
                      Wastage / Loss ({productUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={wastageQty}
                      onChange={e => setWastageQty(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-1.5 border border-gray-300 bg-white rounded-md text-[14px] text-right font-bold text-orange-700 outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-emerald-800">
                  {liveProducedNum > 0
                    ? `Adds ${liveProducedNum} ${productUnit} directly to Finished Product stock.`
                    : 'Leave Produced Qty at 0 to save as "In Progress" and enter final yield later.'}
                </p>
                {!editingBatch && (
                  <div className="flex justify-between text-[11px] font-bold pt-1 border-t border-emerald-200 text-emerald-900">
                    <span>Raw Material Cost: {formatCurrency(liveInputCost)}</span>
                    {liveProducedNum > 0 && <span>Cost / {productUnit}: {formatCurrency(liveCostPerUnit)}</span>}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Shift / operator remarks..."
                  className="w-full px-2.5 py-1.5 border border-[#ccc] rounded text-[12px] outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="w-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-2.5 rounded flex justify-center items-center gap-2 transition-colors disabled:opacity-50"
                >
                  <CheckCircle size={16} />
                  {saveMutation.isPending ? 'SAVING...' : editingBatch ? 'UPDATE BATCH' : 'SAVE BATCH (F10)'}
                </button>
                {editingBatch && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="w-full bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 rounded flex justify-center items-center gap-2"
                  >
                    <RotateCcw size={15} /> CANCEL EDIT
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* Right List */}
        <div className={`${isFullTable ? 'xl:col-span-5' : 'xl:col-span-3'} bg-white border border-[#E6E9ED] shadow-sm rounded-sm overflow-hidden flex flex-col h-full w-full`}>
          <div className="bg-[#EBF5FF] border-b border-[#3B82F6] px-3 sm:px-4 py-2.5 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-2 text-[#1E3A8A]">
              <Box size={16} />
              <h2 className="font-bold text-[13px] sm:text-[14px]">PRODUCTION BATCHES</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  handleClear();
                  setIsMobileDrawerOpen(true);
                }}
                className="xl:hidden bg-[#16A34A] text-white px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1"
              >
                <PlusCircle size={13} /> New Batch
              </button>
              <span className="bg-gray-600 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                {filteredBatches.length} Batches
              </span>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="p-2.5 sm:p-3 border-b border-[#E6E9ED] bg-white flex flex-col sm:flex-row justify-between items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search batch, product, raw material..."
                className="w-full pl-8 pr-3 py-1.5 border border-[#ccc] rounded text-[12px] outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between">
              <div className="flex bg-gray-100 p-0.5 rounded border border-gray-300 text-[11px] font-bold">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'COMPLETED', label: 'Completed' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id as any)}
                    className={`px-2.5 py-1 rounded-sm transition-colors ${
                      filterStatus === tab.id ? 'bg-white shadow-xs text-blue-700' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsFullTable(!isFullTable)}
                className="hidden xl:flex items-center gap-1.5 text-[#3B82F6] hover:bg-[#EFF6FF] px-2.5 py-1.5 rounded text-[12px] font-bold border border-[#3B82F6]"
              >
                {isFullTable ? <Minimize size={14} /> : <Maximize size={14} />}
                {isFullTable ? 'Show Form' : 'Full Table'}
              </button>
            </div>
          </div>

          {/* Batch Cards */}
          <div className="flex-1 overflow-auto p-2.5 sm:p-3 space-y-2.5 bg-slate-50">
            {isLoading ? (
              <div className="text-center p-8 text-gray-500">Loading production batches...</div>
            ) : filteredBatches.length === 0 ? (
              <div className="text-center p-8 bg-white rounded-lg border border-dashed border-gray-300 text-gray-500">
                No production batches found. Create your first batch on the left!
              </div>
            ) : (
              filteredBatches.map((b: any) => {
                const produced = Number(b.producedQty || 0);
                const wastage = Number(b.wastageQty || 0);
                const statusKey = produced > 0 ? 'COMPLETED' : 'IN_PROGRESS';
                const badge = STATUS_BADGE[statusKey];
                const displayProductName = b.finishedProduct?.name || b.bulkProductName;
                const unitLabel = b.finishedProduct?.unit?.shortCode || b.bulkUnit || '';

                return (
                  <div key={b.id} className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-xs hover:border-blue-300 transition-all">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-blue-700 text-white text-[11px] font-black px-2 py-0.5 rounded">
                            {b.batchNo}
                          </span>
                          <h3 className="font-black text-gray-900 text-[15px]">{displayProductName}</h3>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {b.workName} • {new Date(b.date).toLocaleDateString('en-GB')} • {b.inputs?.length || 0} Raw Materials • Cost: <b className="text-gray-800">{formatCurrency(b.totalMaterialCost)}</b>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingBatch(b)}
                          className="text-emerald-700 border border-emerald-200 bg-emerald-50 hover:bg-emerald-600 hover:text-white p-1.5 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(b)}
                          className="text-blue-600 border border-blue-200 bg-blue-50 hover:bg-blue-600 hover:text-white p-1.5 rounded-lg transition-colors"
                          title="Edit / Update Output"
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(b)}
                          className="text-red-600 border border-red-200 bg-red-50 hover:bg-red-600 hover:text-white p-1.5 rounded-lg transition-colors"
                          title="Delete Batch"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Raw Materials Used Pills */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {(b.inputs || []).map((inp: any) => (
                        <span key={inp.id} className="text-[11px] bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-medium">
                          {inp.rawMaterial?.name}: <b>{Number(inp.quantity)} {inp.rawMaterial?.unit?.shortCode || ''}</b>
                        </span>
                      ))}
                    </div>

                    {/* Produced Summary */}
                    <div className="mt-3 pt-2 border-t border-gray-100 flex flex-wrap justify-between items-center text-xs">
                      <span className="font-bold text-gray-700">
                        Produced Qty: <span className="text-emerald-700">{produced} {unitLabel}</span>
                      </span>
                      {wastage > 0 && (
                        <span className="font-bold text-orange-600">
                          Wastage: {wastage} {unitLabel}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            handleClear();
            setIsMobileDrawerOpen(true);
          }}
          className="xl:hidden fixed bottom-6 right-6 z-30 bg-[#16A34A] hover:bg-[#15803D] text-white p-3.5 rounded-full shadow-2xl"
        >
          <PlusCircle size={24} />
        </button>

        <DeleteConfirmationModal
          isOpen={!!itemToDelete}
          itemName={itemToDelete ? `${itemToDelete.batchNo} (${itemToDelete.finishedProduct?.name || itemToDelete.bulkProductName})` : ''}
          isDeleting={deleteMutation.isPending}
          onConfirm={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
          onCancel={() => setItemToDelete(null)}
        />

        <BatchViewModal
          isOpen={!!viewingBatch}
          onClose={() => setViewingBatch(null)}
          batch={viewingBatch}
        />

        <LeaveConfirmModal
          isOpen={showLeaveModal}
          onConfirm={() => navigate('/dashboard')}
          onClose={() => setShowLeaveModal(false)}
        />
      </div>
    </div>
  );
};

export default Production;
