# 拆迁云商用版问题清单与优化优先级

生成日期：2026-05-25
更新日期：2026-07-16（冲刺 1 · P0 阻塞项修复完成）
对象项目：`commercial-version`

## 冲刺 1（P0 阻塞项）· 已完成 ✅

本冲刺目标：将项目从"试点演示级"提升到"单客户私有化生产投产标准"。全部 8 项 P0 已修复。

- ✅ **金额字段 Float → Decimal**：Agreement.unitPrice/totalAmount、Payment.amount、PaymentReversal.amount、CompensationStandard.unitPrice 全部改为 `Decimal(14,2)`；后端所有算术改用 `Prisma.Decimal`
- ✅ **补偿标准完整业务闭环**：新增 `CompensationItem` / `CompensationStandard` / `AgreementLineItem` 三张表 + `compensationEngine.js` 计算引擎 + `/api/compensation` 路由 + 前端 `CompensationStandards.vue` 页面
- ✅ **Settings 空壳保存修复**：`saveTenantInfo` 改为调用 `PUT /api/tenants/:id` 真实接口，含 Zod 校验和审计日志；`loadMembers` 改用 axios 实例代替裸 fetch
- ✅ **Prisma 迁移策略改造**：新增 `prisma/migrations/20260101000000_init/` baseline；`Dockerfile.pro` 移除 `db push`；`docker-compose.pro.yml` 新增 `migrator` 一次性容器，`server` 依赖其成功退出后启动
- ✅ **HTTPS + HSTS**：新增 `Caddyfile` 使用 Caddy 反代自动 Let's Encrypt 证书；docker-compose 移除所有内部服务 host ports 映射；HSTS/X-Frame-Options/CSP 全套安全头
- ✅ **备份/恢复方案**：`scripts/backup.sh` + `scripts/restore.sh` + `scripts/README.md`；含 pg_dump + uploads 卷打包 + 保留策略 + 恢复演练指南
- ✅ **放款合规化**：新增 `PaymentReversal` 独立冲正流水表；Payment 加 `verifierId`/`verifiedAt`/`confirmerId`；新增 `finance` 项目角色 + `projectRoleAllowedFor` 显式白名单；payment 路由拆分为 `create/verify/confirm/cancel/reverse/delete` 五种权限
- ✅ **协议签署字段锁定**：`agreement.js` PUT 路由校验 `signed/cancelled` 状态时仅允许 `signLocation` / `remark` 可改，其他字段返回 400；前端 Agreements.vue 弹窗对锁定状态下的字段禁用输入

## 附带修补（P1 顺带修复）✅

- ✅ Dockerfile 现在 COPY `scripts/` 目录，`npm run admin:create` 容器内可用
- ✅ `/health` 探针增强为检查 DB + Redis 连通性，返回 503 当依赖降级
- ✅ Redis 加 `healthcheck`，server/web 加 healthcheck；docker-compose 全局日志轮转
- ✅ 补齐 `payment.js DELETE` 审计日志；补齐 `attachment.js batch-delete` 审计日志
- ✅ 补齐 `auth.js` 登录成功/失败、登出、修改密码审计日志
- ✅ `tenant.js PUT` 加 Zod 校验 + 审计；GET 返回 contactEmail/contactPhone 用于回显
- ✅ Attachment 上传路由校验 `entityId` 归属项目，防跨项目伪造
- ✅ `commercialRules.js` 加 `finance` 角色和显式白名单校验函数
- ✅ 新增 `Payments.vue` 放款凭证上传/下载/删除 UI
- ✅ 新增 `Agreements.vue` 补偿明细可编辑子表 + "按标准生成明细" 按钮
- ✅ 前端 API 客户端新增 `tenantApi` / `compensationApi` / `payment.verify` / `payment.reverse` / `agreement.generateLineItems`
- ✅ 补偿标准与冲正流水测试用例（`compensationEngine.test.js` / 更新 `commercialRules.test.js`）
- ✅ `seed.js` 追加 5 项补偿项 + 8 条补偿标准样例
- ✅ Layout 侧边栏加入"补偿标准"菜单

## 剩余 P1 项（冲刺 2 计划）

以下项目属 P1，本冲刺未做，作为下一阶段计划：

