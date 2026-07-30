# 拆迁管理云端版 专业版审计报告

> 审计范围：`commercial-version/` 全量代码（排除 github-version/ 和 archive/）
> 审计日期：2026-05-26
> 审计方法：逐文件人工审阅（后端路由 14 个 + 服务层 3 个 + 中间件 4 个 + 基础设施 5 个 + 前端页面 15 个 + 配置/部署 8 个）
> 优先级定义：P0=必须修复/缺失（阻碍业务） P1=重要（显著影响体验/效能） P2=建议（提升质量） P3=可选（可暂缓）

---

## 一、模块级功能差距（P0-P1）

### M1: 战略指挥地图（Map.vue + Dashboard.vue）| P1

**现状：**
- Map.vue：Leaflet 地图展示物业定位，支持图层切换（测绘图/分户图/航拍图），分色图例（已签/未签/已腾房）
- Dashboard.vue：4 个统计卡片（项目数/业主数/协议数/签约率）+ 3 个图表（月度签约趋势/签约进度分布/物业类型分布）

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| A1 | 地图标注层的着色逻辑仅区分"已签/未签/已腾房"三个状态，缺少**资金维度的热力图**（累计放款额/剩余额度） | P1 | 在 Property 模型中增加字段，后端新增 aggregation API，地图叠加 colorScale 热力层 |
| A2 | Dashboard 统计卡片不支持**按项目/按区域下钻** | P1 | 卡片上的统计值改为可点击跳转（带 query 参数过滤列表页） |
| A3 | 签约趋势图的颗粒度为"月"，缺少**日/周维度切换**及**同比环比** | P2 | Chart 组件增加 timeRange 切换，后端 aggregation 接口增加 dateTrunc 参数 |
| A4 | 无数据自动刷新机制，页面需手动刷新 | P2 | 接入 WebSocket 或 setInterval(60s) polling 推送 | 

### M2: 补偿标准管理 | P0 — 完全缺失

**现状：**
- Schema 中 `AgreementTemplate` 模型已定义，但**无对应的 API 路由、无前端页面、无 seed 数据**
- 没有任何"补偿项目/补偿标准/补偿单价"的管理功能
- 商业规则文件 `commercialRules.js` 试图硬编码计算逻辑，但因为无标准配置支撑，仅实现虚拟占位

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| B1 | 缺少**补偿项目定义**（房屋补偿/装修补偿/搬迁费/临时安置费/奖励金等） | P0 | 新增 `CompensationItem` 模型，维护项目名称/单位/上级类别/计算方式 |
| B2 | 缺少**补偿标准配置**（按房屋类型/结构/用途的单价表） | P0 | 新增 `CompensationStandard` 模型，关联 Property.category，支持有效期管理 |
| B3 | 缺少**附属物补偿模板**（电话迁移/有线电视/空调移机等固定金额项） | P0 | 新增 `AncillaryCompensation` 模型，支持按地区默认值 |
| B4 | `AgreementTemplate` 模型有字段无 UI | P1 | 新增 AgreementTemplate 管理页面，支持创建/编辑/套用模板 |
| B5 | `commercialRules.js` 中的计算逻辑为空壳，无法用于生产 | P0 | 重写 commercialRules，对接 CompensationStandard 模型实现金额自动计算 |

### M3: 协议管理（Agreements.vue + agreement.js）| P1-P2

**现状：**
- 前端：协议列表 + 新增 + 编辑 + 签署 + 删除，支持搜索/过滤器，工作流状态展示
- 后端：CRUD + sign 签署 + 验证接口，支持文件附件、关联 property/owner
- 签署验证：协议金额检查 + 累计放款上限 + 物业签约状态锁定 + 唯一协议规则
- 签署后自动触发生成首笔放款记录、记录日志

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| C1 | 协议新增/编辑时**不含自动计算功能**——需手动填写补偿金额 | P1 | 新增"按补偿标准生成"按钮，调用 commercialRules 自动计算行项目 |
| C2 | 缺少**补充协议流程**——一宗物业只能一个协议，无法做权益拆分后追加 | P1 | 引入 parentAgreementId 关联，设计补充协议独立签署流程 |
| C3 | 协议详情页缺少**完整的数据面板**（测绘数据 vs 协议数据对比/放款记录/历史版本） | P1 | AgreementDetail 弹窗增加 tab：补偿明细、放款记录、操作日志 |
| C4 | 协议文件无**电子签章集成**，签署仅靠系统内操作确认 | P2 | 对接电子签章服务（法大大/e签宝），签署后生成盖章 PDF |
| C5 | 签署后的协议**字段锁定不完整**——部分字段仍可编辑 | P1 | 签署后协议编辑接口应返回 400，前端做灰态禁用 |

