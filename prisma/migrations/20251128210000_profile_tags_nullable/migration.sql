-- AlterTable
ALTER TABLE "public"."User"
ALTER COLUMN "role" DROP NOT NULL,
ALTER COLUMN "interest" DROP NOT NULL;
