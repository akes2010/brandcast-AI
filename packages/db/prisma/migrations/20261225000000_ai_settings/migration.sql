-- CreateEnum
CREATE TYPE "LlmProvider" AS ENUM ('OPENAI', 'ANTHROPIC', 'GEMINI', 'OPENAI_COMPATIBLE');

-- CreateTable
CREATE TABLE "AiSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "provider" "LlmProvider" NOT NULL DEFAULT 'OPENAI',
    "baseUrl" TEXT,
    "model" TEXT,
    "encryptedApiKey" TEXT,
    "keyLast4" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSetting_pkey" PRIMARY KEY ("id")
);
