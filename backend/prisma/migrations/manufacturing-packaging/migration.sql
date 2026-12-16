-- Manufacturing & Packaging Module Migration (Idempotent)

-- 1. RawMaterial materialType
ALTER TABLE "RawMaterial" ADD COLUMN IF NOT EXISTS "materialType" TEXT NOT NULL DEFAULT 'CHEMICAL';

-- 2. ManufacturingFormula & ManufacturingFormulaItem
CREATE TABLE IF NOT EXISTS "ManufacturingFormula" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bulkUnit" TEXT NOT NULL DEFAULT 'Ltr',
    "standardBatchQty" DECIMAL(65,30) NOT NULL DEFAULT 1000,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManufacturingFormula_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ManufacturingFormula_code_key" ON "ManufacturingFormula"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "ManufacturingFormula_name_key" ON "ManufacturingFormula"("name");

CREATE TABLE IF NOT EXISTS "ManufacturingFormulaItem" (
    "id" SERIAL NOT NULL,
    "formulaId" INTEGER NOT NULL,
    "rawMaterialId" INTEGER NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "notes" TEXT,

    CONSTRAINT "ManufacturingFormulaItem_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingFormulaItem_formulaId_fkey') THEN
    ALTER TABLE "ManufacturingFormulaItem" ADD CONSTRAINT "ManufacturingFormulaItem_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "ManufacturingFormula"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingFormulaItem_rawMaterialId_fkey') THEN
    ALTER TABLE "ManufacturingFormulaItem" ADD CONSTRAINT "ManufacturingFormulaItem_rawMaterialId_fkey" FOREIGN KEY ("rawMaterialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Product Packaging Columns & ProductPackagingMaterial
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "formulaId" INTEGER;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "packSize" DECIMAL(65,30);
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "packUnit" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "bottlesPerBox" INTEGER;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "stockCountMode" TEXT NOT NULL DEFAULT 'BOTTLES';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_formulaId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "ManufacturingFormula"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ProductPackagingMaterial" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "rawMaterialId" INTEGER NOT NULL,
    "materialRole" TEXT NOT NULL DEFAULT 'BOTTLE',
    "basis" TEXT NOT NULL DEFAULT 'PER_BOTTLE',
    "quantity" DECIMAL(65,30) NOT NULL DEFAULT 1,

    CONSTRAINT "ProductPackagingMaterial_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductPackagingMaterial_productId_fkey') THEN
    ALTER TABLE "ProductPackagingMaterial" ADD CONSTRAINT "ProductPackagingMaterial_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductPackagingMaterial_rawMaterialId_fkey') THEN
    ALTER TABLE "ProductPackagingMaterial" ADD CONSTRAINT "ProductPackagingMaterial_rawMaterialId_fkey" FOREIGN KEY ("rawMaterialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. ProductionBatch & ProductionBatchInput
CREATE TABLE IF NOT EXISTS "ProductionBatch" (
    "id" SERIAL NOT NULL,
    "batchNo" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "workName" TEXT NOT NULL,
    "productionMode" TEXT NOT NULL DEFAULT 'BULK',
    "formulaId" INTEGER,
    "bulkProductName" TEXT NOT NULL,
    "bulkUnit" TEXT NOT NULL DEFAULT 'Ltr',
    "producedQty" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "packagedQty" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "wastageQty" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "finishedProductId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "totalMaterialCost" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionBatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProductionBatch_batchNo_key" ON "ProductionBatch"("batchNo");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductionBatch_formulaId_fkey') THEN
    ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "ManufacturingFormula"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductionBatch_finishedProductId_fkey') THEN
    ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_finishedProductId_fkey" FOREIGN KEY ("finishedProductId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ProductionBatchInput" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "rawMaterialId" INTEGER NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "rate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "cost" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "ProductionBatchInput_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductionBatchInput_batchId_fkey') THEN
    ALTER TABLE "ProductionBatchInput" ADD CONSTRAINT "ProductionBatchInput_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ProductionBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductionBatchInput_rawMaterialId_fkey') THEN
    ALTER TABLE "ProductionBatchInput_rawMaterialId_fkey" FOREIGN KEY ("rawMaterialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. PackagingEntry, PackagingEntryItem & PackagingMaterialUsage
CREATE TABLE IF NOT EXISTS "PackagingEntry" (
    "id" SERIAL NOT NULL,
    "packageNo" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "batchId" INTEGER,
    "notes" TEXT,
    "totalBulkUsed" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "totalBottles" INTEGER NOT NULL DEFAULT 0,
    "totalBoxes" INTEGER NOT NULL DEFAULT 0,
    "totalPackagingCost" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackagingEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PackagingEntry_packageNo_key" ON "PackagingEntry"("packageNo");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PackagingEntry_batchId_fkey') THEN
    ALTER TABLE "PackagingEntry" ADD CONSTRAINT "PackagingEntry_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ProductionBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "PackagingEntryItem" (
    "id" SERIAL NOT NULL,
    "packagingEntryId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "packSize" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "packUnit" TEXT NOT NULL DEFAULT 'ML',
    "bulkPerUnit" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "bottlesPerBox" INTEGER NOT NULL DEFAULT 1,
    "boxesCount" INTEGER NOT NULL DEFAULT 0,
    "looseBottles" INTEGER NOT NULL DEFAULT 0,
    "totalBottles" INTEGER NOT NULL DEFAULT 0,
    "bulkUsed" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "stockQtyAdded" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "PackagingEntryItem_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PackagingEntryItem_packagingEntryId_fkey') THEN
    ALTER TABLE "PackagingEntryItem" ADD CONSTRAINT "PackagingEntryItem_packagingEntryId_fkey" FOREIGN KEY ("packagingEntryId") REFERENCES "PackagingEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PackagingEntryItem_productId_fkey') THEN
    ALTER TABLE "PackagingEntryItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "PackagingMaterialUsage" (
    "id" SERIAL NOT NULL,
    "packagingItemId" INTEGER NOT NULL,
    "rawMaterialId" INTEGER NOT NULL,
    "materialRole" TEXT NOT NULL DEFAULT 'BOTTLE',
    "quantityUsed" DECIMAL(65,30) NOT NULL,
    "rate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "cost" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "PackagingMaterialUsage_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PackagingMaterialUsage_packagingItemId_fkey') THEN
    ALTER TABLE "PackagingMaterialUsage" ADD CONSTRAINT "PackagingMaterialUsage_packagingItemId_fkey" FOREIGN KEY ("packagingItemId") REFERENCES "PackagingEntryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PackagingMaterialUsage_rawMaterialId_fkey') THEN
    ALTER TABLE "PackagingMaterialUsage" ADD CONSTRAINT "PackagingMaterialUsage_rawMaterialId_fkey" FOREIGN KEY ("rawMaterialId") REFERENCES "RawMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
