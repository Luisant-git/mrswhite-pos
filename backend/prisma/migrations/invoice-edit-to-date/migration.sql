-- Add optional invoiceEditToDate (YYYY-MM-DD, NULL = no fixed end date)
ALTER TABLE "Settings" ADD COLUMN IF NOT EXISTS "invoiceEditToDate" TEXT;
