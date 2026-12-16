-- Dynamic Raw Material Category Master (Idempotent)

CREATE TABLE IF NOT EXISTS "RawMaterialCategory" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawMaterialCategory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RawMaterialCategory_name_key" ON "RawMaterialCategory"("name");

ALTER TABLE "RawMaterial" ADD COLUMN IF NOT EXISTS "categoryId" INTEGER;
ALTER TABLE "RawMaterial" ALTER COLUMN "materialType" SET DEFAULT '';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RawMaterial_categoryId_fkey') THEN
    ALTER TABLE "RawMaterial" ADD CONSTRAINT "RawMaterial_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RawMaterialCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
