-- AlterTable
ALTER TABLE "Family" ADD COLUMN "memberType" TEXT;

-- AlterTable
ALTER TABLE "Person" ADD COLUMN "dobDay" INTEGER,
ADD COLUMN "dobMonth" INTEGER,
ADD COLUMN "anniversaryDay" INTEGER,
ADD COLUMN "anniversaryMonth" INTEGER,
ADD COLUMN "title" TEXT,
ADD COLUMN "fatherOrHusbandName" TEXT,
ADD COLUMN "nativePlace" TEXT,
ADD COLUMN "altMobile" TEXT,
ADD COLUMN "residencePhone" TEXT;