- [ ] 全表软删除（Agreement/Payment/Property/Owner/Attachment 加 `deletedAt`）
- [ ] Login.vue 添加登录风控（错误 ≥3 次后滑块验证）
- [ ] 前端 `v-permission` 指令 + 路由角色守卫
- [ ] Redis 化 `express-rate-limit`（避免多副本失效）
- [ ] 附件删除权限收紧（要求 manager+ 或上传者本人）
- [ ] `WorkflowTask.assigneeId` 加外键关联
- [ ] AES-GCM IV 长度从 16 改为 12（规范合规，需数据兼容层）
- [ ] 审批流程站内通知触发
- [ ] 成员邀请流程
- [ ] CI/CD（GitHub Actions）
- [ ] Sentry / OpenTelemetry 接入
- [ ] 前端 CSS 按需引入

## 冲刺 1 之前的历史记录（供参考）

- 项目列表已增加“导出”入口，可导出项目交付包 Excel。
- 后端已新增 `GET /api/projects/:id/export`，导出内容包含项目概览、物业清单、业主清单、协议清单、放款清单。
- 交付包中的证件号、手机号、银行账号默认脱敏，避免商务演示和试点交付时暴露敏感信息。
- 项目详情、统计、导出接口的项目权限识别已兼容 `/:id` 路由参数。
- 注册入口已支持关闭公开注册和邀请码校验，客户试点环境可避免外部人员随意创建租户。
- 已新增正式管理员初始化脚本，默认演示管理员支持首次登录强制改密。
- 业主证件号、手机号、银行账号、账户名已默认脱敏；查看完整信息需要 manager 权限并写入审计日志。
- 操作日志已新增 Excel 导出能力，导出接口要求项目 manager/owner 权限，并记录导出审计日志。
- 放款管理已新增项目级资金汇总，展示协议总额、待确认、已放款、已撤销和剩余可申请金额。
- 前端已完成首轮性能分包优化：ECharts 改为按模块注册，Element Plus 改为按实际组件注册并按功能域拆分 chunk。

## P0：商用试点前必须处理

### 1. 已放款记录不应只靠“禁止删除”，需要撤销留痕

现状：

- 已处理：后端已新增 `PUT /api/payments/:id/cancel` 撤销接口。
- 已处理：撤销必须填写原因，并记录 `cancelledAt`、`cancelledBy`、`cancelReason`。
- 已处理：前端已为已放款记录增加“撤销”入口。
- 已处理：已放款记录删除提示改为要求使用撤销留痕。

风险：

- 商用场景中资金相关记录需要完整留痕。
- 客户会关心误操作如何处理、审计如何追踪。

后续建议：

- 后续可以再增加 finance 角色。
- 后续可以把撤销原因、撤销人显示在放款详情页。

### 2. 放款流程缺少“复核/凭证/剩余金额”能力

现状：

- 放款状态为 `pending/paid/rejected`。
- 前端支持新增和确认放款。
- 已处理：前端放款页已展示协议总额、待确认金额、已放款金额、已撤销金额和剩余可申请金额。
- 未处理：放款凭证附件、复核人、确认人仍需补齐。

风险：

- 放款是商用版核心卖点，目前还偏基础。

建议：

- 状态扩展为：草稿、待复核、待放款、已放款、已撤销、已驳回。
- 后续放款详情展示单协议维度的协议总额、已申请金额、已确认金额、剩余可放款金额。
- 支持上传付款凭证。
- 确认放款时记录确认人。

### 3. 审批工作流后端已有，前端闭环不足

现状：

- 后端有 `workflow.js`、`workflowService.js`。
- 已处理：前端已新增“审批流程”和“我的审批”页面。
- 已处理：`api.js` 已导出 workflow API。
- 已处理：协议页已支持发起协议审批和查看审批进度。

风险：

- README 中把审批工作流作为 Pro 版核心能力，但客户演示时前端无法完整展示。

后续建议：

- 审批任务中展示协议编号、业主、补偿金额等业务摘要。
- 支持多条启用流程时手动选择发起流程。
- 给审批任务增加站内通知。

### 4. 种子数据看起来像真实身份证和手机号，需要脱敏化

现状：

- 已处理：`seed.js` 中身份证、手机号、统一社会信用代码已改为 `DEMO_ID_001`、`DEMO_PHONE_001`、`DEMO_USCC_001` 这类明显虚构标识。

风险：

- 即使是示例数据，也容易让客户误解为真实敏感数据。
- 对外演示和 GitHub/部署包传播不够稳妥。

后续建议：

- 演示数据文档明确“全部为虚构数据”。

## P1：可演示前建议处理

