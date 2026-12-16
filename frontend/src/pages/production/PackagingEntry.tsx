import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PackageCheck, PlusCircle, Trash2, CheckCircle, RotateCcw, Eye, Search,
  Box, ArrowLeft, AlertTriangle, Sparkles, Layers, Plus
} from 'lucide-react';
import api from '../../services/api';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmationModal from '../../components/DeleteConfirmationModal';
import LeaveConfirmModal from '../../components/LeaveConfirmModal';
import PackagingViewModal from './PackagingViewModal';
import { PACK_UNITS, convertToBatchUnit, parsePackFromProductName } from '../../utils/packagingUnits';
import { useSettings } from '../../contexts/SettingsContext';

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
  materialsUsed: PackingMaterialRow[];
}

const createEmptyRow = (): PackagingRow => ({
  productId: 0,
  packSize: '',
  packUnit: 'ML',
  bulkPerUnit: '0',
  bottlesPerBox: '20',
  boxesCount: '',
  looseBottles: '0',
  totalBottles: '',
  bulkUsed: '0',
  stockCountMode: 'BOTTLES',
  saveAsProductDefault: false,
  materialsUsed: [
    { rawMaterialId: 0, materialRole: 'BOTTLE', basis: 'PER_BOTTLE', qtyPerBasis: 1, quantityUsed: '0' },
    { rawMaterialId: 0, materialRole: 'BOX', basis: 'PER_BOX', qtyPerBasis: 1, quantityUsed: '0' },
  ],
});

