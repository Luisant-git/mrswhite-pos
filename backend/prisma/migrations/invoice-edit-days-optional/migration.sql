-- Make invoiceEditDays optional (NULL = unlimited)
ALTER TABLE "Settings" ALTER COLUMN "invoiceEditDays" DROP NOT NULL,
ALTER COLUMN "invoiceEditDays" DROP DEFAULT;
UPDATE "Settings" SET "invoiceEditDays" = NULL WHERE "id" = 1 AND "invoiceEditDays" = 30;
