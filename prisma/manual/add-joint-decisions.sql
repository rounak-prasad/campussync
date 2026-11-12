-- Joint decisions: Decision, DecisionUnit, DecisionComment, DecisionAction.
-- Generated from prisma/schema.prisma with `prisma migrate diff`; it only
-- creates new tables and touches no existing data. Run ONCE per database:
--
--   npx prisma db execute --file prisma/manual/add-joint-decisions.sql --schema prisma/schema.prisma
--
-- (`prisma db push` does the same; preview it first with `prisma migrate diff`.)

-- CreateTable
CREATE TABLE "Decision" (
    "id" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "originUnitId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Decision_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "DecisionUnit" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "stance" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "respondedByName" TEXT,
    "respondedAt" TIMESTAMP(3),
    CONSTRAINT "DecisionUnit_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "DecisionComment" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DecisionComment_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "DecisionAction" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerUnitId" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "completionNote" TEXT,
    "completedByName" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DecisionAction_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "Decision_refNo_key" ON "Decision"("refNo");
-- CreateIndex
CREATE INDEX "Decision_status_idx" ON "Decision"("status");
-- CreateIndex
CREATE INDEX "Decision_originUnitId_idx" ON "Decision"("originUnitId");
-- CreateIndex
CREATE INDEX "DecisionUnit_unitId_idx" ON "DecisionUnit"("unitId");
-- CreateIndex
CREATE UNIQUE INDEX "DecisionUnit_decisionId_unitId_key" ON "DecisionUnit"("decisionId", "unitId");
-- CreateIndex
CREATE INDEX "DecisionComment_decisionId_idx" ON "DecisionComment"("decisionId");
-- CreateIndex
CREATE INDEX "DecisionAction_decisionId_idx" ON "DecisionAction"("decisionId");
-- CreateIndex
CREATE INDEX "DecisionAction_ownerUnitId_status_idx" ON "DecisionAction"("ownerUnitId", "status");
-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_originUnitId_fkey" FOREIGN KEY ("originUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "DecisionUnit" ADD CONSTRAINT "DecisionUnit_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "Decision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "DecisionUnit" ADD CONSTRAINT "DecisionUnit_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "DecisionComment" ADD CONSTRAINT "DecisionComment_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "Decision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "DecisionAction" ADD CONSTRAINT "DecisionAction_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "Decision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "DecisionAction" ADD CONSTRAINT "DecisionAction_ownerUnitId_fkey" FOREIGN KEY ("ownerUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
