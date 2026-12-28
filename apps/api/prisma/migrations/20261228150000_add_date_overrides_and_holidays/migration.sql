-- AlterTable
ALTER TABLE "users" ADD COLUMN "block_brazilian_holidays" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "date_overrides" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "is_blocked" BOOLEAN NOT NULL DEFAULT true,
    "start_time" TEXT,
    "end_time" TEXT,
    "label" TEXT,

    CONSTRAINT "date_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "date_overrides_user_id_date_idx" ON "date_overrides"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "date_overrides_user_id_date_key" ON "date_overrides"("user_id", "date");

-- AddForeignKey
ALTER TABLE "date_overrides" ADD CONSTRAINT "date_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