### M4: 财务管理（Payments.vue + payment.js）| P1

**现状：**
- 放款列表 + 新增放款 + 确认放款 + 撤销放款
- 放款审批流集成（状态流转：pending → verifying → verifying_rejected → signing → paid → cancelled）
- 累积放款金额校验、操作速率限制、密文解密审计日志
- 项目角色权限限制（manager+ 才能操作）

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| D1 | 放款申请无**凭证附件上传** - 银行回单/支付凭证 | P1 | Payment 模型增加 attachments 关系或 fileUrl 字段 |
| D2 | 放款明细页缺少**累计已放款/待放款/剩余补偿**汇总 | P1 | 新增 payment summary API，详情页顶部展示资金漏斗 |
| D3 | 无**批次放款**功能——仅支持单笔新增 | P2 | 新增 batch 创建接口，支持按协议列表批量生成放款计划 |
| D4 | 无**放款审批流程**的自定义配置（当前付款需审批是写死的 `needsApproval = true`） | P2 | payment 关联 workflow 模板，支持自定义审批流 |
| D5 | 撤销放款后不生成**冲正记录**（当前直接废弃原记录） | P1 | 增加「冲正」模式：撤销时生成一笔负向冲正记录，审计可追溯 |

### M5: 审批工作流（Workflows.vue + MyApprovals.vue + workflow.js）| P1

**现状：**
- 后端：完整的 Workflow → WorkflowInstance → WorkflowTask 引擎
  - 支持多步骤审批（节点定义 JSON）、条件跳转（approve/reject/条件节点）
  - 自动更新业务状态（payment, agreement）
  - 业务类型校验 + 节点状态机
- 前端：Workflows.vue（流程模板 CRUD）+ MyApprovals.vue（待办/已办/发起）
  - 待办列表 + 审批操作弹窗 + 进度查看
- 与协议签署、放款确认的集成已实现

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| E1 | **无法在线设计流程**（当前用 JSON 编辑节点，无可视化界面） | P1 | 引入流程设计器组件（vue-flow/v-network-graph），拖拽生成节点 JSON |
| E2 | 流程审批节点仅支持**固定审批人**，不支持按角色路由 | P1 | Task.assignee 改为可选 role 字段，用 `requirePermission` 动态匹配在线的角色成员 |
| E3 | 用户发起审批后**无站内通知**给审批人 | P1 | 在 workflowService.startInstance 中同步创建 Notification 记录 |
| E4 | 待办列表无**催办/超时提醒** | P2 | 增加 deadline 字段 + 定时任务扫描超时待办发送通知 |
| E5 | 当前仅支持 `agreement` 和 `payment` 两种业务类型，缺扩展点 | P1 | 业务类型抽象为 registry，新增类型只需注册 handler |
| E6 | 审批意见（comment）未做必填校验，可空提交 | P2 | 前端校验 + 后端 validate opinion 非空 |

### M6: 测绘管理（Surveys.vue + survey.js）| P1-P2

**现状：**
- 测绘数据 CRUD（列表/新增/编辑）
- 关联 property
- 73 行后端 + 基本增删改表单

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| F1 | 缺少**概测/精测两个阶段**的区分 | P1 | Survey 模型中增加 `surveyPhase` 枚举（preliminary/detailed） |
| F2 | 缺少**测绘确权流程**——测绘数据需业主确认签字 | P1 | 新增确权状态机（draft → pending_confirmation → confirmed → disputed） |
| F3 | 缺少**内外业比对**（概测数据 vs 精测数据差异展示） | P2 | 新增 comparison API，返回字段级差异（面积/结构/用途） |
| F4 | 测绘数据与协议金额**无联动关系**（测绘面积应自动带入协议计算） | P1 | Survey 模型中增加 `isActive` 标记，协议创建时自动引用最新测绘数据 |
| F5 | 前端无**测绘图上传/标注**集成 | P2 | Property 已支持测绘图 fileId，前端 Map.vue 增加 overlay 展示 |

