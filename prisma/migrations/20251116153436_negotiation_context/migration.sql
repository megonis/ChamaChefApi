-- CreateEnum
CREATE TYPE "public"."NegotiationStatus" AS ENUM ('PENDING', 'CONTRACTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "public"."Contract" ADD COLUMN     "negotiationId" TEXT,
ADD COLUMN     "postId" TEXT;

-- AlterTable
ALTER TABLE "public"."Conversation" ADD COLUMN     "contextInterest" TEXT,
ADD COLUMN     "contextPostCaption" TEXT,
ADD COLUMN     "contextPostId" TEXT,
ADD COLUMN     "contextRole" TEXT,
ADD COLUMN     "negotiationId" TEXT;

-- CreateTable
CREATE TABLE "public"."Negotiation" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "chefId" TEXT NOT NULL,
    "publisherId" TEXT NOT NULL,
    "role" TEXT,
    "interest" TEXT,
    "postCaption" TEXT,
    "status" "public"."NegotiationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Negotiation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Negotiation_chefId_postId_key" ON "public"."Negotiation"("chefId", "postId");

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "public"."Negotiation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Contract" ADD CONSTRAINT "Contract_postId_fkey" FOREIGN KEY ("postId") REFERENCES "public"."Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Contract" ADD CONSTRAINT "Contract_negotiationId_fkey" FOREIGN KEY ("negotiationId") REFERENCES "public"."Negotiation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Negotiation" ADD CONSTRAINT "Negotiation_postId_fkey" FOREIGN KEY ("postId") REFERENCES "public"."Post"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Negotiation" ADD CONSTRAINT "Negotiation_chefId_fkey" FOREIGN KEY ("chefId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Negotiation" ADD CONSTRAINT "Negotiation_publisherId_fkey" FOREIGN KEY ("publisherId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