const PackagingEntry = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { formatCurrency } = useSettings();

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

  // Sort bottle/box/cap/label materials first for packaging dropdowns
  const sortedPackingMaterials = useMemo(() => {
    const order: Record<string, number> = { BOTTLE: 0, BOX: 1, CAP: 2, LABEL: 3, OTHER: 4, CHEMICAL: 5 };
    return [...rawMaterials].sort(
      (a: any, b: any) => (order[a.materialType || 'OTHER'] ?? 4) - (order[b.materialType || 'OTHER'] ?? 4),
    );
  }, [rawMaterials]);

  // Suggest linked or matching products for the selected batch
  const suggestedProducts = useMemo(() => {
    if (!selectedBatch) return [];
    if (selectedBatch.formula?.products?.length) {
      return selectedBatch.formula.products;
    }
    const hint = (selectedBatch.bulkProductName || '').toLowerCase().split(/[\s(]+/)[0];
    if (!hint) return [];
    return products.filter((p: any) => p.name?.toLowerCase().includes(hint)).slice(0, 8);
  }, [selectedBatch, products]);

  // Sync material quantities automatically when boxes or bottles change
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

  const applyProductToRow = (index: number, productId: number) => {
    const prod = products.find((p: any) => p.id === productId);
    const next = [...rows];
    if (!prod) {
      next[index] = createEmptyRow();
      setRows(next);
      return;
    }

    const parsed = parsePackFromProductName(prod.name);
    const packSizeNum = prod.packSize ? Number(prod.packSize) : Number(parsed.packSize || 0);
    const packUnit = prod.packUnit || parsed.packUnit || 'ML';
    const bottlesPerBox = prod.bottlesPerBox ? Number(prod.bottlesPerBox) : 20;
    const bulkPerUnit = convertToBatchUnit(packSizeNum, packUnit, batchUnit);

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
      // Helpful smart match by size text (e.g. "250") in Raw Materials of type BOTTLE / BOX
      const sizeStr = packSizeNum > 0 ? String(packSizeNum) : '';
      const bottleMatch = sizeStr
        ? rawMaterials.find(
            (r: any) =>
              r.materialType === 'BOTTLE' && r.name?.toLowerCase().includes(sizeStr.toLowerCase()),
          )
        : null;
      const boxMatch = sizeStr
        ? rawMaterials.find(
            (r: any) =>
              r.materialType === 'BOX' && r.name?.toLowerCase().includes(sizeStr.toLowerCase()),
          )
        : null;

      materials = [
        {
          rawMaterialId: bottleMatch?.id || 0,
          materialRole: 'BOTTLE',
          basis: 'PER_BOTTLE',
          qtyPerBasis: 1,
          quantityUsed: '0',
        },
        {
          rawMaterialId: boxMatch?.id || 0,
          materialRole: 'BOX',
          basis: 'PER_BOX',
          qtyPerBasis: 1,
          quantityUsed: '0',
        },
      ];
    }

    const boxes = parseInt(next[index].boxesCount || '0', 10) || 0;
    const loose = parseInt(next[index].looseBottles || '0', 10) || 0;
    const totalBottles = boxes * bottlesPerBox + loose;
    const bulkUsed = Number((totalBottles * bulkPerUnit).toFixed(4));

    next[index] = syncMaterialQuantities({
      ...next[index],
      productId,
      packSize: packSizeNum > 0 ? String(packSizeNum) : '',
      packUnit,
      bulkPerUnit: String(bulkPerUnit),
      bottlesPerBox: String(bottlesPerBox),
      totalBottles: totalBottles > 0 ? String(totalBottles) : '',
      bulkUsed: String(bulkUsed),
      stockCountMode: prod.stockCountMode === 'BOXES' ? 'BOXES' : 'BOTTLES',
      saveAsProductDefault: !prod.packSize && (!prod.packagingMaterials || prod.packagingMaterials.length === 0),
      materialsUsed: materials,
    });
    setRows(next);
  };

  // Recalculate bulkPerUnit & bulkUsed when batch changes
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

  const updateRowPackSpec = (index: number, field: 'packSize' | 'packUnit' | 'bottlesPerBox' | 'bulkPerUnit', value: string) => {
    const next = [...rows];
    const row = { ...next[index], [field]: value };

    if (field === 'packSize' || field === 'packUnit') {
      const bpu = convertToBatchUnit(parseFloat(row.packSize || '0'), row.packUnit, batchUnit);
      row.bulkPerUnit = String(bpu);
    }

    const bpb = Math.max(1, parseInt(row.bottlesPerBox || '1', 10) || 1);
    const boxes = parseInt(row.boxesCount || '0', 10) || 0;
    const loose = parseInt(row.looseBottles || '0', 10) || 0;

    let totalBottles = parseInt(row.totalBottles || '0', 10) || 0;
    if (field === 'bottlesPerBox' && boxes > 0) {
      totalBottles = boxes * bpb + loose;
      row.totalBottles = String(totalBottles);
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
      const boxes = Math.floor(totalBottles / bpb);
      const loose = totalBottles % bpb;
      row.totalBottles = totalBottles > 0 ? String(totalBottles) : '';
      row.boxesCount = String(boxes);
      row.looseBottles = String(loose);
      row.bulkUsed = String(Number((totalBottles * bpu).toFixed(4)));
    } else {
      row.bulkUsed = targetBulkStr;
    }

    next[index] = syncMaterialQuantities(row);
    setRows(next);
  };

  const fillRemainingIntoRow = (index: number) => {
    if (!selectedBatch) return;
    const otherBulk = rows.reduce((s, r, i) => (i === index ? s : s + (parseFloat(r.bulkUsed || '0') || 0)), 0);
    const availableForRow = Math.max(
      0,
      Number(selectedBatch.remainingQty || 0) - otherBulk - (parseFloat(wastageQty || '0') || 0),
    );
    updateRowFromBulkQty(index, String(availableForRow));
  };

  const updateMaterialRow = (rowIdx: number, matIdx: number, field: keyof PackingMaterialRow, val: any) => {
    const next = [...rows];
    const mats = [...next[rowIdx].materialsUsed];
    const updatedMat = { ...mats[matIdx], [field]: val };
    if (field === 'quantityUsed') {
      updatedMat.manuallyEdited = true;
    }
    if (field === 'basis' || field === 'qtyPerBasis') {
      updatedMat.manuallyEdited = false;
    }
    mats[matIdx] = updatedMat;
    next[rowIdx] = syncMaterialQuantities({ ...next[rowIdx], materialsUsed: mats });
    setRows(next);
  };

  const addMaterialToRow = (rowIdx: number) => {
    const next = [...rows];
    next[rowIdx] = {
      ...next[rowIdx],
      materialsUsed: [
        ...next[rowIdx].materialsUsed,
        { rawMaterialId: 0, materialRole: 'OTHER', basis: 'PER_BOTTLE', qtyPerBasis: 1, quantityUsed: '0' },
      ],
    };
    setRows(next);
  };

  const removeMaterialFromRow = (rowIdx: number, matIdx: number) => {
    const next = [...rows];
    next[rowIdx] = {
      ...next[rowIdx],
      materialsUsed: next[rowIdx].materialsUsed.filter((_, i) => i !== matIdx),
    };
    setRows(next);
  };

  const addPackagingRow = (prefillProductId?: number) => {
    if (prefillProductId) {
      const idx = rows.length === 1 && rows[0].productId === 0 ? 0 : rows.length;
      if (idx === 0) {
        applyProductToRow(0, prefillProductId);
      } else {
        setRows(prev => [...prev, createEmptyRow()]);
        setTimeout(() => applyProductToRow(idx, prefillProductId), 10);
      }
      return;
    }
    setRows([...rows, createEmptyRow()]);
  };

  const removePackagingRow = (idx: number) => {
    if (rows.length === 1) {
      setRows([createEmptyRow()]);
      return;
    }
    setRows(rows.filter((_, i) => i !== idx));
  };

  const handleClear = () => {
    setPackageNo(nextCodeData?.packageNo || '');
    setDate(new Date().toISOString().split('T')[0]);
    setWastageQty('');
    setNotes('');
    setRows([createEmptyRow()]);
  };

  // Live Summary Calculations
  const totalBulkAllocating = rows.reduce((s, r) => s + (parseFloat(r.bulkUsed || '0') || 0), 0);
  const totalBottlesAllocating = rows.reduce((s, r) => s + (parseInt(r.totalBottles || '0', 10) || 0), 0);
  const totalBoxesAllocating = rows.reduce((s, r) => s + (parseInt(r.boxesCount || '0', 10) || 0), 0);
  const wastageNum = parseFloat(wastageQty || '0') || 0;
  const remainingAfterSave = selectedBatch
    ? Number((Number(selectedBatch.remainingQty || 0) - totalBulkAllocating - wastageNum).toFixed(4))
    : 0;
  const isOverBatch = !!selectedBatch && remainingAfterSave < -0.001;

  // Aggregate raw material requirements across all rows for live stock validation
  const aggregatedMaterialUsage = useMemo(() => {
    const map = new Map<number, number>();
    for (const r of rows) {
      for (const m of r.materialsUsed) {
        const qty = parseFloat(m.quantityUsed || '0') || 0;
        if (m.rawMaterialId > 0 && qty > 0) {
          map.set(m.rawMaterialId, (map.get(m.rawMaterialId) || 0) + qty);
        }
      }
    }
    return map;
  }, [rows]);

  const totalPackingMaterialCost = useMemo(() => {
    let cost = 0;
    for (const [rmId, qty] of aggregatedMaterialUsage.entries()) {
      const rm = rawMaterials.find((r: any) => r.id === rmId);
      cost += qty * Number(rm?.purchaseRate || 0);
    }
    return cost;
  }, [aggregatedMaterialUsage, rawMaterials]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const validRows = rows.filter(r => r.productId > 0 && (parseInt(r.totalBottles || '0', 10) || 0) > 0);
      const payload = {
        packageNo: packageNo.trim() || undefined,
        date,
        batchId: !standaloneMode && batchId > 0 ? batchId : undefined,
        wastageQty: wastageNum,
        notes: notes.trim() || undefined,
        items: validRows.map(r => {
          const totalBottles = parseInt(r.totalBottles || '0', 10) || 0;
          const boxesCount = parseInt(r.boxesCount || '0', 10) || 0;
          return {
            productId: Number(r.productId),
            packSize: parseFloat(r.packSize || '0') || 0,
            packUnit: r.packUnit || 'ML',
            bulkPerUnit: parseFloat(r.bulkPerUnit || '0') || 0,
            bottlesPerBox: Math.max(1, parseInt(r.bottlesPerBox || '1', 10) || 1),
            boxesCount,
            looseBottles: Math.max(0, parseInt(r.looseBottles || '0', 10) || 0),
            totalBottles,
            bulkUsed: parseFloat(r.bulkUsed || '0') || 0,
            stockQtyAdded: r.stockCountMode === 'BOXES' ? boxesCount : totalBottles,
            saveAsProductDefault: r.saveAsProductDefault,
            materialsUsed: r.materialsUsed
              .filter(m => m.rawMaterialId > 0 && parseFloat(m.quantityUsed || '0') > 0)
              .map(m => ({
                rawMaterialId: Number(m.rawMaterialId),
                materialRole: m.materialRole,
                basis: m.basis,
                qtyPerBasis: m.qtyPerBasis,
                quantityUsed: parseFloat(m.quantityUsed),
              })),
          };
        }),
      };
      return api.post('/packaging', payload);
    },
    onSuccess: () => {
      toast.success('Packaging entry saved! Finished product stock updated & bottles/boxes deducted.');
      queryClient.invalidateQueries({ queryKey: ['packagingEntries'] });
      queryClient.invalidateQueries({ queryKey: ['nextPackageCode'] });
      queryClient.invalidateQueries({ queryKey: ['readyToPackBatches'] });
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      handleClear();
      setBatchId(0);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save packaging entry');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/packaging/${id}`),
    onSuccess: () => {
      toast.success('Packaging entry reversed & stocks restored');
      queryClient.invalidateQueries({ queryKey: ['packagingEntries'] });
      queryClient.invalidateQueries({ queryKey: ['readyToPackBatches'] });
      queryClient.invalidateQueries({ queryKey: ['productionBatches'] });
      queryClient.invalidateQueries({ queryKey: ['rawMaterials'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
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
      toast.error('Please select a Production Batch (or switch to Standalone mode).');
      return;
    }
    const validRows = rows.filter(r => r.productId > 0 && (parseInt(r.totalBottles || '0', 10) || 0) > 0);
    if (validRows.length === 0) {
      toast.error('Please add at least one product with bottles/boxes > 0.');
      return;
    }
    if (isOverBatch) {
      toast.error(`Total bulk used exceeds batch remaining balance (${selectedBatch?.remainingQty} ${batchUnit}).`);
      return;
    }
    for (const [rmId, needed] of aggregatedMaterialUsage.entries()) {
      const rm = rawMaterials.find((r: any) => r.id === rmId);
      if (rm && needed > Number(rm.currentStock || 0) + 0.0001) {
        toast.error(`Insufficient stock for "${rm.name}" (Need ${needed}, Available ${rm.currentStock})`);
        return;
      }
    }
    saveMutation.mutate();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F10' && activeTab === 'entry') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Escape') {
        if (!viewingEntry && !itemToDelete && !showLeaveModal) {
          setShowLeaveModal(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const filteredEntries = packagingEntries.filter((entry: any) => {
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
    <div className="absolute inset-0 bg-[#F3F4F6] flex flex-col z-10 font-sans">
      {/* Top Tabs Header */}
      <div className="bg-white border-b border-gray-300 px-3 sm:px-5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-xs">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setActiveTab('entry')}
            className={`px-4 sm:px-5 py-3 text-[12px] sm:text-[13px] font-bold uppercase tracking-wider flex items-center gap-2 transition-colors ${
              activeTab === 'entry'
                ? 'border-b-2 border-emerald-600 text-emerald-700 bg-emerald-50/50'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <PackageCheck size={16} /> Packaging Entry
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 sm:px-5 py-3 text-[12px] sm:text-[13px] font-bold uppercase tracking-wider flex items-center gap-2 transition-colors ${
              activeTab === 'history'
                ? 'border-b-2 border-blue-600 text-blue-700 bg-blue-50/50'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Layers size={16} /> Packaging History ({packagingEntries.length})
          </button>
        </div>

        <div className="flex items-center gap-2 py-1.5">
          <button
            type="button"
            onClick={() => navigate('/production')}
            className="text-xs font-bold text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded flex items-center gap-1.5"
          >
            <ArrowLeft size={13} /> Batches
          </button>
          <button
            type="button"
            onClick={() => navigate('/production/products')}
            className="hidden sm:flex text-xs font-bold text-gray-700 border border-gray-300 bg-white hover:bg-gray-100 px-3 py-1.5 rounded items-center gap-1.5"
          >
            <Box size={13} /> Pack Rules
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="flex-1 overflow-hidden flex flex-col p-3 sm:p-4">
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col flex-1 overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex flex-wrap justify-between items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search PKG no, batch, product..."
                  className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-xs outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('entry')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                <PlusCircle size={14} /> New Packaging Entry
              </button>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#1E293B] text-white font-bold sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Pkg No</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Source Batch</th>
                    <th className="px-3 py-2.5">Packaged Products</th>
                    <th className="px-3 py-2.5 text-center">Bottles</th>
                    <th className="px-3 py-2.5 text-center">Boxes</th>
                    <th className="px-3 py-2.5 text-right">Bulk Used</th>
                    <th className="px-3 py-2.5 text-right">Pack Cost</th>
                    <th className="px-3 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {historyLoading ? (
                    <tr><td colSpan={10} className="p-6 text-center text-gray-500">Loading...</td></tr>
                  ) : filteredEntries.length === 0 ? (
                    <tr><td colSpan={10} className="p-6 text-center text-gray-500">No packaging entries found.</td></tr>
                  ) : (
                    filteredEntries.map((entry: any, idx: number) => (
                      <tr key={entry.id} className="hover:bg-blue-50/50">
                        <td className="px-3 py-2.5 font-bold text-gray-500">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-black text-emerald-700">{entry.packageNo}</td>
                        <td className="px-3 py-2.5 text-gray-600">{new Date(entry.date).toLocaleDateString('en-GB')}</td>
                        <td className="px-3 py-2.5">
                          {entry.batch ? (
                            <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold">
                              {entry.batch.batchNo} ({entry.batch.bulkProductName})
                            </span>
                          ) : (
                            <span className="text-gray-400">Standalone</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1 max-w-xs whitespace-normal">
                            {(entry.items || []).map((it: any) => (
                              <span key={it.id} className="bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-[11px] font-semibold">
                                {it.product?.name} ({it.totalBottles} pcs)
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center font-black text-emerald-700">{entry.totalBottles}</td>
                        <td className="px-3 py-2.5 text-center font-bold text-amber-700">{entry.totalBoxes}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-blue-700">
                          {Number(entry.totalBulkUsed)} {entry.batch?.bulkUnit || 'Ltr'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(Number(entry.totalPackagingCost || 0))}</td>
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingEntry(entry)}
                              className="p-1.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                              title="View / Print Slip"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemToDelete(entry)}
                              className="p-1.5 rounded border border-red-200 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white"
                              title="Reverse Packaging Entry"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Header: Batch Selector & Tank Progress */}
          <div className="bg-white border-b border-gray-200 p-3 sm:p-4 shrink-0 space-y-3 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Packaging No</label>
                <input
                  type="text"
                  value={packageNo}
                  onChange={e => setPackageNo(e.target.value)}
                  placeholder="PKG-0001"
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-[13px] font-bold text-emerald-800 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Packaging Date *</label>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-emerald-500"
                />
              </div>

              <div className="md:col-span-5">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-blue-900">
                    {standaloneMode ? 'Standalone Mode (No Batch Link)' : 'Select Produced Batch *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setStandaloneMode(!standaloneMode);
                      if (!standaloneMode) setBatchId(0);
                    }}
                    className="text-[10px] font-bold text-blue-600 hover:underline"
                  >
                    {standaloneMode ? 'Link to Production Batch' : 'Pack Without Batch'}
                  </button>
                </div>
                {!standaloneMode ? (
                  <SearchableSelect
                    value={batchId}
                    onChange={val => setBatchId(Number(val))}
                    options={[
                      { label: 'Select ready batch (e.g. TC 3000 Ltr)...', value: 0 },
                      ...readyBatches.map((b: any) => ({
                        label: `${b.batchNo} — ${b.bulkProductName} (Avail: ${b.remainingQty} ${b.bulkUnit} / ${b.producedQty} ${b.bulkUnit})`,
                        value: b.id,
                      })),
                    ]}
                  />
                ) : (
                  <div className="px-3 py-1.5 bg-amber-50 border border-amber-200 rounded text-xs font-semibold text-amber-800">
                    Standalone packaging — deducts bottles/boxes and adds to product stock without batch deduction.
                  </div>
                )}
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Remarks / Operator</label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional notes..."
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-[13px] outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Live Batch Tank Bar */}
            {selectedBatch && (
              <div className={`rounded-xl border p-3 ${isOverBatch ? 'bg-red-50 border-red-300' : 'bg-blue-50/70 border-blue-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="bg-blue-700 text-white font-black px-2.5 py-0.5 rounded">{selectedBatch.batchNo}</span>
                    <span className="font-black text-blue-950 text-sm">{selectedBatch.bulkProductName}</span>
                    <span className="text-gray-600">
                      Produced: <b className="text-gray-900">{selectedBatch.producedQty} {batchUnit}</b>
                    </span>
                    <span className="text-gray-600">
                      Already Packed: <b className="text-emerald-700">{selectedBatch.packagedQty} {batchUnit}</b>
                    </span>
                    <span className="text-gray-600">
                      Available: <b className="text-blue-700">{selectedBatch.remainingQty} {batchUnit}</b>
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-black">
                    <span className="text-indigo-700">
                      This Entry: {Number(totalBulkAllocating.toFixed(3))} {batchUnit}
                    </span>
                    <span className={isOverBatch ? 'text-red-600' : 'text-emerald-700'}>
                      Left After Save: {remainingAfterSave} {batchUnit}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-white rounded-full overflow-hidden mt-2 border border-blue-100 flex">
                  <div
                    className="h-full bg-emerald-500"
                    style={{
                      width: `${Math.min(100, (Number(selectedBatch.packagedQty) / Math.max(0.001, Number(selectedBatch.producedQty))) * 100)}%`,
                    }}
                  />
                  <div
                    className={`h-full ${isOverBatch ? 'bg-red-500' : 'bg-blue-500'} transition-all`}
                    style={{
                      width: `${Math.min(100, (totalBulkAllocating / Math.max(0.001, Number(selectedBatch.producedQty))) * 100)}%`,
                    }}
                  />
                </div>

                {/* Suggested Products Quick-Add Bar */}
                {suggestedProducts.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-blue-900 flex items-center gap-1 mr-1">
                      <Sparkles size={12} className="text-amber-500" /> Quick Add Size:
                    </span>
                    {suggestedProducts.map((p: any) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addPackagingRow(p.id)}
                        className="bg-white hover:bg-emerald-600 hover:text-white text-gray-800 border border-blue-200 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors flex items-center gap-1 shadow-2xs"
                      >
                        <Plus size={11} /> {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dynamic Multi-Size Packaging Rows */}
          <div className="flex-1 overflow-auto p-3 sm:p-4 space-y-3">
            {rows.map((row, idx) => {
              const selectedProd = products.find((p: any) => p.id === Number(row.productId));
              return (
                <div key={idx} className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                  {/* Row Header */}
                  <div className="bg-slate-50 border-b border-gray-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-xs text-gray-800 uppercase">
                        {selectedProd ? selectedProd.name : 'Select Size / End Product'}
                      </span>
                      {selectedProd && (
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          Current POS Stock: {selectedProd.currentStock} {selectedProd.unit?.shortCode || ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.saveAsProductDefault}
                          onChange={e => {
                            const next = [...rows];
                            next[idx] = { ...next[idx], saveAsProductDefault: e.target.checked };
                            setRows(next);
                          }}
                          className="rounded text-emerald-600"
                        />
                        Save pack rule as default
                      </label>

                      {selectedBatch && row.productId > 0 && (
                        <button
                          type="button"
                          onClick={() => fillRemainingIntoRow(idx)}
                          className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-600 hover:text-white px-2.5 py-1 rounded transition-colors"
                        >
                          Fill Remaining {batchUnit}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removePackagingRow(idx)}
                        className="text-red-500 hover:bg-red-50 p-1 rounded"
                        title="Remove Size Row"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Row Main Inputs */}
                  <div className="p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                      <div className="lg:col-span-3">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">End Product *</label>
                        <SearchableSelect
                          value={row.productId}
                          onChange={val => applyProductToRow(idx, Number(val))}
                          options={[
                            { label: 'Select product (e.g. TC 250 ML)...', value: 0 },
                            ...products.map((p: any) => ({
                              label: `${p.code} - ${p.name}`,
                              value: p.id,
                            })),
                          ]}
                        />
                      </div>

                      <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">Size</label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.packSize}
                            onChange={e => updateRowPackSpec(idx, 'packSize', e.target.value)}
                            placeholder="250"
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-[13px] font-bold text-right outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">Unit</label>
                          <select
                            value={row.packUnit}
                            onChange={e => updateRowPackSpec(idx, 'packUnit', e.target.value)}
                            className="w-full px-1.5 py-1.5 border border-gray-300 rounded text-[12px] font-bold bg-white outline-none focus:border-emerald-500"
                          >
                            {PACK_UNITS.map(u => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="lg:col-span-1">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">Btl/Box</label>
                        <input
                          type="number"
                          min="1"
                          value={row.bottlesPerBox}
                          onChange={e => updateRowPackSpec(idx, 'bottlesPerBox', e.target.value)}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded text-[13px] font-bold text-center outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[11px] font-bold text-amber-800 mb-1">Boxes</label>
                          <input
                            type="number"
                            min="0"
                            value={row.boxesCount}
                            onChange={e => updateRowFromBoxesOrLoose(idx, 'boxesCount', e.target.value)}
                            placeholder="0"
                            className="w-full px-2 py-1.5 border-2 border-amber-300 bg-amber-50/40 rounded text-[14px] font-black text-right text-amber-900 outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-gray-600 mb-1">Loose</label>
                          <input
                            type="number"
                            min="0"
                            value={row.looseBottles}
                            onChange={e => updateRowFromBoxesOrLoose(idx, 'looseBottles', e.target.value)}
                            placeholder="0"
                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-[13px] font-bold text-right outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-emerald-800 mb-1">Total Bottles (Pcs)</label>
                        <input
                          type="number"
                          min="0"
                          value={row.totalBottles}
                          onChange={e => updateRowFromTotalBottles(idx, e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 border-2 border-emerald-400 bg-emerald-50/40 rounded text-[14px] font-black text-right text-emerald-900 outline-none focus:border-emerald-600"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-blue-800 mb-1">
                          Bulk ({batchUnit}) <span className="text-[10px] font-normal text-gray-500">({row.bulkPerUnit}/btl)</span>
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.bulkUsed}
                          onChange={e => updateRowFromBulkQty(idx, e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 border-2 border-blue-300 bg-blue-50/40 rounded text-[14px] font-black text-right text-blue-900 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    {/* Dynamic Packaging Raw Materials (Bottle, Box, Cap, Label...) */}
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-gray-700 uppercase flex items-center gap-1.5">
                          <Box size={13} className="text-amber-600" />
                          Bottles, Boxes & Packing Raw Materials Deducted
                        </span>
                        <button
                          type="button"
                          onClick={() => addMaterialToRow(idx)}
                          className="text-[11px] font-bold text-blue-700 hover:bg-blue-50 px-2 py-0.5 rounded border border-blue-200 flex items-center gap-1 bg-white"
                        >
                          <PlusCircle size={12} /> Add Material
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {row.materialsUsed.map((mat, mIdx) => {
                          const rmObj = rawMaterials.find((r: any) => r.id === Number(mat.rawMaterialId));
                          const totalNeededForThisRm = mat.rawMaterialId > 0 ? (aggregatedMaterialUsage.get(mat.rawMaterialId) || 0) : 0;
                          const avail = Number(rmObj?.currentStock || 0);
                          const isShort = rmObj && totalNeededForThisRm > avail + 0.0001;

                          return (
                            <div
                              key={mIdx}
                              className={`flex flex-wrap sm:flex-nowrap items-end gap-2 p-2 rounded border bg-white ${
                                isShort ? 'border-red-300 bg-red-50/40' : 'border-gray-200'
                              }`}
                            >
                              <div className="w-24 shrink-0">
                                <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Role</label>
                                <select
                                  value={mat.materialRole}
                                  onChange={e => {
                                    const role = e.target.value;
                                    updateMaterialRow(idx, mIdx, 'materialRole', role);
                                    updateMaterialRow(idx, mIdx, 'basis', role === 'BOX' ? 'PER_BOX' : 'PER_BOTTLE');
                                  }}
                                  className="w-full px-1.5 py-1.5 border border-gray-300 rounded text-[11px] font-bold bg-white"
                                >
                                  <option value="BOTTLE">Bottle</option>
                                  <option value="BOX">Box</option>
                                  <option value="CAP">Cap</option>
                                  <option value="LABEL">Label</option>
                                  <option value="OTHER">Other</option>
                                </select>
                              </div>

                              <div className="flex-1 min-w-[160px]">
                                <div className="flex justify-between text-[10px] font-bold mb-0.5">
                                  <span className="text-gray-500">Raw Material</span>
                                  {rmObj && (
                                    <span className={isShort ? 'text-red-600 flex items-center gap-0.5' : 'text-emerald-700'}>
                                      {isShort && <AlertTriangle size={10} />}
                                      Stock: {avail} {rmObj.unit?.shortCode || ''}
                                    </span>
                                  )}
                                </div>
                                <SearchableSelect
                                  value={mat.rawMaterialId}
                                  onChange={val => updateMaterialRow(idx, mIdx, 'rawMaterialId', Number(val))}
                                  options={[
                                    { label: `Select ${mat.materialRole.toLowerCase()}...`, value: 0 },
                                    ...sortedPackingMaterials.map((r: any) => ({
                                      label: `[${r.materialType || 'RAW'}] ${r.name} (Stock: ${r.currentStock})`,
                                      value: r.id,
                                    })),
                                  ]}
                                />
                              </div>

                              <div className="w-20 shrink-0">
                                <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Qty Used</label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={mat.quantityUsed}
                                  onChange={e => updateMaterialRow(idx, mIdx, 'quantityUsed', e.target.value)}
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs font-bold text-right outline-none focus:border-blue-500"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => removeMaterialFromRow(idx, mIdx)}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => addPackagingRow()}
                className="bg-white hover:bg-emerald-50 text-emerald-700 border-2 border-dashed border-emerald-400 px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-colors shadow-2xs"
              >
                <PlusCircle size={16} /> + Add Another Bottle Size / Product
              </button>
            </div>
          </div>

          {/* Footer Summary & Save Bar */}
          <div className="bg-white border-t border-gray-300 px-4 py-3 shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div>
                  <span className="text-gray-500 font-bold block">Total Bottles</span>
                  <span className="text-lg font-black text-emerald-700">{totalBottlesAllocating} Pcs</span>
                </div>
                <div className="h-8 w-px bg-gray-200" />
                <div>
                  <span className="text-gray-500 font-bold block">Total Boxes</span>
                  <span className="text-lg font-black text-amber-700">{totalBoxesAllocating} Box</span>
                </div>
                <div className="h-8 w-px bg-gray-200" />
                <div>
                  <span className="text-gray-500 font-bold block">Bulk Allocated</span>
                  <span className={`text-lg font-black ${isOverBatch ? 'text-red-600' : 'text-blue-700'}`}>
                    {Number(totalBulkAllocating.toFixed(3))} {batchUnit}
                  </span>
                </div>
                <div className="h-8 w-px bg-gray-200" />
                <div>
                  <span className="text-gray-500 font-bold block">Pack Material Cost</span>
                  <span className="text-lg font-black text-gray-800">{formatCurrency(totalPackingMaterialCost)}</span>
                </div>
                {selectedBatch && (
                  <>
                    <div className="h-8 w-px bg-gray-200" />
                    <div className="flex items-center gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 block">Spillage / Wastage ({batchUnit})</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={wastageQty}
                          onChange={e => setWastageQty(e.target.value)}
                          placeholder="0"
                          className="w-24 px-2 py-1 border border-gray-300 rounded text-xs font-bold text-right"
                        />
                      </div>
                      {remainingAfterSave > 0.001 && totalBulkAllocating > 0 && (
                        <button
                          type="button"
                          onClick={() => setWastageQty(String(Number((Number(selectedBatch.remainingQty) - totalBulkAllocating).toFixed(4))))}
                          className="mt-3 text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 px-2 py-1 rounded"
                          title="Mark remaining tiny balance as spillage so batch closes"
                        >
                          Close Batch
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 font-bold text-xs flex items-center gap-1.5"
                >
                  <RotateCcw size={14} /> Clear
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending || isOverBatch}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white px-6 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 shadow-md transition-colors"
                >
                  <CheckCircle size={17} />
                  {saveMutation.isPending ? 'SAVING...' : 'SAVE PACKAGING ENTRY (F10)'}
                </button>
              </div>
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
        itemName={itemToDelete?.packageNo}
        isDeleting={deleteMutation.isPending}
        onConfirm={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
        onCancel={() => setItemToDelete(null)}
      />

      <LeaveConfirmModal
        isOpen={showLeaveModal}
        onConfirm={() => navigate('/dashboard')}
        onClose={() => setShowLeaveModal(false)}
      />
    </div>
  );
};

export default PackagingEntry;
