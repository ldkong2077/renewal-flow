# GitHub 开源版最终审核报告

审核日期：2026-05-23  
审核对象：`github-version/`  
审核结论：可以作为 GitHub 开源社区版上传。上传前已修复测试配置、CI 缓存配置，并清理本地生成物。社区版与商业版已有明确功能差异。

## 1. 已执行验证

在安装依赖后的 `github-version` 中执行：

| 检查项 | 结果 |
|---|---|
| `server npm run lint:check` | 通过 |
| `server npm test` | 通过，2 个测试套件、17 个用例 |
| `web npm run lint:check` | 通过 |
| `web npm run build` | 通过 |
| `web npm audit --omit=dev` | 通过，0 vulnerabilities |
| `server npm audit --omit=dev` | 未完全通过，`exceljs -> uuid` 有 2 个 moderate 漏洞 |

## 2. 本次修复

1. 修复 `github-version/server/package.json` 的 Jest 命令，使其显式使用 `tests/jest.config.js`。
2. 修复 `github-version/server/tests/jest.config.js` 的 `rootDir` 和 `setupFiles` 路径。
3. 修复 `github-version/.github/workflows/ci.yml`，为双 package 结构补充 `cache-dependency-path`。
4. 清理社区版中残留的放款统计展示：
   - 移除项目详情 `_count.payments`。
   - 移除项目统计中的 `paymentAgg` 和 `paymentPendingCount`。
   - 移除日志筛选中的“放款”选项。
5. 删除上传前不应进入 GitHub 的本地生成物：
   - `github-version/server/node_modules`
   - `github-version/web/node_modules`
   - `github-version/web/dist`
   - `github-version/.DS_Store`

清理后 `github-version` 目录约 840KB。

## 3. 开源版完整度

当前已具备：

- `README.md`
- `LICENSE`（AGPL-3.0）
- `SECURITY.md`
- `CONTRIBUTING.md`
- `CODE_OF_CONDUCT.md`
- `FEATURE_COMPARISON.md`
- `LOCAL_DEPLOY.md`
- `.gitignore`
- `.github/ISSUE_TEMPLATE`
- `.github/PULL_REQUEST_TEMPLATE.md`
- `.github/workflows/ci.yml`
- `package-lock.json`
- 基础测试

判断：达到开源项目的基本发布标准。

## 4. 可部署性判断

开源用户下载后可以按以下流程部署：

1. 安装 PostgreSQL。
2. 进入 `server` 执行 `npm install`。
3. 配置 `server/.env`。
4. 执行 `npx prisma generate`、`npx prisma db push`、`npm run db:seed`。
5. 启动后端 `npm run dev`。
6. 进入 `web` 执行 `npm install`。
7. 启动前端 `npm run dev` 或构建 `npm run build`。

注意：

- Redis 是可选项，不启动时 Token 黑名单功能不可用。
- 默认账号是 `admin@demo.com / Demo1234`，README 和部署文档已提醒首次登录后修改。

## 5. 社区版与商业版差异

社区版已移除：

- 后端 `payment.js` 路由。
- 后端 `workflow.js` 路由。
- 前端 `Payments.vue` 页面。
- 后端入口中的 payment/workflow 路由注册。
- 主要统计和日志展示中的放款功能残留。

社区版保留：

- 项目管理。
- 物业管理。
- 业主管理。
- 协议管理。
- 测绘记录。
- 谈判记录。
- 地图。
- 附件。
- 操作日志。
- 通知。
- 基础认证和项目级隔离。

商业版保留：

- 放款管理。
- 审批工作流。
- 以及 `FEATURE_COMPARISON.md` 中标记为 Pro/Enterprise 的扩展能力。

判断：功能边界已经足够清晰。社区版能跑通基础业务，商业版有明确升级理由。

## 6. 仍需关注

### 后端依赖 moderate 漏洞

`exceljs` 间接依赖 `uuid`，`npm audit` 报 moderate。当前 Excel 解析已有大小和行数限制，短期可接受；后续建议评估：

- 升级或替换 Excel 解析库。
- 将 Excel 解析放入隔离 worker。
- 增加解析超时、sheet 数、列数限制。

### 前端包体

构建通过，但 `element-plus` 和 `echarts` chunk 超过 500KB。对开源版不阻塞发布，但后续可优化：

- ECharts 按需导入。
- Element Plus 组件按需导入。
- 地图页懒加载 Leaflet。

### 数据库 schema 仍保留 Payment/Workflow 模型

这是为了保持社区版到商业版的数据结构兼容。当前没有对应路由和页面，不会形成社区版功能暴露。README/FEATURE_COMPARISON 已说明版本差异。

## 7. 上传 GitHub 前检查清单

上传前确认：

- 不包含 `node_modules/`。
- 不包含 `dist/`。
- 不包含 `.DS_Store`。
- 不包含 `.env`。
- 不包含真实密钥、真实数据库地址、真实客户数据。
- 首次 push 后检查 GitHub Actions 是否通过。

## 8. 最终意见

`github-version` 当前可以上传 GitHub 作为社区版。建议首个 Release 标记为 `v0.1.0` 或 `v0.9.0-beta`，不要直接标 `v1.0.0`；同时在 README 中强调这是社区版，专业功能在商业版中提供。
