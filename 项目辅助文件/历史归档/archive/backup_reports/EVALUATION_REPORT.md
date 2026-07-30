# 拆迁管理云端版 — 二次审核报告（变更追踪）

> 审核日期：2026-05-21
> 审核范围：全量源文件重新扫描，对比首次审核报告逐项验证修复情况
> 对比基准：EVALUATION_REPORT.md（首次审核）

---

## 一、已修复问题追踪

### ✅ P0 已修复（4/7）

| # | 问题 | 修复状态 | 修复内容 | 验证结果 |
|---|------|----------|----------|----------|
| 1 | `survey.js:36` 未定义变量 `projectId` | ✅ 已修复 | 改为 `const { projectId } = req.body`，第36行正确校验 | 通过 |
| 2 | `Agreements.vue` catch 块 `error` 未定义 | ✅ 已修复 | 改为 `catch { // 用户取消操作 }`，不再引用 error | 通过 |
| 4 | PUT/DELETE 路由缺少项目访问检查 | ✅ 已修复 | 全面使用 `requireResourceAccess('xxx')` 中间件（property/owner/agreement/payment/survey/negotiation/workflow） | 通过 |
| 7 | Workflow schema-路由字段名不匹配 | ✅ 已修复 | workflow.js:60-71 统一使用 `dataType`/`dataId`/`currentNode`，与 schema 一致 | 通过 |

### ✅ P1 已修复（3/16）

| # | 问题 | 修复状态 | 修复内容 | 验证结果 |
|---|------|----------|----------|----------|
| 8 | 协议号生成竞态条件 | ✅ 已修复 | `agreement.js:77` 使用 `prisma.$transaction` 包裹 count + create | 通过 |
| 9 | 凭证号生成竞态条件 | ✅ 已修复 | `payment.js:63` 使用 `prisma.$transaction` 包裹 count + create | 通过 |
| 13 | 通知路由跨用户操作 | ✅ 已修复 | `notification.js:59-62` 和 `:99-101` 使用 `where: { id, userId: req.user.id }` | 通过 |

### ⚠️ 部分修复（1/7）

| # | 问题 | 修复状态 | 说明 |
|---|------|----------|------|
| 5 | 租户隔离缺失 | ⚠️ 部分修复 | `requireProjectAccess` 中间件（auth.js:122）和 `requireResourceAccess` 中间件（auth.js:223）已增加 `tenantId` 校验。**但 user.js 和 tenant.js 路由仍存在跨租户访问风险**（见下方未修复问题） |

### ❌ 未修复（2/7）

| # | 问题 | 状态 | 说明 |
|---|------|------|------|
| 3 | `vite.config.js` `__dirname` ES Module 错误 | ❌ 未修复 | 第9行仍为 `path.resolve(__dirname, 'src')`，ES Module 中 `__dirname` 未定义 |
| 6 | 前端 catch 块语法（其他页面） | ❌ 未修复 | `Negotiations.vue:127` 仍有 `catch (error) { if (error.message) ... }` 但 `handleSubmit` 只调用 create 不调用 update |

---

## 二、新增改进

| # | 改进项 | 文件 | 说明 |
|---|--------|------|------|
| 1 | 协议删除保护 | `agreement.js:207-224` | 新增 `signed` 状态协议不可删除的检查 |
| 2 | 物业删除关联检查 | `property.js:161-183` | 删除前检查关联业主和协议数量 |
| 3 | 业主删除关联检查 | `owner.js:102-115` | 删除前检查关联协议和放款记录 |
| 4 | 放款删除状态检查 | `payment.js:135-142` | 已放款记录不可删除 |
| 5 | 错误响应格式统一 | 多处 | 大部分路由统一使用 `{ code: 0, data/mesage }` 格式 |
| 6 | 请求日志升级 | `errorHandler.js:2` | 使用结构化 `logger` 替代 `console` |
| 7 | 数据库连接日志 | `db/index.js:3` | 使用 `logger` 替代 `console` |
| 8 | 协议签署6层验证 | `agreement.js:128-205` | 完整的状态机 + 金额 + 身份证 + 银行 + 测绘验证 |
| 9 | 放款确认验证 | `payment.js:90-133` | 状态机 + 协议签署状态验证 |
| 10 | 项目成员管理 | `project.js:344-452` | 完整的添加/移除成员功能，含租户验证 |
| 11 | `jest.config.js` | `server/jest.config.js` | 新增 Jest 配置文件 |