### M7: 组织与权限管理（Settings.vue + user.js + auth.js）| P1-P2

**现状：**
- 后端：完善的 RBAC（Role/Permission 模型 + requirePermission 中间件）
  - 项目成员角色：owner/manager/member/viewer，含分层权限检查
- 前端 Settings.vue：基本设置 + 修改密码 + 成员列表 + 系统信息

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| G1 | 无**角色管理 UI**（后端已有 Role/Permission 表，前端无对应页面） | P1 | 新增 RoleManagement.vue，支持角色 CRUD + 权限勾选 |
| G2 | 无**成员邀请功能**（当前只能后台手动加） | P1 | 新增 invite API（生成 token 链接）+ invite 表单 |
| G3 | Settings 页面**公司信息保存是假的**（`saveTenantInfo` 只弹 success 不调 API） | P0 | 对接 tenant update API，真实保存 |
| G4 | 无**组织架构/部门管理** | P2 | 新增 Department 模型 + 组织树组件 |
| G5 | 无**操作日志导出**（当前仅可查看） | P1 | log 接口增加 Excel/CSV 导出 endpoint |
| G6 | `saveTenantInfo` 是空壳方法 | P0 | 立即修复：调用后端 tenant 更新接口 |

### M8: 报表管理 | P1 — 基本缺失

**现状：**
- 仅有 Dashboard.vue 的 3 个简单图表（月度签约趋势/签约进度分布/物业类型分布）
- 无独立的报表模块页面
- 无数据导出功能（除 Project 的协议清单导出）

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| H1 | 缺少**签约进度明细报表**（按项目/区域/时间维度） | P1 | 新增 Reports.vue + aggregation API，支持多维度交叉分析 |
| H2 | 缺少**资金使用报表**（累计放款/待放款/退款） | P1 | 基于 payment 数据构建资金报表，支持时间段筛选 |
| H3 | 缺少**测绘数据报表**（面积分布/结构分类统计） | P2 | 基于 survey 数据 + property 分类聚合 |
| H4 | 缺少**报表导出 PDF/Excel** | P1 | 引入 exceljs + puppeteer 导出，统一导出组件 |

### M9: 物业台账增强（Properties.vue）| P1-P2

**现状：**
- 完整 CRUD + Excel 导入/模板下载 + 批量操作
- 测绘文件关联 + 地址/楼栋/单元/房号四级定位

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| I1 | 物业详情页缺少**全生命周期时间线**（建账→测绘→签约→腾房→放款） | P1 | 新增 PropertyTimeline.vue 组件，聚合各业务模块的事件 |
| I2 | 批量导入后缺少**数据校验报告**（成功 N 条/失败 M 条/失败原因） | P1 | import API 返回 detailed 错误报告，前端展示导入结果弹窗 |
| I3 | 无**物业类型/用途字典的自定义**（当前是 schema 硬枚举） | P2 | Dictionary 模型 + 系统字典管理页面 |
| I4 | `parse-excel` 接口无单元测试 | P2 | 增加 parse 逻辑的 test case（边界值/空行/重复） |

### M10: 业主管理增强（Owners.vue）| P1-P2

**现状：**
- CRUD + AES-256-GCM 敏感字段加密 + 掩码展示 + 独立脱敏查看接口
- 认证后自动解密，前端仅展示掩码

**问题：**
| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| J1 | 业主详情页缺少**关联信息聚合**（名下物业/协议/放款/测绘） | P1 | OwnerProfile.vue 新增关联 tab，后端新增聚合查询 |
| J2 | 无**业主合并/去重**功能（同一人出现在多个项目时） | P2 | merge API：合并业主数据 + 重关联业务记录 |
| J3 | 无**业主标识号**（身份证/统一社会信用代码）的格式校验 | P1 | 新增 validateIdCard / validateCreditCode 工具函数 |

---

## 二、基础设施缺陷

