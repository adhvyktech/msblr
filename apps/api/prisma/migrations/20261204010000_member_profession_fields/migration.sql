-- AlterTable
ALTER TABLE "Person" ADD COLUMN "nameNote" TEXT,
ADD COLUMN "professionCategory" TEXT,
ADD COLUMN "professionSegment" TEXT,
ADD COLUMN "professionSubCategory" TEXT,
ADD COLUMN "professionGuessed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "website" TEXT;
