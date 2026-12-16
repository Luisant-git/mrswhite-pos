import { X, PackageCheck, Calendar, Box, Printer } from 'lucide-react';
import { useRef } from 'react';
import { useReactToPrint } from 'react-to-print';
import { useSettings } from '../../contexts/SettingsContext';

interface PackagingViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: any;
}

const PackagingViewModal = ({ isOpen, onClose, entry }: PackagingViewModalProps) => {
  const { formatCurrency, settings } = useSettings();
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Packaging_${entry?.packageNo || ''}`,
  });

  if (!isOpen || !entry) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-[#0F172A] px-6 py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/20 p-2 rounded-lg">
              <PackageCheck className="text-emerald-400" size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-wide">
                PACKAGING SLIP — {entry.packageNo}
              </h2>
              <p className="text-slate-300 text-xs">
                {entry.batch ? `Batch ${entry.batch.batchNo} (${entry.batch.bulkProductName})` : 'Standalone Packaging'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePrint()}
              className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
            >
              <Printer size={14} /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-white hover:bg-white/20 p-2 rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div ref={printRef} className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-white space-y-5">
          <div className="flex flex-wrap justify-between items-start border-b border-gray-200 pb-4 gap-4">
            <div>
              <h3 className="text-lg font-black text-gray-900">{settings?.shopName || 'Manufacturing & Packaging'}</h3>
              <p className="text-xs text-gray-500 mt-0.5">Packaging Entry No: <b className="text-gray-800">{entry.packageNo}</b></p>
              {entry.batch && (
                <p className="text-xs text-gray-500">
                  Source Batch: <b className="text-blue-700">{entry.batch.batchNo}</b> — {entry.batch.bulkProductName}
                </p>
              )}
            </div>
            <div className="text-right text-xs">
              <p className="font-bold text-gray-700 flex items-center justify-end gap-1">
                <Calendar size={13} /> {new Date(entry.date).toLocaleDateString('en-GB')}
              </p>
              <p className="text-emerald-700 font-black text-sm mt-1">
                {entry.totalBottles} Bottles • {entry.totalBoxes} Boxes
              </p>
              {Number(entry.totalBulkUsed) > 0 && (
                <p className="text-blue-700 font-bold">
                  Bulk Used: {Number(entry.totalBulkUsed)} {entry.batch?.bulkUnit || 'Ltr'}
                </p>
              )}
            </div>
          </div>

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">End Product</th>
                  <th className="px-3 py-2.5 text-center">Pack Size</th>
                  <th className="px-3 py-2.5 text-center">Bottles / Box</th>
                  <th className="px-3 py-2.5 text-center">Boxes</th>
                  <th className="px-3 py-2.5 text-center">Loose</th>
                  <th className="px-3 py-2.5 text-center">Total Bottles</th>
                  <th className="px-3 py-2.5 text-right">Bulk Used</th>
                  <th className="px-3 py-2.5 text-right">Stock Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {(entry.items || []).map((item: any, idx: number) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-bold text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-bold text-gray-900">{item.product?.name}</td>
                    <td className="px-3 py-2.5 text-center font-semibold">
                      {Number(item.packSize)} {item.packUnit}
                    </td>
                    <td className="px-3 py-2.5 text-center">{item.bottlesPerBox}</td>
                    <td className="px-3 py-2.5 text-center font-bold text-amber-700">{item.boxesCount}</td>
                    <td className="px-3 py-2.5 text-center text-gray-600">{item.looseBottles}</td>
                    <td className="px-3 py-2.5 text-center font-black text-emerald-700">{item.totalBottles}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-blue-700">
                      {Number(item.bulkUsed)} {entry.batch?.bulkUnit || 'Ltr'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-black text-gray-900">
                      +{Number(item.stockQtyAdded)} {item.product?.unit?.shortCode || 'Pcs'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {Number(entry.totalPackagingCost || 0) > 0 && (
            <div className="bg-slate-50 border border-gray-200 rounded-lg p-4">
              <h4 className="text-xs font-bold text-gray-700 uppercase mb-2.5 flex items-center gap-1.5">
                <Box size={14} className="text-amber-600" /> Packing Raw Materials Deducted
              </h4>
              <div className="space-y-2">
                {(entry.items || []).map((item: any) => (
                  <div key={item.id} className="bg-white border border-gray-200 rounded p-2.5 text-xs">
                    <p className="font-bold text-gray-800 mb-1.5">{item.product?.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {(item.materialsUsed || []).length === 0 ? (
                        <span className="text-gray-400 italic">None</span>
                      ) : (
                        item.materialsUsed.map((m: any) => (
                          <span key={m.id} className="bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1 rounded font-semibold">
                            [{m.materialRole}] {m.rawMaterial?.name}: <b>{Number(m.quantityUsed)}</b> ({formatCurrency(Number(m.cost || 0))})
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-200 flex justify-between text-xs font-bold">
                <span className="text-gray-600">{entry.notes ? `Notes: ${entry.notes}` : ''}</span>
                <span className="text-gray-900">Total Packing Cost: {formatCurrency(Number(entry.totalPackagingCost || 0))}</span>
              </div>
            </div>
          )}
        </div>

        <div className="bg-gray-50 border-t border-gray-200 px-6 py-3 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold py-2 px-5 rounded-lg text-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default PackagingViewModal;
