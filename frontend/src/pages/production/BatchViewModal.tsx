import { X, Box, Calendar, FlaskConical, Package, Layers } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';

interface BatchViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: any;
  onPackNow?: (batch: any) => void;
}

const BatchViewModal = ({ isOpen, onClose, batch, onPackNow }: BatchViewModalProps) => {
  const { formatCurrency } = useSettings();
  if (!isOpen || !batch) return null;

  const isBulk = batch.productionMode === 'BULK';
  const produced = Number(batch.producedQty || 0);
  const packaged = Number(batch.packagedQty || 0);
  const wastage = Number(batch.wastageQty || 0);
  const remaining = Math.max(0, Number((produced - packaged - wastage).toFixed(4)));
  const pct = produced > 0 ? Math.min(100, Math.round(((packaged + wastage) / produced) * 100)) : 0;
  const productName = batch.finishedProduct?.name || batch.bulkProductName || '-';
  const unitLabel = batch.finishedProduct?.unit?.shortCode || batch.bulkUnit || '';

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-[#1E3A8A] px-6 py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-white/20 p-2 rounded-lg">
              <Box className="text-white" size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-wide">
                BATCH DETAILS — {batch.batchNo}
              </h2>
              <p className="text-blue-200 text-xs font-medium">
                {productName} • {batch.workName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-white/20 p-2 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 bg-gray-50 space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Date</p>
              <p className="text-sm font-bold text-gray-900 mt-1 flex items-center gap-1">
                <Calendar size={13} className="text-blue-600" />
                {new Date(batch.date).toLocaleDateString('en-GB')}
              </p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Produced</p>
              <p className="text-base font-black text-blue-700 mt-0.5">
                {produced} {unitLabel}
              </p>
            </div>
            {isBulk ? (
              <>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Packaged</p>
                  <p className="text-base font-black text-emerald-700 mt-0.5">
                    {packaged} {unitLabel}
                  </p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Remaining</p>
                  <p className="text-base font-black text-amber-600 mt-0.5">
                    {remaining} {unitLabel}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Finished Product</p>
                  <p className="text-sm font-black text-gray-900 mt-0.5 truncate" title={productName}>
                    {productName}
                  </p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Wastage / Loss</p>
                  <p className="text-base font-black text-amber-600 mt-0.5">
                    {wastage} {unitLabel}
                  </p>
                </div>
              </>
            )}
          </div>

          {isBulk && produced > 0 && (
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex justify-between text-xs font-bold mb-1.5">
                <span className="text-gray-700">Packaging Progress</span>
                <span className="text-blue-700">{pct}% Packed {wastage > 0 ? `(Wastage: ${wastage} ${unitLabel})` : ''}</span>
              </div>
              <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {/* Raw Materials Used */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="bg-blue-50 px-4 py-2.5 border-b border-blue-100 flex justify-between items-center">
              <span className="text-xs font-bold text-blue-900 uppercase flex items-center gap-1.5">
                <FlaskConical size={14} /> Raw Materials Used ({batch.inputs?.length || 0})
              </span>
              <span className="text-xs font-black text-blue-800">
                Total Cost: {formatCurrency(Number(batch.totalMaterialCost || 0))}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 border-b">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th className="px-4 py-2">Raw Material</th>
                  <th className="px-4 py-2 text-right">Qty Used</th>
                  <th className="px-4 py-2 text-right">Rate</th>
                  <th className="px-4 py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(batch.inputs || []).map((inp: any, i: number) => (
                  <tr key={inp.id}>
                    <td className="px-4 py-2 font-bold text-gray-500">{i + 1}</td>
                    <td className="px-4 py-2 font-bold text-gray-800">{inp.rawMaterial?.name}</td>
                    <td className="px-4 py-2 text-right font-bold text-blue-700">
                      {Number(inp.quantity)} {inp.rawMaterial?.unit?.shortCode || ''}
                    </td>
                    <td className="px-4 py-2 text-right text-gray-600">{formatCurrency(Number(inp.rate || 0))}</td>
                    <td className="px-4 py-2 text-right font-bold text-gray-800">{formatCurrency(Number(inp.cost || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isBulk && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="bg-emerald-50 px-4 py-2.5 border-b border-emerald-100 flex justify-between items-center">
                <span className="text-xs font-bold text-emerald-900 uppercase flex items-center gap-1.5">
                  <Layers size={14} /> Packaging Runs ({batch.packagingEntries?.length || 0})
                </span>
              </div>
              {!batch.packagingEntries?.length ? (
                <div className="p-4 text-center text-xs text-gray-500">
                  No packaging entries recorded for this batch yet.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {batch.packagingEntries.map((pkg: any) => (
                    <div key={pkg.id} className="p-3 text-xs">
                      <div className="flex justify-between font-bold text-gray-800 mb-1.5">
                        <span className="text-emerald-700">{pkg.packageNo} • {new Date(pkg.date).toLocaleDateString('en-GB')}</span>
                        <span>{Number(pkg.totalBulkUsed)} {unitLabel} • {pkg.totalBottles} Bottles • {pkg.totalBoxes} Boxes</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(pkg.items || []).map((it: any) => (
                          <span key={it.id} className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded font-semibold">
                            <Package size={11} className="inline mr-1" />
                            {it.product?.name}: {it.boxesCount} Box • {it.totalBottles} Bottles ({Number(it.bulkUsed)} {unitLabel})
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {batch.notes && (
            <div className="bg-white rounded-lg border border-gray-200 p-3 text-xs text-gray-700">
              <span className="font-bold text-gray-500 uppercase text-[10px] block mb-0.5">Notes</span>
              {batch.notes}
            </div>
          )}
        </div>

        <div className="bg-white border-t border-gray-200 px-6 py-3.5 flex justify-end gap-2 shrink-0">
          {isBulk && remaining > 0.001 && onPackNow && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPackNow(batch);
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-5 rounded-lg text-sm transition-colors"
            >
              Pack Remaining ({remaining} {unitLabel}) →
            </button>
          )}
          <button
            onClick={onClose}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2 px-5 rounded-lg transition-colors text-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default BatchViewModal;
