-- Department-to-department requests: UnitRequest, UnitRequestMessage.
-- Generated from prisma/schema.prisma with `prisma migrate diff`; it only
-- creates new tables and touches no existing data. Run ONCE per database:
--
--   npx prisma db execute --file prisma/manual/add-unit-requests.sql --schema prisma/schema.prisma

-- CreateTable
CREATE TABLE "UnitRequest" (
    "id" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "fromUnitId" TEXT NOT NULL,
    "toUnitId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "neededBy" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "handledByName" TEXT,
    "outcomeNote" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UnitRequest_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "UnitRequestMessage" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "unitCode" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'MESSAGE',
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnitRequestMessage_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "UnitRequest_refNo_key" ON "UnitRequest"("refNo");
-- CreateIndex
CREATE INDEX "UnitRequest_toUnitId_status_idx" ON "UnitRequest"("toUnitId", "status");
-- CreateIndex
CREATE INDEX "UnitRequest_fromUnitId_status_idx" ON "UnitRequest"("fromUnitId", "status");
-- CreateIndex
CREATE INDEX "UnitRequestMessage_requestId_idx" ON "UnitRequestMessage"("requestId");
-- AddForeignKey
ALTER TABLE "UnitRequest" ADD CONSTRAINT "UnitRequest_fromUnitId_fkey" FOREIGN KEY ("fromUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "UnitRequest" ADD CONSTRAINT "UnitRequest_toUnitId_fkey" FOREIGN KEY ("toUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "UnitRequest" ADD CONSTRAINT "UnitRequest_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "UnitRequestMessage" ADD CONSTRAINT "UnitRequestMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "UnitRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
