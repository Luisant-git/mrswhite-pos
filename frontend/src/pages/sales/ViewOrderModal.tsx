import { X, ArrowRightLeft, FileText } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';

interface ViewOrderModalProps {
  order: any;
  onClose: () => void;
  onConvertToSale?: (orderId: number) => void;
  onConvertToEstimation?: (orderId: number) => void;
}

const ViewOrderModal = ({
  order,
  onClose,
  onConvertToSale,
  onConvertToEstimation,
}: ViewOrderModalProps) => {
  const { formatCurrency } = useSettings();
  if (!order) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-[#0B355B] text-white px-5 py-3.5 flex justify-between items-center">
          <div>
            <h3 className="font-bold text-base">Order Details — {order.orderNo}</h3>
            <p className="text-xs text-blue-200">
              {new Date(order.createdAt || order.date).toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/15"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-sm">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
            <div>
              <div className="text-[11px] text-gray-500 font-semibold">Customer</div>
              <div className="font-bold text-black">{order.customer?.name || 'Cash Customer'}</div>
              {order.customer?.phone && (
                <div className="text-xs text-gray-500">{order.customer.phone}</div>
              )}
            </div>
            <div>
              <div className="text-[11px] text-gray-500 font-semibold">Order Type</div>
              <div className="font-bold text-black">{order.orderType}</div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 font-semibold">Payment Mode</div>
              <div className="font-bold text-black">{order.paymentMode?.name || 'Cash'}</div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 font-semibold">Taken By</div>
              <div className="font-bold text-black">{order.user?.name || 'Mobile User'}</div>
            </div>
          </div>

          {order.notes && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
              <span className="font-bold">Notes:</span> {order.notes}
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
              {(order.items || []).map((item: any, idx: number) => (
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
                <span className="font-semibold">{formatCurrency(Number(order.subtotal || 0))}</span>
              </div>
              {Number(order.tax || 0) > 0 && (
                <div className="text-xs text-gray-600 flex justify-between gap-6">
                  <span>Tax / GST:</span>
                  <span className="font-semibold">{formatCurrency(Number(order.tax || 0))}</span>
                </div>
              )}
              <div className="text-sm font-bold text-[#0B355B] flex justify-between gap-6 border-t pt-1">
                <span>Total:</span>
                <span>{formatCurrency(Number(order.grandTotal || 0))}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t flex flex-wrap justify-end gap-2">
          {order.status !== 'Converted' && (
            <>
              {onConvertToSale && (
                <button
                  type="button"
                  onClick={() => onConvertToSale(order.id)}
                  className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5"
                >
                  <ArrowRightLeft size={14} /> Convert to Sale
                </button>
              )}
              {onConvertToEstimation && (
                <button
                  type="button"
                  onClick={() => onConvertToEstimation(order.id)}
                  className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5"
                >
                  <FileText size={14} /> Convert to Estimation
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg font-bold text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ViewOrderModal;