---

## 三、仍未修复的问题

### 🔴 严重（需立即修复）

| # | 问题 | 文件:行 | 风险 | 修复建议 |
|---|------|---------|------|----------|
| 1 | `vite.config.js` `__dirname` 在 ES Module 中未定义 | `web/vite.config.js:9` | **前端启动崩溃** | 改为 `path.resolve(new URL(import.meta.url).pathname, '..', 'src')` 或使用 `import.meta.dirname` |
| 2 | 用户路由缺少租户隔离 | `server/src/routes/user.js:32-75` | 用户 A 可查看/修改/删除租户 B 的用户 | GET/:id、PUT/:id、DELETE/:id 增加 `where: { id, tenantId: req.tenant.id }` |
| 3 | 租户路由缺少租户隔离 | `server/src/routes/tenant.js:9-71` | 用户可查看任意租户信息和用户列表 | GET/:id、GET/:id/projects、GET/:id/users 增加 `tenantId` 校验 |
| 4 | 路由 `tokenVerified` 永不重置 | `web/src/router/index.js:95` | Token 过期后不会重新验证 | 在 401 响应时重置 `tokenVerified = false` |
| 5 | `Negotiations.vue` 编辑模式仅创建不更新 | `web/src/views/Negotiations.vue:120-129` | 编辑谈判记录会创建重复数据 | `handleSubmit` 中增加 `isEdit` 判断调用 `negotiationApi.update`；API service 补充 `negotiation.update` 和 `negotiation.delete` |
| 6 | `Settings.vue` 使用 raw `fetch()` | `web/src/views/Settings.vue:101` | 绕过 axios 拦截器，生产环境 URL 不匹配 | 改用 `projectApi.get()` 或 `api.get()` |
| 7 | `Settings.vue` 密码修改为 stub | `web/src/views/Settings.vue:116-128` | 仅前端验证，不调用 API | 调用 `authApi.changePassword()` |
| 8 | `Settings.vue` 公司信息保存为 stub | `web/src/views/Settings.vue:112-114` | 仅显示"保存成功"，无 API 调用 | 调用 `tenantApi.update()` |
| 9 | `Map.vue` resize 监听器未移除 | `web/src/views/Map.vue:312` | 内存泄漏 | `onUnmounted` 中 `window.removeEventListener('resize', renderMap)` |
| 10 | `Map.vue` 仍为 Canvas 占位 | `web/src/views/Map.vue:186-255` | 非真实地图，Leaflet 已安装但未使用 | 集成 Leaflet 或高德地图 |
| 11 | Docker 默认弱密码 | `docker/docker-compose.yml:9-10,26` | 环境变量缺失时使用 `demolition123`/`redispass` | 移除默认值，改为必填 |
| 12 | 数据库/Redis 端口暴露 | `docker/docker-compose.yml:15,30` | 生产环境不应暴露到宿主机 | 生产环境移除 ports 映射 |

### 🟡 中等优先级

| # | 问题 | 文件:行 | 说明 |
|---|------|---------|------|
| 13 | Prisma 中间件抛出普通 Error | `server/src/db/index.js:15-19` | P2002/P2025 错误应转为 `AppError`/`ValidationError` |
| 14 | `generateRandomString` 使用 Math.random() | `server/src/utils/jwt.js` | 应改用 `crypto.randomBytes()` |
| 15 | 每次认证请求更新 lastLoginAt | `server/src/middleware/auth.js:63-66` | 过度 DB 写入，应仅在登录时更新 |
| 16 | 前端客户端分页 | 多个 Vue 视图 | 加载 1000 条记录后客户端过滤，无法扩展 |
| 17 | 项目统计 N+1 查询 | `server/src/routes/project.js:265-338` | 加载全部记录后 JS 聚合，应使用数据库聚合 |
| 18 | 配额管理未实现 | 全局 | TenantQuota 模型存在但无执行代码 |
| 19 | 套餐过期未检查 | 全局 | Tenant.expiresAt 存在但认证中间件未校验 |
| 20 | 错误格式仍有不一致 | 多处 | `tenant.js` 仍返回 `{ code: 1 }` |
| 21 | 无 .dockerignore | 项目根目录 | 构建上下文包含 node_modules/.env/.git |
| 22 | 容器以 root 运行 | Dockerfile.server | 应添加 `USER node` |
| 23 | 备份无加密 | `docker/backup.sh` | 数据库备份应加密存储 |
| 24 | survey/negotiation 缺少 Zod 验证 | `survey.js`, `negotiation.js` | POST/PUT 无输入验证 |
| 25 | 前端无 token 刷新机制 | `api.js`, `router/index.js` | Token 过期直接跳转登录 |

