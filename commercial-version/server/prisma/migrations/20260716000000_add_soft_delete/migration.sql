-- 为 5 张业务表添加软删除标记列
-- 与 server/src/db/index.js 的软删除中间件配套使用
-- SOFT_DELETE_MODELS: Property, Owner, Agreement, Payment, Attachment

ALTER TABLE "properties" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "owners" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "agreements" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "payments" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "attachments" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- 查询性能索引（软删除中间件会自动加 WHERE deletedAt IS NULL 过滤）
CREATE INDEX "properties_projectId_deletedAt_idx" ON "properties"("projectId", "deletedAt");
CREATE INDEX "owners_projectId_deletedAt_idx" ON "owners"("projectId", "deletedAt");
CREATE INDEX "agreements_projectId_deletedAt_idx" ON "agreements"("projectId", "deletedAt");
CREATE INDEX "payments_projectId_deletedAt_idx" ON "payments"("projectId", "deletedAt");
CREATE INDEX "attachments_projectId_deletedAt_idx" ON "attachments"("projectId", "deletedAt");
