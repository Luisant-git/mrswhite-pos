import React, { useEffect, useState } from 'react';
import { PackagePlus, Plus, X, CheckCircle2, Loader2 } from 'lucide-react';
import { apiRequest } from '../api';

interface QuickStockModalProps {
  product: any | null;
  currentEffectiveStock: number;
  existingCartQty: number;
  suggestedAddQty?: number;
  onClose: () => void;
  onSessionExpired: () => void;
  onStockAdded: (result: {
    updatedProduct: any;
    addedQty: number;
    newStock: number;
    orderQtyToSet?: number;
  }) => void;
}

const PRESET_QTYS = [5, 10, 20, 50, 100];

export const QuickStockModal: React.FC<QuickStockModalProps> = ({
  product,
  currentEffectiveStock,
  existingCartQty,
  suggestedAddQty,
  onClose,
  onSessionExpired,
  onStockAdded,
}) => {
  const [addQtyStr, setAddQtyStr] = useState('');
  const [addToOrder, setAddToOrder] = useState(true);
  const [orderQtyStr, setOrderQtyStr] = useState('');
  const [orderQtyEdited, setOrderQtyEdited] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!product) return;
    const initialAdd = suggestedAddQty && suggestedAddQty > 0 ? String(suggestedAddQty) : '';
    setAddQtyStr(initialAdd);
    setAddToOrder(true);
    setOrderQtyEdited(false);
    if (initialAdd) {
      const target =
        existingCartQty > 0
          ? Number((existingCartQty + Number(initialAdd)).toFixed(2))
          : Number(initialAdd);
      setOrderQtyStr(String(target));
    } else {
      setOrderQtyStr(existingCartQty > 0 ? String(existingCartQty) : '');
    }
    setNote('');
    setError('');
  }, [product, suggestedAddQty, existingCartQty]);

  if (!product) return null;

  const unit = product.unit?.shortCode || product.unit?.name || 'Nos';
  const baseCurrentStock = Number(product.currentStock || 0);
  const addQty = Math.max(0, parseFloat(addQtyStr) || 0);
  const projectedBaseStock = Number((baseCurrentStock + addQty).toFixed(2));
  const projectedEffectiveStock = Number((currentEffectiveStock + addQty).toFixed(2));
  const orderQty = Math.max(0, parseFloat(orderQtyStr) || 0);

  const handleAddQtyChange = (val: string) => {
    setAddQtyStr(val);
    setError('');
    if (!orderQtyEdited) {
      const parsed = parseFloat(val);
      if (!isNaN(parsed) && parsed > 0) {
        const nextOrderQty =
          existingCartQty > 0
            ? Number((existingCartQty + parsed).toFixed(2))
            : Number(parsed.toFixed(2));
        setOrderQtyStr(String(nextOrderQty));
      } else {
        setOrderQtyStr(existingCartQty > 0 ? String(existingCartQty) : '');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (addQty <= 0) {
      setError('Enter stock quantity greater than 0.');
      return;
    }

    if (addToOrder && orderQty <= 0) {
      setError('Enter order quantity greater than 0, or uncheck Add to Order.');
      return;
    }

    if (addToOrder && orderQty > projectedEffectiveStock) {
      setError(
        `Order qty (${orderQty}) cannot exceed new available stock (${projectedEffectiveStock} ${unit}).`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ product: any; addedQty: number; newStock: number }>(
        '/orders/add-stock',
        {
          method: 'POST',
          body: JSON.stringify({
            productId: Number(product.id),
            quantity: addQty,
            note: note.trim() || undefined,
          }),
        },
      );

      onStockAdded({
        updatedProduct: res.product,
        addedQty: res.addedQty ?? addQty,
        newStock: res.newStock ?? projectedBaseStock,
        orderQtyToSet: addToOrder ? orderQty : undefined,
      });
    } catch (err: any) {
      if (err?.message === 'SESSION_EXPIRED') {
        onSessionExpired();
      } else {
        setError(err?.message || 'Failed to update product stock.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex flex-col justify-end sm:justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-md sm:mx-auto rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#1B2358] to-[#26327C] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <PackagePlus size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">Add Needed Stock</h3>
              <p className="text-[11px] text-indigo-200 truncate">
                {product.name} ({product.code || `#${product.id}`})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-3 py-2 rounded-xl">
              {error}
            </div>
          )}

          {/* Current -> New Stock Preview */}
          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Current Stock</div>
              <div
                className={`text-base font-black ${
                  currentEffectiveStock <= 0 ? 'text-rose-600' : 'text-slate-800'
                }`}
              >
                {currentEffectiveStock} {unit}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-slate-400">After Adding</div>
              <div className="text-base font-black text-emerald-600">
                {projectedEffectiveStock} {unit}
              </div>
            </div>
          </div>

          {/* Add Quantity Input + Quick Presets */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
              Stock Quantity to Add ({unit}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              autoFocus
              value={addQtyStr}
              onChange={(e) => handleAddQtyChange(e.target.value)}
              placeholder="Enter needed qty (e.g. 10)"
              className="w-full px-3.5 py-2.5 bg-white border-2 border-slate-300 focus:border-[#1B2358] rounded-xl text-base font-black text-slate-900 outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PRESET_QTYS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleAddQtyChange(String(preset))}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold border transition-colors ${
                    addQtyStr === String(preset)
                      ? 'bg-[#1B2358] text-white border-[#1B2358]'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          {/* Add Directly to Current Order Toggle */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3 space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={addToOrder}
                  onChange={(e) => setAddToOrder(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600"
                />
                <span className="text-xs font-extrabold text-emerald-950">
                  Add to current order right away
                </span>
              </div>
              <Plus size={14} className="text-emerald-700 shrink-0" />
            </label>

            {addToOrder && (
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-emerald-200/70">
                <span className="text-[11px] font-bold text-emerald-900">
                  Order Qty ({unit}):
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={projectedEffectiveStock}
                  value={orderQtyStr}
                  onChange={(e) => {
                    setOrderQtyEdited(true);
                    setOrderQtyStr(e.target.value);
                    setError('');
                  }}
                  placeholder="0"
                  className="w-28 px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-right text-sm font-black text-emerald-900 outline-none focus:border-emerald-600"
                />
              </div>
            )}
          </div>

          {/* Optional Note */}
          <div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional, e.g. Will manufacture later)"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-[#1B2358]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 text-white py-3.5 rounded-2xl font-extrabold text-sm shadow-lg flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Adding Stock...
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                {addToOrder ? 'Save Stock & Add to Order' : 'Save Stock Only'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
