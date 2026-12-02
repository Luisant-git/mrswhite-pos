-- Add optional invoiceEditFromDate (YYYY-MM-DD, NULL = no fixed start date)
ALTER TABLE "Settings" ADD COLUMN IF NOT EXISTS "invoiceEditFromDate" TEXT;