### 🟢 低优先级

| # | 问题 | 说明 |
|---|------|------|
| 26 | 代码重复 | statusText/formatTime/pagination 在多个视图重复 |
| 27 | 测试覆盖率低 | 仅 ~15%，10 个路由无测试 |
| 28 | 无 CI/CD | 无自动化构建/测试/部署 |
| 29 | 无 APM/监控 | 无 Prometheus/Grafana |
| 30 | 工作流引擎不完整 | 仅 CRUD，无节点流转/审批逻辑 |

---

## 四、评分对比

| 维度 | 首次审核 | 本次审核 | 变化 | 说明 |
|------|----------|----------|------|------|
| 架构设计 | 6.5/10 | 7.0/10 | ↑ 0.5 | 权限中间件完善（requireResourceAccess），项目成员管理完整 |
| 代码质量 | 5.0/10 | 6.5/10 | ↑ 1.5 | 修复 3 个运行时 Bug，统一错误格式，结构化日志 |
| 功能完整性 | 7.0/10 | 7.5/10 | ↑ 0.5 | 协议/放款竞态条件修复，删除保护完善 |
| 安全性 | 5.5/10 | 6.5/10 | ↑ 1.0 | 权限检查全覆盖，通知跨用户问题修复，租户隔离部分修复 |
| 商用成熟度 | 4.0/10 | 4.5/10 | ↑ 0.5 | Jest 配置新增，但 CI/CD/监控仍缺失 |
| **总计** | **5.6/10** | **6.4/10** | **↑ 0.8** | |

---

## 五、剩余风险矩阵

| 风险 | 可能性 | 影响 | 等级 | 缓解措施 |
|------|--------|------|------|----------|
| 前端启动崩溃（__dirname） | 高 | 中 | 🔴 高 | P0-1 vite.config.js 修复 |
| 跨租户用户数据泄露 | 中 | 严重 | 🔴 高 | P0-2/3 user.js tenant.js 增加租户隔离 |
| Token 过期不检测 | 中 | 中 | 🟡 中 | P0-4 router 中 401 时重置 tokenVerified |
| 谈判编辑创建重复 | 高 | 低 | 🟡 中 | P0-5 补充 update API 和前端逻辑 |
| Map 内存泄漏 | 低 | 低 | 🟢 低 | P0-9 onUnmounted 移除监听器 |
| Docker 默认密码 | 低 | 严重 | 🟡 中 | P0-11 移除默认值 |

---

## 六、下一步建议

### 立即修复（今天）
1. **修复 `vite.config.js` 的 `__dirname`** — 这是启动阻塞问题
2. **修复 `user.js` 和 `tenant.js` 的租户隔离** — 这是最严重的安全漏洞
3. **修复 `Negotiations.vue` 编辑逻辑** — 功能 bug

### 本周修复
4. 重置 `tokenVerified` 机制
5. 修复 `Settings.vue` stub 函数
6. 修复 `Map.vue` 内存泄漏
7. Docker 安全加固（移除默认密码、端口暴露）

### 本月修复
8. Prisma 中间件错误转换
9. 服务端分页替代客户端分页
10. 项目统计使用数据库聚合
11. 配额管理和套餐过期检查
12. 补充 survey/negotiation 的 Zod 验证
13. Token 刷新机制

---

*本次审核验证了首次报告中 7 个 P0 问题中的 4 个已修复，16 个 P1 问题中的 3 个已修复。总体评分从 5.6 提升至 6.4。仍有 1 个启动阻塞 Bug 和 2 个严重安全漏洞需要立即处理。*
