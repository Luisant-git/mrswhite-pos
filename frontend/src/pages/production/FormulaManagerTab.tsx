import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusCircle, Trash2, Edit, CheckCircle, RotateCcw, FlaskConical, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmationModal from '../../components/DeleteConfirmationModal';
import { BULK_UNITS } from '../../utils/packagingUnits';
import { useSettings } from '../../contexts/SettingsContext';

interface FormulaItemRow {
  rawMaterialId: number;
  quantity: string;
  notes: string;
}

const FormulaManagerTab = () => {
  const queryClient = useQueryClient();
  const { formatCurrency } = useSettings();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [bulkUnit, setBulkUnit] = useState('Ltr');
  const [standardBatchQty, setStandardBatchQty] = useState('1000');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<FormulaItemRow[]>([
    { rawMaterialId: 0, quantity: '', notes: '' },
  ]);
  const [itemToDelete, setItemToDelete] = useState<any>(null);

  const { data: formulas = [], isLoading } = useQuery({
    queryKey: ['manufacturingFormulas'],
    queryFn: async () => (await api.get('/manufacturing-formulas')).data,
  });

  const { data: rawMaterials = [] } = useQuery({
    queryKey: ['rawMaterials'],
    queryFn: async () => (await api.get('/raw-materials')).data,
  });

  const { data: nextCodeData } = useQuery({
    queryKey: ['nextFormulaCode'],
    queryFn: async () => (await api.get('/manufacturing-formulas/next-code')).data,
  });

  useEffect(() => {
    if (nextCodeData?.code && !editingId && !code) {
      setCode(nextCodeData.code);
    }
  }, [nextCodeData, editingId, code]);

  const resetForm = () => {
    setEditingId(null);
    setCode(nextCodeData?.code || '');
    setName('');
    setBulkUnit('Ltr');
    setStandardBatchQty('1000');
    setNotes('');
    setItems([{ rawMaterialId: 0, quantity: '', notes: '' }]);
  };

  const addRow = () => {
    setItems([...items, { rawMaterialId: 0, quantity: '', notes: '' }]);
  };

  const removeRow = (idx: number) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, field: keyof FormulaItemRow, val: any) => {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: val };
    setItems(next);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: code.trim() || undefined,
        name: name.trim(),
        bulkUnit,
        standardBatchQty: parseFloat(standardBatchQty || '1000'),
        notes: notes.trim() || undefined,
        items: items
          .filter(i => i.rawMaterialId > 0 && parseFloat(i.quantity || '0') > 0)
          .map(i => ({
            rawMaterialId: Number(i.rawMaterialId),
            quantity: parseFloat(i.quantity),
            notes: i.notes.trim() || undefined,
          })),
      };
      if (editingId) {
        return api.patch(`/manufacturing-formulas/${editingId}`, payload);
      }
      return api.post('/manufacturing-formulas', payload);
    },
    onSuccess: () => {
      toast.success(editingId ? 'Formula updated!' : 'Formula created!');
      queryClient.invalidateQueries({ queryKey: ['manufacturingFormulas'] });
      queryClient.invalidateQueries({ queryKey: ['nextFormulaCode'] });
      resetForm();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save formula');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/manufacturing-formulas/${id}`),
    onSuccess: () => {
      toast.success('Formula deleted');
      queryClient.invalidateQueries({ queryKey: ['manufacturingFormulas'] });
      setItemToDelete(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete formula');
      setItemToDelete(null);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter Formula / Bulk Product Name (e.g. TC)');
      return;
    }
    const valid = items.filter(i => i.rawMaterialId > 0 && parseFloat(i.quantity || '0') > 0);
    if (valid.length === 0) {
      toast.error('Add at least one chemical / raw material with quantity > 0');
      return;
    }
    saveMutation.mutate();
  };

  const handleEdit = (f: any) => {
    setEditingId(f.id);
    setCode(f.code || '');
    setName(f.name || '');
    setBulkUnit(f.bulkUnit || 'Ltr');
    setStandardBatchQty(String(Number(f.standardBatchQty || 1000)));
    setNotes(f.notes || '');
    setItems(
      f.items?.length
        ? f.items.map((it: any) => ({
            rawMaterialId: it.rawMaterialId,
            quantity: String(Number(it.quantity)),
            notes: it.notes || '',
          }))
        : [{ rawMaterialId: 0, quantity: '', notes: '' }],
    );
  };

  const estimatedBatchCost = items.reduce((sum, row) => {
    const rm = rawMaterials.find((r: any) => r.id === Number(row.rawMaterialId));
    return sum + (parseFloat(row.quantity || '0') * Number(rm?.purchaseRate || 0));
  }, 0);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 p-3 sm:p-4 h-full overflow-auto">
      {/* Left Form */}
      <div className="xl:col-span-2 bg-white border border-gray-200 rounded-lg shadow-sm flex flex-col overflow-hidden">
        <div className="bg-indigo-50 border-b border-indigo-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-indigo-900">
            <FlaskConical size={18} />
            <h2 className="font-bold text-[14px] uppercase">
              {editingId ? 'Edit Chemical Formula' : 'Create Bulk Formula (Recipe)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetForm}
            className="text-red-500 hover:bg-red-50 px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1"
          >
            <RotateCcw size={12} /> Reset
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-3 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Formula Code</label>
              <input
                type="text"
                value={code}
                onChange={e => setCode(e.target.value)}
                placeholder="FRM-001"
                className="w-full px-3 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Bulk Product Name *</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. TC (Toilet Cleaner)"
                className="w-full px-3 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-indigo-500 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Standard Yield Qty *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={standardBatchQty}
                onChange={e => setStandardBatchQty(e.target.value)}
                placeholder="1000"
                className="w-full px-3 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-indigo-500 text-right font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Bulk Unit *</label>
              <select
                value={bulkUnit}
                onChange={e => setBulkUnit(e.target.value)}
                className="w-full px-3 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-indigo-500 bg-white font-semibold"
              >
                {BULK_UNITS.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-1 border-t border-gray-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-bold text-indigo-900">
                Chemical / Raw Materials (per {standardBatchQty || 0} {bulkUnit})
              </span>
              <button
                type="button"
                onClick={addRow}
                className="text-indigo-600 hover:bg-indigo-50 px-2.5 py-1 rounded text-[11px] font-bold border border-indigo-200 flex items-center gap-1"
              >
                <PlusCircle size={13} /> Add Chemical
              </button>
            </div>

            <div className="space-y-2">
              {items.map((row, idx) => {
                const mat = rawMaterials.find((r: any) => r.id === Number(row.rawMaterialId));
                return (
                  <div key={idx} className="bg-slate-50 border border-slate-200 rounded-md p-2 flex flex-col sm:flex-row gap-2 items-start sm:items-end">
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-gray-500 mb-1">Raw Material #{idx + 1}</label>
                      <SearchableSelect
                        value={row.rawMaterialId}
                        onChange={val => updateRow(idx, 'rawMaterialId', Number(val))}
                        options={[
                          { label: 'Select chemical / material...', value: 0 },
                          ...rawMaterials.map((m: any) => ({
                            label: `${m.name} (${m.unit?.shortCode || m.unit?.name || ''})`,
                            value: m.id,
                          })),
                        ]}
                      />
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto items-end">
                      <div className="w-28">
                        <label className="block text-[10px] font-bold text-gray-500 mb-1">
                          Qty ({mat?.unit?.shortCode || bulkUnit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.quantity}
                          onChange={e => updateRow(idx, 'quantity', e.target.value)}
                          placeholder="0"
                          className="w-full px-2 py-1.5 border border-gray-300 rounded text-[13px] text-right font-bold bg-white outline-none focus:border-indigo-500"
                        />
                      </div>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-indigo-50/70 border border-indigo-200 rounded-md p-3 flex justify-between items-center text-[12px]">
            <span className="font-bold text-indigo-900">Est. Cost ({standardBatchQty || 0} {bulkUnit}):</span>
            <span className="font-black text-indigo-700 text-[15px]">{formatCurrency(estimatedBatchCost)}</span>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Mixing Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Mix slowly for 45 mins"
              className="w-full px-3 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 mt-1"
          >
            <CheckCircle size={16} />
            {saveMutation.isPending ? 'Saving...' : editingId ? 'UPDATE FORMULA' : 'SAVE FORMULA'}
          </button>
        </form>
      </div>

      {/* Right List */}
      <div className="xl:col-span-3 bg-white border border-gray-200 rounded-lg shadow-sm flex flex-col overflow-hidden">
        <div className="bg-slate-800 text-white px-4 py-3 flex items-center justify-between">
          <h3 className="font-bold text-[13px] uppercase tracking-wide flex items-center gap-2">
            <FlaskConical size={16} className="text-indigo-300" />
            Saved Formulas / Recipes ({formulas.length})
          </h3>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-3 bg-slate-50">
          {isLoading ? (
            <div className="text-center p-8 text-gray-500">Loading formulas...</div>
          ) : formulas.length === 0 ? (
            <div className="text-center p-8 bg-white border border-dashed border-gray-300 rounded-lg text-gray-500">
              <FlaskConical size={32} className="mx-auto mb-2 text-gray-300" />
              <p className="font-bold text-gray-700">No formulas created yet</p>
              <p className="text-xs mt-1">
                Save recipes like <b>TC (5 chemical liquids)</b> so employees can auto-fill ingredients in 1 click!
              </p>
            </div>
          ) : (
            formulas.map((f: any) => {
              const totalCost = (f.items || []).reduce(
                (s: number, it: any) => s + Number(it.quantity || 0) * Number(it.rawMaterial?.purchaseRate || 0),
                0,
              );
              return (
                <div key={f.id} className="bg-white border border-gray-200 rounded-lg p-3.5 shadow-xs hover:border-indigo-300 transition-colors">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-gray-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-indigo-100 text-indigo-800 text-[11px] font-bold px-2 py-0.5 rounded">{f.code}</span>
                        <h4 className="font-black text-gray-900 text-[15px]">{f.name}</h4>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Standard Output: <b className="text-gray-800">{Number(f.standardBatchQty)} {f.bulkUnit}</b> • Est. Cost: <b className="text-emerald-700">{formatCurrency(totalCost)}</b>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEdit(f)}
                        className="text-blue-600 border border-blue-200 bg-blue-50 hover:bg-blue-600 hover:text-white px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 transition-colors"
                      >
                        <Edit size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemToDelete(f)}
                        className="text-red-600 border border-red-200 bg-red-50 hover:bg-red-600 hover:text-white px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 transition-colors"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(f.items || []).map((it: any) => (
                      <span
                        key={it.id}
                        className="text-[11px] bg-slate-100 text-slate-800 border border-slate-200 px-2 py-1 rounded font-semibold"
                      >
                        {it.rawMaterial?.name}: <b className="text-indigo-700">{Number(it.quantity)} {it.rawMaterial?.unit?.shortCode || ''}</b>
                      </span>
                    ))}
                  </div>

                  {f.products?.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-600">
                      <Package size={12} className="text-emerald-600" />
                      <span className="font-bold">Linked Sizes:</span>
                      {f.products.map((p: any) => (
                        <span key={p.id} className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                          {p.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <DeleteConfirmationModal
        isOpen={!!itemToDelete}
        itemName={itemToDelete?.name}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
};

export default FormulaManagerTab;
