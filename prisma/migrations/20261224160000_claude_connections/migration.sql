-- AlterTable
ALTER TABLE "User" ADD COLUMN     "canManageAgreements" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ClaudeConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT,
    "codeChallenge" TEXT NOT NULL,
    "codeExpiresAt" TIMESTAMP(3) NOT NULL,
    "accessHash" TEXT,
    "accessExpiresAt" TIMESTAMP(3),
    "refreshHash" TEXT,
    "previousRefreshHash" TEXT,
    "refreshExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaudeConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClaudeConnection_codeHash_key" ON "ClaudeConnection"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "ClaudeConnection_accessHash_key" ON "ClaudeConnection"("accessHash");

-- CreateIndex
CREATE UNIQUE INDEX "ClaudeConnection_refreshHash_key" ON "ClaudeConnection"("refreshHash");

-- CreateIndex
CREATE UNIQUE INDEX "ClaudeConnection_previousRefreshHash_key" ON "ClaudeConnection"("previousRefreshHash");

-- CreateIndex
CREATE INDEX "ClaudeConnection_userId_idx" ON "ClaudeConnection"("userId");

-- AddForeignKey
ALTER TABLE "ClaudeConnection" ADD CONSTRAINT "ClaudeConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
