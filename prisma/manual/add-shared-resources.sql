-- Shared resource desk: SharedResource, ResourceBooking.
-- Generated from prisma/schema.prisma with `prisma migrate diff`; it only
-- creates new tables and touches no existing data. Run ONCE per database:
--
--   npx prisma db execute --file prisma/manual/add-shared-resources.sql --schema prisma/schema.prisma

-- CreateTable
CREATE TABLE "SharedResource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'ROOM',
    "ownerUnitId" TEXT NOT NULL,
    "location" TEXT,
    "capacity" INTEGER,
    "description" TEXT,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SharedResource_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "ResourceBooking" (
    "id" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "requestingUnitId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decisionNote" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ResourceBooking_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "SharedResource_ownerUnitId_idx" ON "SharedResource"("ownerUnitId");
-- CreateIndex
CREATE UNIQUE INDEX "ResourceBooking_refNo_key" ON "ResourceBooking"("refNo");
-- CreateIndex
CREATE INDEX "ResourceBooking_resourceId_startAt_idx" ON "ResourceBooking"("resourceId", "startAt");
-- CreateIndex
CREATE INDEX "ResourceBooking_requestingUnitId_idx" ON "ResourceBooking"("requestingUnitId");
-- CreateIndex
CREATE INDEX "ResourceBooking_status_idx" ON "ResourceBooking"("status");
-- AddForeignKey
ALTER TABLE "SharedResource" ADD CONSTRAINT "SharedResource_ownerUnitId_fkey" FOREIGN KEY ("ownerUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ResourceBooking" ADD CONSTRAINT "ResourceBooking_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "SharedResource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ResourceBooking" ADD CONSTRAINT "ResourceBooking_requestingUnitId_fkey" FOREIGN KEY ("requestingUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ResourceBooking" ADD CONSTRAINT "ResourceBooking_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