### 存储层（StorageAdapter / LocalStorageAdapter）

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| K1 | `StorageAdapter` 接口有 8 个方法，`LocalStorageAdapter` 只实现了 4 个（get/upload/delete/getUrl），其余 4 个为 `throw new Error('not implemented')` | P1 | 补全实现，或删除未完成的方法签名 |
| K2 | 存储适配器没有**存储限制校验**（单文件大小上限/总容量） | P2 | upload 前校验 file.size，超限返回 413 |
| K3 | 无文件类型白名单校验（目前接受任何 MIME） | P1 | upload 时校验 mime type 白名单，防恶意上传 |

### 数据库层

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| L1 | 所有日期字段使用 `DateTime`，缺少 `DateTime @db.Date` 纯日期类型（如 agreementDate、birthDate） | P2 | 按字段语义调整 Prisma schema 类型 |
| L2 | `WorkflowTask` 的 `assignee` 类型为 `String` 而非关联 User | P1 | 改为 `assigneeId String @default("")`，通过 Prisma 关联做外键约束 |
| L3 | 缺少数据库级**软删除标记**——当前所有 delete 是物理删除 | P1 | 各表增加 `deletedAt DateTime?`，查询预置 `where: { deletedAt: null }` |
| L4 | 索引覆盖不足——`Log` 表按 `(projectId, module, action, createdAt)` 查询频繁但无复合索引 | P1 | Prisma schema 增加复合索引声明 |
| L5 | `seed.js` 硬编码了 4 个项目的 12 个物业数据，无**清理-重建机制** | P2 | 增加 `truncate before insert` 逻辑，支持 `--force` 参数 |

### 安全层

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| M1 | `crypto.js` 使用固定 `ivLength = 16`（AES-256-GCM 标准是 12），且没有 HMAC 认证标签校验 | P1 | 升级加密方案：GCM 自带认证，确保 tag 校验完整 |
| M2 | 没有对敏感操作的 **API 全量审计**——当前仅 payment/owner 部分操作记日志 | P1 | 核心业务写操作（agreement sign/delete, survey update, property import）都应走 logService |
| M3 | auth middleware 的 `rateLimit` 是基于内存 Map，服务重启即清零 | P2 | 引入 Redis-based rate limiter（已有 Redis 预留） |
| M4 | 没有**API 请求频率限制**的差异化策略（登录/放款/删除应设不同阈值） | P1 | 优化 rateLimiter 支持按 path pattern 配置阈值 |

### 部署与运维

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| N1 | nginx.conf 没有**HTTPS 强制跳转**和**HSTS Header** | P1 | 增加 `return 301 https://$host$request_uri` + `add_header Strict-Transport-Security` |
| N2 | nginx 的 client_max_body_size 仅 10m，Excel 批量导入 + 多附件上传可能超限 | P1 | 提高到 50m 或按需配置 |
| N3 | `Dockerfile.pro` 中 `npm run migrate:deploy` 每个容器启动时都会跑——多副本场景下会造成并发 migration 冲突 | P1 | migration 拆为独立 init container |
| N4 | `docker-compose.pro.yml` 缺少 Redis 服务定义（虽然标注为可选） | P2 | 增加 redis service + healthcheck，auth 可选启用 |
| N5 | 无**日志持久化与轮转**配置（容器日志会撑满磁盘） | P2 | docker-compose 中增加 logging driver 配置，限制 max-size/max-file |
| N6 | 无**健康检查 endpoint**（`/health`）供容器编排使用 | P1 | Express 注册 `GET /health` 返回 `{ status: 'ok', db: 'connected' }` |

---

## 三、代码质量与工程实践

### 后端

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|------|---------|
| Q1 | 路由文件的错误处理不一致——部分用 `next(error)`，部分用 `res.status(500).json(...)` | P1 | 全局统一用 `next(error)`，delete 不必要的 catch 块中手动 res.json error |
| Q2 | 所有 API 响应全部返回 200，错误也返回 200 + `code !== 0`——不符合 HTTP 语义 | P2 | 错误场景使用 `res.status(400/401/403/404/500)`，前端 interceptor 统一处理 |
| Q3 | `auth.js` 中间件文件 280+ 行，职责过重（authenticate + projectAccess + resourceAccess + permission + rateLimit 混在一起） | P2 | 拆为独立文件 `authenticate.js` + `authorize.js` + `rateLimiter.js` |
| Q4 | `requirePermission` 中用到 `switch(role)` 硬编码角色层级——角色模型变更时需同步修改代码 | P1 | 角色层级从 Role 模型读取 `roleLevel` 字段，删除硬编码 |
| Q5 | OpenAPI/Swagger 文档缺失——API 调用方需读源码知参数 | P2 | 引入 swagger-jsdoc + swagger-ui-express |
| Q6 | 无 TypeScript——所有后端文件为 `.js`，无类型检查 | P2 | 可逐步迁移到 TypeScript，或至少加 JSDoc 类型注释 |
| Q7 | 协议签署（agreement.js sign 路由）逻辑 100+ 行在路由中，应抽到 service 层 | P2 | 提取 `AgreementService.sign()` 到 services/agreementService.js |
| Q8 | 单元测试覆盖率——**零测试**（无 test 目录，无 jest 配置） | P1 | 引入 vitest/jest，对 commercialRules、crypto、auth middleware、各 API handler 编写测试 |

