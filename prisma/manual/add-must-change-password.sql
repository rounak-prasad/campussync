-- Adds User.mustChangePassword (forced password change at first sign-in).
-- Additive and safe to run more than once. Apply to each database with:
--
--   npx prisma db execute --file prisma/manual/add-must-change-password.sql --schema prisma/schema.prisma
--
-- This file exists because, when the column was added, `prisma db push` would
-- have dropped 13 tables that were missing from schema.prisma. Those tables
-- are modelled there now, so `db push` adds this column too; this file stays
-- as the minimal, one-statement alternative.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
