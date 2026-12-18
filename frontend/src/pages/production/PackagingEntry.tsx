import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PackageCheck, PlusCircle, Trash2, CheckCircle, RotateCcw, Eye, Search,
  Box, ArrowLeft, AlertTriangle, Layers, Plus, ChevronDown, ChevronUp
} from 'lucide-react';
import api from '../../services/api';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmationModal from '../../components/DeleteConfirmationModal';
import LeaveConfirmModal from '../../components/LeaveConfirmModal';
import PackagingViewModal from './PackagingViewModal';
import { PACK_UNITS, convertToBatchUnit, parsePackFromProductName } from '../../utils/packagingUnits';

interface PackingMaterialRow {
  rawMaterialId: number;
  materialRole: string;
  basis: 'PER_BOTTLE' | 'PER_BOX';
  qtyPerBasis: number;
  quantityUsed: string;
  manuallyEdited?: boolean;
}

interface PackagingRow {
  productId: number;
  packType: 'UNIT' | 'COMBO';
  packSize: string;
  packUnit: string;
  bulkPerUnit: string;
  bottlesPerBox: string;
  boxesCount: string;
  looseBottles: string;
  totalBottles: string;
  bulkUsed: string;
  stockCountMode: 'BOTTLES' | 'BOXES';
  saveAsProductDefault: boolean;
  showMaterials: boolean;
  materialsUsed: PackingMaterialRow[];
}

const createEmptyRow = (): PackagingRow => ({
  productId: 0,
  packType: 'UNIT',
  packSize: '',
  packUnit: 'ML',
  bulkPerUnit: '0',
  bottlesPerBox: '5',
  boxesCount: '',
  looseBottles: '0',
  totalBottles: '',
  bulkUsed: '0',
  stockCountMode: 'BOTTLES',
  saveAsProductDefault: false,
  showMaterials: false,
  materialsUsed: [
    { rawMaterialId: 0, materialRole: 'BOTTLE', basis: 'PER_BOTTLE', qtyPerBasis: 1, quantityUsed: '0' },
    { rawMaterialId: 0, materialRole: 'BOX', basis: 'PER_BOX', qtyPerBasis: 1, quantityUsed: '0' },
  ],
});