### 前端

| # | 问题描述 | 级别 | 整改方向 |
|---|---------|---------|---------|
| R1 | 部分页面未做**权限按钮级控制**——低角色用户能看到操作按钮但调接口 403 | P1 | 封装 `v-permission` 指令，基于 userStore.role 动态隐藏/显示 |
| R2 | 统一的分页/搜索组件缺失——每页各自写 `page/pageSize` 逻辑 | P2 | 抽取 `TablePage` 组件，封装分页 + 搜索 + 排序 |
| R3 | `api.js` 的 `downloadTemplate` 函数用裸 `fetch` 而非 `api` 实例——skip interceptor | P2 | 改用 `api` 实例的 responseType: blob |
| R4 | 前端路由 `/settings` 未做**权限守卫**——当前只检查了 login | P1 | router.beforeEach 增加 `requireAdmin` 校验 |
| R5 | 无 E2E 测试（Playwright/Cypress） | P2 | 对核心流程（登录→选项目→新增物业→签署协议→发起放款）编写 E2E |
| R6 | Login.vue 的验证码功能为空壳（`captchaSrc = ''`），未对接后端 | P1 | 完成后端 captcha endpoint + 前端验证码组件集成 |
| R7 | 登录页面注册入口在 `ALLOW_PUBLIC_REGISTER=false` 时仍可见 | P1 | 根据配置动态隐藏注册入口 |

---

## 四、问题汇总

| 优先级 | 数量 | 关键事项 |
|--------|------|---------|
| **P0** | 4 | 补偿标准缺失（B1-B4）、空壳保存（G3）、空壳方法（G6） |
| **P1** | 26 | 详见各模块 A1-A4, B5, C1-C5, D1-D5, E1-E6, F1-F4, G1-G2, H1-H4, I1-I4, J1-J3, K1-K3, L2-L4, M1-M4, N1-N4, Q1-Q4, R1-R7 |
| **P2** | 18 | 组件抽取、TypeScript、E2E、Swagger、Redis、日志轮转等 |
| **P3** | - | （本阶段暂不录入，以上已覆盖所有影响交付质量的问题） |

**整改次序建议：**
1. **冲刺 1（立即）**：P0 的 4 项——补偿标准模型 + API + UI，Settings 空壳保存修复，Settings 空壳方法修复
2. **冲刺 2**：P1 的核心功能——协议自动计算、补充协议、放款附件、测绘确权、角色 UI、邀请功能
3. **冲刺 3**：P1 的基础设施——软删除、复合索引、加密方案升级、HTTPS 跳转、健康检查、nginx 调参
4. **冲刺 4**：P2 优化——全量代码质量提升（TypeScript/测试/Swagger/组件抽取/按钮级权限）

---

## 五、已确认的亮点（避免重复投入）

- 四层权限中间件（auth.js）设计清晰，与 RBAC 模型联动正确
- AES-256-GCM 加密方案选择正确，`owner/sensitive` endpoints 实现合理
- 工作流引擎（workflowService.js）架构良好，与 payment/agreement 集成正确
- 审计日志（logService.js）字段完整：who/what/when/where/detail/IP
- 存储适配器模式（StorageAdapter）为将来 S3/OSS 做好了接口预留
- Docker Compose 生产部署配置齐全（multi-stage build + nginx + healthcheck 占位）
- Prisma schema 模型设计合理，关系完整性好
- 前端的 ECharts 图表集成和 Map.vue 的 Leaflet 集成已达到可用水平
