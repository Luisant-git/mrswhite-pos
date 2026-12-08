-- Add ORDER to TransactionType enum and track immediate stock deduction on Order
ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'ORDER';
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "stockDeducted" BOOLEAN NOT NULL DEFAULT false;