### 5. 业主敏感信息已加密，但展示层缺少默认脱敏

现状：

- 已处理：后端保存时加密敏感字段，默认读取返回脱敏字段。
- 已处理：前端业主列表默认展示脱敏证件号、手机号、银行账号。
- 已处理：查看完整敏感信息走独立接口，并写入审计日志。

风险：

- 客户会关注隐私保护。
- 演示时展示完整身份证/银行卡不专业。

后续建议：

- 增加更细的“敏感信息查看”权限点。
- 完整信息弹窗可增加短时自动隐藏。

### 6. 放款权限角色粒度不够

现状：

- 商用规则中角色为 owner、manager、member、viewer。
- 放款写操作要求 manager。

风险：

- 真实项目中财务人员未必是项目管理员。

建议：

- 增加 `finance` 角色。
- finance 可以创建/复核/确认放款。
- manager 可审批协议。
- owner 可做全部管理。

### 7. 审计日志缺少导出能力

现状：

- 已处理：有操作日志页面和后端日志查询。
- 已处理：已新增 `GET /api/logs/export`，支持按项目、模块、日期范围导出 Excel。
- 已处理：前端操作日志页已新增“导出日志”入口。
- 已处理：日志导出要求项目 manager/owner 权限，并写入 `log/export` 审计记录。

风险：

- 后续如日志量超过 10000 条，应升级为异步导出任务，避免接口长时间占用连接。

建议：

- 后续支持按操作人筛选导出。
- 后续支持异步导出和导出任务下载中心。

### 8. 附件删除权限偏宽

现状：

- 单个附件删除通过 `requireResourceAccess('attachment')`，项目成员即可删除。
- 批量删除只校验项目成员。

风险：

- 商用场景中附件可能是协议、凭证、测绘资料，删除应更谨慎。

建议：

- 附件删除要求 manager 或上传者本人。
- 关键类型附件不硬删除，改软删除。
- 删除操作进入审计日志。

## P2：商用增强项

### 9. 前端构建 chunk 偏大

现状：

- 已处理：ECharts 从整包引入改为只注册饼图、柱图、Tooltip、Legend、Grid 和 CanvasRenderer，构建 chunk 由约 1035KB 降至约 492KB。
- 已处理：Element Plus 从整包 `app.use(ElementPlus)` 改为按实际使用组件注册，并按 core/form/data/overlay/icons 拆分 chunk，单个 JS chunk 已控制在约 473KB 以内。
- 待优化：当前仍使用 `element-plus/dist/index.css` 全量样式，CSS 体积仍偏大。
- 待优化：Element Plus 内部功能域分包存在 Rollup circular chunk 提示，当前不影响构建产物，但后续应通过页面级局部组件导入进一步消除。

影响：

- 不阻塞私有化演示，首轮优化已降低 1MB 级 JS 大块对缓存和加载的影响。

建议：

- 后续引入组件自动导入方案或页面级局部导入，减少入口依赖。
- 后续改为 Element Plus 样式按需引入。
- 对 Dashboard 图表继续保持模块化注册，避免回退到 `import * as echarts from 'echarts'`。

### 10. 缺少 Docker Compose 商用部署包

现状：

- 文档写了私有化部署思路。
- 已处理：已新增 `docker-compose.pro.yml`，包含 PostgreSQL、Redis、后端 API、前端 Nginx。
- 已处理：已新增 `.env.deploy.example`、前后端 Dockerfile 和 Nginx 配置。
- 已处理：前端 API 默认改为同域 `/api`，适配 Nginx 反向代理。

后续建议：

- 提供更细的初始化脚本。
- 提供客户环境备份恢复脚本。

### 11. 缺少备份恢复脚本

建议：

- `backup.sh`：备份 PostgreSQL + 附件目录。
- `restore.sh`：恢复数据库和附件。
- 文档要求交付前做一次恢复演练。

### 12. 缺少标准演示脚本和演示数据集

建议：

- 准备一个标准项目：
  - 100 户物业
  - 30 条谈判记录
  - 12 份协议
  - 5 笔放款
  - 2 条审批流
- 准备 10 分钟演示脚本。

## 建议修复顺序

第一轮只做商用成交最相关的内容：

1. 脱敏种子数据。
2. 放款撤销留痕。
3. 放款凭证附件。
4. 累计放款/剩余放款展示。
5. workflow API 前端封装。
6. 工作流配置页。
7. 我的审批页。
8. 日志导出。

完成后即可准备对外演示。