const PackagingEntry = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'entry' | 'history'>('entry');
  const [packageNo, setPackageNo] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [standaloneMode, setStandaloneMode] = useState(false);
  const [batchId, setBatchId] = useState<number>(0);
  const [wastageQty, setWastageQty] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<PackagingRow[]>([createEmptyRow()]);

  const [searchTerm, setSearchTerm] = useState('');
  const [viewingEntry, setViewingEntry] = useState<any>(null);
  const [itemToDelete, setItemToDelete] = useState<any>(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const { data: readyBatches = [] } = useQuery({
    queryKey: ['readyToPackBatches'],
    queryFn: async () => (await api.get('/production/batches?readyToPack=true')).data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => (await api.get('/products')).data,
  });

  const { data: rawMaterials = [] } = useQuery({
    queryKey: ['rawMaterials'],
    queryFn: async () => (await api.get('/raw-materials')).data,
  });

  const { data: packagingEntries = [], isLoading: historyLoading } = useQuery({
    queryKey: ['packagingEntries'],
    queryFn: async () => (await api.get('/packaging')).data,
  });

  const { data: nextCodeData } = useQuery({
    queryKey: ['nextPackageCode'],
    queryFn: async () => (await api.get('/packaging/next-code')).data,
  });

  useEffect(() => {
    if (nextCodeData?.packageNo && !packageNo) {
      setPackageNo(nextCodeData.packageNo);
    }
  }, [nextCodeData, packageNo]);

  useEffect(() => {
    const paramBatchId = Number(searchParams.get('batchId') || '0');
    if (paramBatchId > 0 && readyBatches.length > 0 && batchId === 0) {
      const exists = readyBatches.find((b: any) => b.id === paramBatchId);
      if (exists) {
        setBatchId(paramBatchId);
        setStandaloneMode(false);
      }
    }
  }, [searchParams, readyBatches, batchId]);

  const selectedBatch = useMemo(
    () => readyBatches.find((b: any) => b.id === Number(batchId)) || null,
    [readyBatches, batchId],
  );
  const batchUnit = selectedBatch?.bulkUnit || 'Ltr';

  const packableProducts = useMemo(() => {
    const nonMfg = products.filter((p: any) => !p.isManufacturingProduct);
    return nonMfg.length > 0 ? nonMfg : products;
  }, [products]);

  const suggestedProducts = useMemo(() => {
    if (!selectedBatch) return [];
    const hint = (selectedBatch.bulkProductName || '').toLowerCase().split(/[\s(]+/)[0];
    if (!hint) return [];
    return packableProducts.filter((p: any) => p.name?.toLowerCase().includes(hint)).slice(0, 8);
  }, [selectedBatch, packableProducts]);

  const syncMaterialQuantities = (row: PackagingRow): PackagingRow => {
    const totalBottles = parseInt(row.totalBottles || '0', 10) || 0;
    const boxes = parseInt(row.boxesCount || '0', 10) || 0;
    const updatedMats = row.materialsUsed.map(m => {
      if (m.manuallyEdited) return m;
      const baseQty = m.basis === 'PER_BOX' ? boxes : totalBottles;
      return {
        ...m,
        quantityUsed: String(Number((baseQty * (m.qtyPerBasis || 1)).toFixed(3))),
      };
    });
    return { ...row, materialsUsed: updatedMats };
  };

  const buildRowForProduct = (baseRow: PackagingRow, productId: number): PackagingRow => {
    const prod = products.find((p: any) => p.id === productId);
    if (!prod) return createEmptyRow();

    const parsed = parsePackFromProductName(prod.name);
    const packSizeNum = prod.packSize ? Number(prod.packSize) : Number(parsed.packSize || 0);
    const packUnit = prod.packUnit || parsed.packUnit || 'ML';
    const bottlesPerBox = prod.bottlesPerBox ? Number(prod.bottlesPerBox) : 5;
    const bulkPerUnit = convertToBatchUnit(packSizeNum, packUnit, batchUnit);
    const isCombo = prod.name?.toLowerCase().includes('combo');

    let materials: PackingMaterialRow[] = [];
    if (prod.packagingMaterials?.length > 0) {
      materials = prod.packagingMaterials.map((pm: any) => ({
        rawMaterialId: pm.rawMaterialId,
        materialRole: pm.materialRole || 'BOTTLE',
        basis: pm.basis === 'PER_BOX' ? 'PER_BOX' : 'PER_BOTTLE',
        qtyPerBasis: Number(pm.quantity || 1),
        quantityUsed: '0',
      }));
    } else {
      materials = [
        { rawMaterialId: 0, materialRole: 'BOTTLE', basis: 'PER_BOTTLE', qtyPerBasis: 1, quantityUsed: '0' },
        { rawMaterialId: 0, materialRole: 'BOX', basis: 'PER_BOX', qtyPerBasis: 1, quantityUsed: '0' },
      ];
    }

    const boxes = parseInt(baseRow.boxesCount || '0', 10) || 0;
    const loose = parseInt(baseRow.looseBottles || '0', 10) || 0;
    const totalBottles = boxes * bottlesPerBox + loose;
    const bulkUsed = Number((totalBottles * bulkPerUnit).toFixed(4));

    return syncMaterialQuantities({
      ...baseRow,
      productId,
      packType: isCombo ? 'COMBO' : 'UNIT',
      packSize: packSizeNum > 0 ? String(packSizeNum) : '',
      packUnit,
      bulkPerUnit: String(bulkPerUnit),
      bottlesPerBox: String(bottlesPerBox),
      totalBottles: totalBottles > 0 ? String(totalBottles) : '',
      bulkUsed: String(bulkUsed),
      stockCountMode: prod.stockCountMode === 'BOXES' ? 'BOXES' : 'BOTTLES',
      saveAsProductDefault: false,
      showMaterials: prod.packagingMaterials?.length > 0,
      materialsUsed: materials,
    });
  };

  const applyProductToRow = (index: number, productId: number) => {
    setRows(prev => prev.map((r, i) => (i === index ? buildRowForProduct(r, productId) : r)));
  };

  useEffect(() => {
    setRows(prev =>
      prev.map(r => {
        if (!r.productId || !r.packSize) return r;
        const bpu = convertToBatchUnit(parseFloat(r.packSize || '0'), r.packUnit, batchUnit);
        const totalB = parseInt(r.totalBottles || '0', 10) || 0;
        return {
          ...r,
          bulkPerUnit: String(bpu),
          bulkUsed: String(Number((totalB * bpu).toFixed(4))),
        };
      }),
    );
  }, [batchUnit]);

  const updateRowPackSpec = (
    index: number,
    field: 'packSize' | 'packUnit' | 'bottlesPerBox' | 'bulkPerUnit',
    value: string,
  ) => {
    const next = [...rows];
    const row = { ...next[index], [field]: value };

    if (field === 'packSize' || field === 'packUnit') {
      const bpu = convertToBatchUnit(parseFloat(row.packSize || '0'), row.packUnit, batchUnit);
      row.bulkPerUnit = String(bpu);
    }

    const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);
    const totalBottles = parseInt(row.totalBottles || '0', 10) || 0;

    if (field === 'bottlesPerBox' && totalBottles > 0) {
      row.boxesCount = String(Math.floor(totalBottles / bpb));
      row.looseBottles = String(totalBottles % bpb);
    }

    const bpu = parseFloat(row.bulkPerUnit || '0') || 0;
    row.bulkUsed = String(Number((totalBottles * bpu).toFixed(4)));
    next[index] = syncMaterialQuantities(row);
    setRows(next);
  };

  const updateRowFromBoxesOrLoose = (index: number, field: 'boxesCount' | 'looseBottles', value: string) => {
    const next = [...rows];
    const row = { ...next[index], [field]: value };
    const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);
    const boxes = Math.max(0, parseInt(row.boxesCount || '0', 10) || 0);
    const loose = Math.max(0, parseInt(row.looseBottles || '0', 10) || 0);
    const totalBottles = boxes * bpb + loose;
    const bpu = parseFloat(row.bulkPerUnit || '0') || 0;

    row.totalBottles = totalBottles > 0 ? String(totalBottles) : '';
    row.bulkUsed = String(Number((totalBottles * bpu).toFixed(4)));
    next[index] = syncMaterialQuantities(row);
    setRows(next);
  };

  const updateRowFromTotalBottles = (index: number, value: string) => {
    const next = [...rows];
    const row = { ...next[index], totalBottles: value };
    const total = Math.max(0, parseInt(value || '0', 10) || 0);
    const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);
    const boxes = Math.floor(total / bpb);
    const loose = total % bpb;
    const bpu = parseFloat(row.bulkPerUnit || '0') || 0;

    row.boxesCount = String(boxes);
    row.looseBottles = String(loose);
    row.bulkUsed = String(Number((total * bpu).toFixed(4)));
    next[index] = syncMaterialQuantities(row);
    setRows(next);
  };

  const updateRowFromBulkQty = (index: number, targetBulkStr: string) => {
    const next = [...rows];
    const row = { ...next[index] };
    const targetBulk = Math.max(0, parseFloat(targetBulkStr || '0') || 0);
    const bpu = parseFloat(row.bulkPerUnit || '0') || 0;
    const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);

    if (bpu > 0) {
      const totalBottles = Math.floor((targetBulk + 0.00001) / bpu);
      row.totalBottles = totalBottles > 0 ? String(totalBottles) : '';
      row.boxesCount = String(Math.floor(totalBottles / bpb));
      row.looseBottles = String(totalBottles % bpb);
      row.bulkUsed = String(Number((totalBottles * bpu).toFixed(4)));
    } else {
      row.bulkUsed = targetBulkStr;
    }

    next[index] = syncMaterialQuantities(row);
    setRows(next);
  };

  const updateRowField = (index: number, patch: Partial<PackagingRow>) => {
    const next = [...rows];
    next[index] = { ...next[index], ...patch };
    setRows(next);
  };

  const addMaterialRow = (rowIndex: number) => {
    const next = [...rows];
    next[rowIndex] = {
      ...next[rowIndex],
      showMaterials: true,
      materialsUsed: [
        ...next[rowIndex].materialsUsed,
        { rawMaterialId: 0, materialRole: 'OTHER', basis: 'PER_BOTTLE', qtyPerBasis: 1, quantityUsed: '0' },
      ],
    };
    setRows(next);
  };

  const updateMaterialRow = (rowIndex: number, matIndex: number, patch: Partial<PackingMaterialRow>) => {
    const next = [...rows];
    const mats = [...next[rowIndex].materialsUsed];
    mats[matIndex] = { ...mats[matIndex], ...patch };
    next[rowIndex] = syncMaterialQuantities({ ...next[rowIndex], materialsUsed: mats });
    setRows(next);
  };

  const removeMaterialRow = (rowIndex: number, matIndex: number) => {
    const next = [...rows];
    next[rowIndex] = {
      ...next[rowIndex],
      materialsUsed: next[rowIndex].materialsUsed.filter((_, i) => i !== matIndex),
    };
    setRows(next);
  };

  const totalBulkAlloc = rows.reduce((s, r) => s + (parseFloat(r.bulkUsed || '0') || 0), 0);
  const totalBottlesAll = rows.reduce((s, r) => s + (parseInt(r.totalBottles || '0', 10) || 0), 0);
  const totalBoxesAll = rows.reduce((s, r) => s + (parseInt(r.boxesCount || '0', 10) || 0), 0);
  const wastageNum = parseFloat(wastageQty || '0') || 0;
  const availableBatchQty = selectedBatch ? Number(selectedBatch.remainingQty || 0) : 0;
  const remainingAfterPack = Math.max(0, Number((availableBatchQty - totalBulkAlloc - wastageNum).toFixed(4)));
  const overBatchLimit = !standaloneMode && selectedBatch && totalBulkAlloc + wastageNum > availableBatchQty + 0.001;
  const allocPct = availableBatchQty > 0 ? Math.min(100, Math.round(((totalBulkAlloc + wastageNum) / availableBatchQty) * 100)) : 0;

  const handleReset = () => {
    setPackageNo(nextCodeData?.packageNo || '');
    setDate(new Date().toISOString().split('T')[0]);
    setWastageQty('');
    setNotes('');
    setRows([createEmptyRow()]);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payloadItems = rows
        .filter(r => r.productId > 0 && (parseInt(r.totalBottles || '0', 10) || 0) > 0)
        .map(r => {
          const boxesCount = parseInt(r.boxesCount || '0', 10) || 0;
          const totalBottles = parseInt(r.totalBottles || '0', 10) || 0;
          return {
            productId: r.productId,
            packSize: parseFloat(r.packSize || '0') || 0,
            packUnit: r.packUnit,
            bulkPerUnit: parseFloat(r.bulkPerUnit || '0') || 0,
            bottlesPerBox: Math.max(1, parseInt(r.bottlesPerBox || '1', 10) || 1),
            boxesCount,
            looseBottles: parseInt(r.looseBottles || '0', 10) || 0,
            totalBottles,
            bulkUsed: parseFloat(r.bulkUsed || '0') || 0,
            stockQtyAdded: r.stockCountMode === 'BOXES' ? boxesCount : totalBottles,
            saveAsProductDefault: r.saveAsProductDefault,
            materialsUsed: r.materialsUsed
              .filter(m => m.rawMaterialId > 0 && (parseFloat(m.quantityUsed || '0') || 0) > 0)
              .map(m => ({
                rawMaterialId: m.rawMaterialId,
                materialRole: m.materialRole,
                basis: m.basis,
                qtyPerBasis: m.qtyPerBasis,
                quantityUsed: parseFloat(m.quantityUsed || '0') || 0,
              })),
          };
        });

      return api.post('/packaging', {
        packageNo: packageNo.trim() || undefined,
        date,
        batchId: standaloneMode || !batchId ? null : batchId,
        wastageQty: wastageNum,
        notes: notes.trim() || undefined,
        items: payloadItems,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packagingEntries'] });
      queryClient.invalidateQueries({ queryKey: ['nextPackageCode'] });
      queryClient.invalidateQueries({ queryKey: ['readyToPackBatches'] });
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Packaging saved! Product stock updated.');
      handleReset();
      setBatchId(0);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save packaging entry');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/packaging/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packagingEntries'] });
      queryClient.invalidateQueries({ queryKey: ['readyToPackBatches'] });
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Packaging entry reversed & stocks restored');
      setItemToDelete(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to reverse packaging entry');
      setItemToDelete(null);
    },
  });

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!standaloneMode && !batchId) {
      toast.error('Please select a Bulk Production Batch (or switch to Standalone mode).');
      return;
    }
    const validRows = rows.filter(r => r.productId > 0 && (parseInt(r.totalBottles || '0', 10) || 0) > 0);
    if (validRows.length === 0) {
      toast.error('Please add at least one product with bottles / boxes > 0.');
      return;
    }
    if (overBatchLimit) {
      toast.error(`Cannot pack more than available ${availableBatchQty} ${batchUnit}.`);
      return;
    }
    saveMutation.mutate();
  };

  const filteredHistory = packagingEntries.filter((entry: any) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      entry.packageNo?.toLowerCase().includes(q) ||
      entry.batch?.batchNo?.toLowerCase().includes(q) ||
      entry.batch?.bulkProductName?.toLowerCase().includes(q) ||
      entry.items?.some((it: any) => it.product?.name?.toLowerCase().includes(q))
    );
  });

  return (
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col z-10 font-sans overflow-hidden">
      {/* Header */}
      <div className="bg-[#0F172A] text-white px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-500/20 p-1.5 rounded-lg">
            <PackageCheck size={18} className="text-emerald-400" />
          </div>
          <div>
            <h1 className="font-bold text-[14px] uppercase tracking-wider">Bottle & Box Packaging</h1>
            <p className="text-[11px] text-slate-300 hidden sm:block">
              Convert produced bulk liters into bottle sizes & boxes dynamically
            </p>
          </div>
          <div className="flex bg-slate-800 p-0.5 rounded-lg ml-2 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`px-3 py-1 rounded-md transition-colors ${activeTab === 'entry' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'}`}
            >
              Pack Now
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1 rounded-md transition-colors ${activeTab === 'history' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'}`}
            >
              History ({packagingEntries.length})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowLeaveModal(true)}
          className="text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5"
        >
          <ArrowLeft size={15} /> Back
        </button>
      </div>

      {activeTab === 'history' ? (
        <div className="flex-1 overflow-hidden flex flex-col p-3 sm:p-5">
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col flex-1 overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex flex-wrap justify-between items-center gap-2 bg-slate-50">
              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search PKG no, batch, product..."
                  className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded text-xs outline-none focus:border-emerald-500 bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('entry')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1"
              >
                <PlusCircle size={14} /> New Packaging Entry
              </button>
            </div>

            <div className="flex-1 overflow-auto p-3 space-y-2.5">
              {historyLoading ? (
                <div className="text-center p-8 text-gray-500">Loading packaging history...</div>
              ) : filteredHistory.length === 0 ? (
                <div className="text-center p-8 text-gray-500">No packaging entries found.</div>
              ) : (
                filteredHistory.map((entry: any) => (
                  <div key={entry.id} className="bg-white border border-gray-200 rounded-xl p-3.5 hover:border-emerald-300 transition-colors">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-emerald-700 text-white text-[11px] font-black px-2 py-0.5 rounded">
                            {entry.packageNo}
                          </span>
                          {entry.batch ? (
                            <span className="bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold px-2 py-0.5 rounded">
                              {entry.batch.batchNo} • {entry.batch.bulkProductName}
                            </span>
                          ) : (
                            <span className="bg-gray-100 text-gray-700 text-[11px] font-bold px-2 py-0.5 rounded">
                              Standalone
                            </span>
                          )}
                          <span className="text-xs text-gray-500 font-semibold">
                            {new Date(entry.date).toLocaleDateString('en-GB')}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(entry.items || []).map((it: any) => (
                            <span key={it.id} className="text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 px-2 py-0.5 rounded font-semibold">
                              {it.product?.name} ({Number(it.packSize)} {it.packUnit}): <b>{it.boxesCount} Box</b>{it.looseBottles > 0 ? ` + ${it.looseBottles} Loose` : ''} = <b>{it.totalBottles} Bottles</b> ({Number(it.bulkUsed)} {entry.batch?.bulkUnit || 'Ltr'})
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right text-xs mr-2">
                          <div className="font-black text-emerald-700">{entry.totalBoxes} Boxes • {entry.totalBottles} Bottles</div>
                          {Number(entry.totalBulkUsed) > 0 && (
                            <div className="text-blue-700 font-bold">{Number(entry.totalBulkUsed)} {entry.batch?.bulkUnit || 'Ltr'} Used</div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewingEntry(entry)}
                          className="p-2 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white rounded-lg"
                          title="View & Print Slip"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(entry)}
                          className="p-2 bg-red-50 text-red-600 border border-red-200 hover:bg-red-600 hover:text-white rounded-lg"
                          title="Reverse Packaging Entry"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4 custom-scrollbar">
          {/* Step 1: Batch & Date */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-xs p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="bg-blue-600 text-white text-[11px] font-black w-5 h-5 rounded-full flex items-center justify-center">1</span>
                <h2 className="font-bold text-sm text-gray-800 uppercase">Select Produced Batch</h2>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={standaloneMode}
                  onChange={e => {
                    setStandaloneMode(e.target.checked);
                    if (e.target.checked) setBatchId(0);
                  }}
                  className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                Pack Without Batch (Standalone)
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {!standaloneMode && (
                <div className="md:col-span-6">
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">Produced Batch (Liters / Kg Ready to Pack) *</label>
                  <SearchableSelect
                    value={batchId}
                    onChange={val => setBatchId(Number(val))}
                    options={[
                      { label: 'Select a ready production batch...', value: 0 },
                      ...readyBatches.map((b: any) => ({
                        label: `${b.batchNo} — ${b.bulkProductName} (${b.remainingQty} ${b.bulkUnit} available of ${b.producedQty} ${b.bulkUnit})`,
                        value: b.id,
                      })),
                    ]}
                  />
                </div>
              )}
              <div className={standaloneMode ? 'md:col-span-4' : 'md:col-span-2'}>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Packaging No</label>
                <input
                  type="text"
                  value={packageNo}
                  onChange={e => setPackageNo(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs font-bold text-emerald-800 outline-none focus:border-emerald-500"
                />
              </div>
              <div className={standaloneMode ? 'md:col-span-4' : 'md:col-span-2'}>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Date *</label>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <div className={standaloneMode ? 'md:col-span-4' : 'md:col-span-2'}>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Filling Wastage ({batchUnit})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={wastageQty}
                  onChange={e => setWastageQty(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs text-right font-bold text-orange-700 outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {!standaloneMode && readyBatches.length === 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>No bulk batches waiting to be packaged. Create a <b>Bulk Production Batch</b> (e.g. 3000 Liters) first, or check Standalone above.</span>
                <button
                  type="button"
                  onClick={() => navigate('/production')}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 rounded font-bold"
                >
                  Go to Production Entry →
                </button>
              </div>
            )}

            {/* Live Batch Balance Meter */}
            {selectedBatch && (
              <div className={`rounded-xl p-3.5 border ${overBatchLimit ? 'bg-red-50 border-red-300' : 'bg-blue-50/70 border-blue-200'}`}>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-2">
                  <div>
                    <span className="text-gray-500 font-bold uppercase text-[10px]">Batch</span>
                    <div className="font-black text-blue-900 text-sm">{selectedBatch.batchNo} • {selectedBatch.bulkProductName}</div>
                  </div>
                  <div>
                    <span className="text-gray-500 font-bold uppercase text-[10px]">Available to Pack</span>
                    <div className="font-black text-blue-700 text-sm">{availableBatchQty} {batchUnit}</div>
                  </div>
                  <div>
                    <span className="text-gray-500 font-bold uppercase text-[10px]">Packing Now</span>
                    <div className={`font-black text-sm ${overBatchLimit ? 'text-red-600' : 'text-emerald-700'}`}>
                      {Number(totalBulkAlloc.toFixed(3))} {batchUnit}
                    </div>
                  </div>
                  <div>
                    <span className="text-gray-500 font-bold uppercase text-[10px]">Remaining Balance</span>
                    <div className="font-black text-amber-700 text-sm">{remainingAfterPack} {batchUnit}</div>
                  </div>
                </div>
                <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-blue-100">
                  <div
                    className={`h-full transition-all ${overBatchLimit ? 'bg-red-500' : 'bg-emerald-500'}`}
                    style={{ width: `${allocPct}%` }}
                  />
                </div>
                {overBatchLimit && (
                  <p className="text-xs font-bold text-red-600 mt-1.5 flex items-center gap-1">
                    <AlertTriangle size={14} /> Packed quantity exceeds available {availableBatchQty} {batchUnit}!
                  </p>
                )}
              </div>
            )}

            {/* Suggested Products Quick-Pick */}
            {suggestedProducts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold text-gray-500">Quick Select Product:</span>
                {suggestedProducts.map((p: any) => (
                  <button
                    key={p.id}
                    type="button"
                      onClick={() => {
                        setRows(prev => {
                          const emptyIdx = prev.findIndex(r => r.productId === 0);
                          if (emptyIdx >= 0) {
                            return prev.map((r, i) => (i === emptyIdx ? buildRowForProduct(r, p.id) : r));
                          }
                          return [...prev, buildRowForProduct(createEmptyRow(), p.id)];
                        });
                      }}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
                  >
                    + {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Step 2: Bottle Size & Box Allocation Rows */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="bg-emerald-600 text-white text-[11px] font-black w-5 h-5 rounded-full flex items-center justify-center">2</span>
                  <h2 className="font-bold text-sm text-gray-800 uppercase">Pack Into Unit Bottles / Combo Boxes ({rows.length})</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRows([...rows, createEmptyRow()])}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Plus size={14} /> Add Unit / Combo Row
                </button>
            </div>

            {rows.map((row, idx) => {
              const packSizeNum = parseFloat(row.packSize || '0') || 0;
              const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);
              const bpu = parseFloat(row.bulkPerUnit || '0') || 0;
              const bulkPerBox = Number((bpb * bpu).toFixed(4));
              const boxesNum = parseInt(row.boxesCount || '0', 10) || 0;
              const looseNum = parseInt(row.looseBottles || '0', 10) || 0;
              const totalBottlesNum = parseInt(row.totalBottles || '0', 10) || 0;

              return (
                <div key={idx} className="bg-white border border-gray-200 rounded-xl shadow-xs p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-slate-800 text-white text-[11px] font-black px-2 py-0.5 rounded">
                          Pack #{idx + 1}
                        </span>
                        <div className="inline-flex rounded-md border border-gray-200 bg-gray-100 p-0.5 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => updateRowField(idx, { packType: 'UNIT' })}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              row.packType === 'UNIT' ? 'bg-blue-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            Unit / Bottle
                          </button>
                          <button
                            type="button"
                            onClick={() => updateRowField(idx, { packType: 'COMBO' })}
                            className={`px-2 py-0.5 rounded transition-colors ${
                              row.packType === 'COMBO' ? 'bg-purple-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            Combo Pack
                          </button>
                        </div>
                        {packSizeNum > 0 && (
                          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                            1 {row.packType === 'COMBO' ? 'Combo' : 'Bottle'} = {bpu} {batchUnit} • 1 Box ({bpb} {row.packType === 'COMBO' ? 'Combos' : 'Bottles'}) = {bulkPerBox} {batchUnit}
                          </span>
                        )}
                      </div>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                          className="text-red-500 hover:bg-red-50 px-2 py-1 rounded text-xs font-bold flex items-center gap-1"
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      )}
                    </div>

                    {/* Row 1: Product, Bottle/Combo Size, Units per Box */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {row.packType === 'COMBO' ? 'Combo Finished Product *' : 'Unit / Bottle Finished Product *'}
                        </label>
                        <SearchableSelect
                          value={row.productId}
                          onChange={val => applyProductToRow(idx, Number(val))}
                          options={[
                            { label: row.packType === 'COMBO' ? 'Select combo product...' : 'Select bottle / unit product...', value: 0 },
                            ...packableProducts.map((p: any) => ({ label: `${p.code} - ${p.name}`, value: p.id })),
                          ]}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {row.packType === 'COMBO' ? 'Combo Size *' : 'Bottle Size *'}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.packSize}
                          onChange={e => updateRowPackSpec(idx, 'packSize', e.target.value)}
                          placeholder="250"
                          className="w-full px-2.5 py-2 border border-gray-300 rounded-md text-xs font-black text-right outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">Size Unit</label>
                        <select
                          value={row.packUnit}
                          onChange={e => updateRowPackSpec(idx, 'packUnit', e.target.value)}
                          className="w-full px-2.5 py-2 border border-gray-300 rounded-md text-xs font-bold bg-white outline-none focus:border-blue-500"
                        >
                          {PACK_UNITS.map(u => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                          {row.packType === 'COMBO' ? 'Combos in 1 Box *' : 'Bottles in 1 Box *'}
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={row.bottlesPerBox}
                          onChange={e => updateRowPackSpec(idx, 'bottlesPerBox', e.target.value)}
                          placeholder="5"
                          className="w-full px-2.5 py-2 border-2 border-indigo-300 rounded-md text-xs font-black text-right text-indigo-900 outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    {/* Row 2: Two-way Dynamic Calculator */}
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-bold text-emerald-900 uppercase">
                          Enter Boxes, Total {row.packType === 'COMBO' ? 'Combos' : 'Bottles'}, OR {batchUnit} to Pack (Auto-calculates all!)
                        </span>
                      {selectedBatch && availableBatchQty > 0 && bpu > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const otherUsed = rows.reduce(
                              (s, r, i) => (i === idx ? s : s + (parseFloat(r.bulkUsed || '0') || 0)),
                              0,
                            );
                            const rem = Math.max(0, availableBatchQty - otherUsed - wastageNum);
                            updateRowFromBulkQty(idx, String(rem));
                          }}
                          className="text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded shadow-xs"
                        >
                          Use Remaining ({Math.max(0, Number((availableBatchQty - rows.reduce((s, r, i) => (i === idx ? s : s + (parseFloat(r.bulkUsed || '0') || 0)), 0) - wastageNum).toFixed(2)))} {batchUnit})
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-1">Boxes</label>
                        <input
                          type="number"
                          min="0"
                          value={row.boxesCount}
                          onChange={e => updateRowFromBoxesOrLoose(idx, 'boxesCount', e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 border-2 border-amber-400 bg-white rounded-lg text-sm font-black text-right text-amber-900 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          {row.packType === 'COMBO' ? 'Loose Combos' : 'Loose Bottles'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={row.looseBottles}
                          onChange={e => updateRowFromBoxesOrLoose(idx, 'looseBottles', e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm font-bold text-right text-gray-800 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                          {row.packType === 'COMBO' ? 'Total Combos' : 'Total Bottles'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={row.totalBottles}
                          onChange={e => updateRowFromTotalBottles(idx, e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 border-2 border-emerald-500 bg-white rounded-lg text-sm font-black text-right text-emerald-900 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-blue-900 mb-1">
                          Liquid / Bulk Used ({batchUnit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.bulkUsed}
                          onChange={e => updateRowFromBulkQty(idx, e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 border-2 border-blue-400 bg-white rounded-lg text-sm font-black text-right text-blue-900 outline-none"
                        />
                      </div>
                    </div>

                      {totalBottlesNum > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-emerald-900">
                            {boxesNum} Box{boxesNum === 1 ? '' : 'es'} × {bpb} {row.packType === 'COMBO' ? 'Combos' : 'Bottles'}
                            {looseNum > 0 ? ` + ${looseNum} Loose` : ''} = <b className="text-emerald-700">{totalBottlesNum} {row.packType === 'COMBO' ? 'Combos' : 'Bottles'}</b> • Uses <b>{row.bulkUsed} {batchUnit}</b>
                          </span>
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1 bg-white border border-emerald-300 rounded-md p-0.5 text-[11px] font-bold">
                              <span className="px-1.5 text-gray-500">Add Stock As:</span>
                              <button
                                type="button"
                                onClick={() => updateRowField(idx, { stockCountMode: 'BOTTLES' })}
                                className={`px-2 py-0.5 rounded ${row.stockCountMode === 'BOTTLES' ? 'bg-emerald-600 text-white' : 'text-gray-700'}`}
                              >
                                {row.packType === 'COMBO' ? 'Combos' : 'Bottles'} (+{totalBottlesNum})
                              </button>
                              <button
                                type="button"
                                onClick={() => updateRowField(idx, { stockCountMode: 'BOXES' })}
                                className={`px-2 py-0.5 rounded ${row.stockCountMode === 'BOXES' ? 'bg-amber-600 text-white' : 'text-gray-700'}`}
                              >
                                Boxes (+{boxesNum})
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Row 3: Collapsible Empty Bottle/Box Stock Deduction (Save default removed for clean master) */}
                    <div className="flex flex-wrap items-center justify-end gap-2 text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => updateRowField(idx, { showMaterials: !row.showMaterials })}
                        className="text-slate-600 hover:text-slate-900 font-bold flex items-center gap-1 text-[11px]"
                      >
                        <Layers size={13} />
                        {row.showMaterials ? 'Hide Packing Materials (Bottles/Boxes Stock)' : 'Deduct Empty Bottles / Boxes Stock (Optional)'}
                        {row.showMaterials ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    </div>

                  {row.showMaterials && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 uppercase">Packing Raw Materials Used</span>
                        <button
                          type="button"
                          onClick={() => addMaterialRow(idx)}
                          className="text-[11px] font-bold text-blue-700 bg-white border border-blue-200 px-2 py-0.5 rounded flex items-center gap-1"
                        >
                          <PlusCircle size={12} /> Add Material
                        </button>
                      </div>
                      {row.materialsUsed.map((mat, mIdx) => (
                        <div key={mIdx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded border border-slate-200">
                          <select
                            value={mat.materialRole}
                            onChange={e => {
                              const role = e.target.value;
                              updateMaterialRow(idx, mIdx, {
                                materialRole: role,
                                basis: role === 'BOX' ? 'PER_BOX' : 'PER_BOTTLE',
                                manuallyEdited: false,
                              });
                            }}
                            className="col-span-3 px-2 py-1.5 border border-gray-300 rounded text-xs font-bold"
                          >
                            <option value="BOTTLE">Bottle</option>
                            <option value="BOX">Box</option>
                            <option value="CAP">Cap</option>
                            <option value="LABEL">Label</option>
                            <option value="OTHER">Other</option>
                          </select>
                          <div className="col-span-5">
                            <SearchableSelect
                              value={mat.rawMaterialId}
                              onChange={val => updateMaterialRow(idx, mIdx, { rawMaterialId: Number(val) })}
                              options={[
                                { label: 'Select bottle / box material...', value: 0 },
                                ...rawMaterials.map((rm: any) => ({
                                  label: `${rm.name} (${rm.currentStock} ${rm.unit?.shortCode || ''})`,
                                  value: rm.id,
                                })),
                              ]}
                            />
                          </div>
                          <div className="col-span-3">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={mat.quantityUsed}
                              onChange={e => updateMaterialRow(idx, mIdx, { quantityUsed: e.target.value, manuallyEdited: true })}
                              placeholder="Qty"
                              className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs font-bold text-right"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeMaterialRow(idx, mIdx)}
                            className="col-span-1 text-red-500 flex justify-center"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Step 3: Notes & Save */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-xs p-4 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Shift / operator remarks..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-slate-100 px-3 py-2 rounded-lg text-xs font-bold text-slate-800 flex items-center gap-3">
                <span><Box size={13} className="inline mr-1 text-amber-600" /> {totalBoxesAll} Boxes</span>
                <span>{totalBottlesAll} Bottles</span>
                <span className="text-blue-700">{Number(totalBulkAlloc.toFixed(3))} {batchUnit}</span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw size={14} /> Reset
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="px-6 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <CheckCircle size={16} />
                {saveMutation.isPending ? 'SAVING...' : 'SAVE PACKAGING'}
              </button>
            </div>
          </div>
        </form>
      )}

      <PackagingViewModal
        isOpen={!!viewingEntry}
        onClose={() => setViewingEntry(null)}
        entry={viewingEntry}
      />

      <DeleteConfirmationModal
        isOpen={!!itemToDelete}
        itemName={itemToDelete ? `${itemToDelete.packageNo} (${itemToDelete.totalBottles} Bottles)` : ''}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
        onCancel={() => setItemToDelete(null)}
      />

      <LeaveConfirmModal
        isOpen={showLeaveModal}
        onConfirm={() => navigate('/production')}
        onClose={() => setShowLeaveModal(false)}
      />
    </div>
  );
};

export default PackagingEntry;
