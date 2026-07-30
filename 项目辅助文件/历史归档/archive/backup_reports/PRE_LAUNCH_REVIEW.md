# 上线前审核报告

审核日期：2026-05-21  
审核范围：当前目录源码、测试、构建、依赖安全与 Docker 部署配置  
审核结论：暂不建议生产上线。当前基础质量门禁已经明显改善，但仍存在附件匿名访问、跨租户数据读取、用户/租户接口越权、工作流实例越权启动、生产部署暴露面和前端 `xlsx` 高危依赖等上线拦截项。

## 1. 验证结果

| 检查项 | 结果 | 说明 |
|---|---|---|
| 后端 lint | 通过 | `server npm run lint:check` 无错误输出 |
| 前端 lint | 通过 | `web npm run lint:check` 无错误输出 |
| 后端测试 | 通过 | 4 个测试套件、41 个用例全部通过 |
| 前端构建 | 通过 | 构建成功，但仍有大包告警 |
| 后端生产依赖审计 | 通过 | `npm audit --omit=dev --registry=https://registry.npmjs.org` 显示 0 vulnerabilities |
| 前端生产依赖审计 | 未通过 | `xlsx` 存在 1 个 high severity 漏洞且无官方修复版本 |

## 2. 放行结论

| 级别 | 结论 |
|---|---|
| 演示环境 | 可以 |
| 内部受控试点 | 有条件可以，需禁用外网、限制测试数据、限制附件敏感信息 |
| 生产上线 | 不建议 |
| 涉及真实身份证、合同、银行账号的生产环境 | 禁止上线，需先修复 P0 |

## 3. P0 上线拦截项

### P0-1 附件接口存在匿名读取与越权删除风险

证据：

- `server/src/routes/attachment.js:53` 附件列表没有认证，也没有项目权限校验。
- `server/src/routes/attachment.js:151` 附件详情没有认证和授权。
- `server/src/routes/attachment.js:163` 下载只做认证，不校验该附件所属项目是否可访问。
- `server/src/routes/attachment.js:178` 删除只做认证，不校验项目权限。
- `server/src/routes/attachment.js:199` 批量删除只做认证，可删除任意已知 ID 的附件。
- `server/src/routes/attachment.js:86` 上传使用 `requireProjectAccess()`，但该路由文件没有 `router.use(authenticate)`，正常上传链路可能因 `req.tenant` 缺失而失败。

影响：

附件很可能包含协议、身份证、银行卡、测绘资料等敏感信息。该问题是生产上线的最高风险。

建议：

1. 在附件路由顶部添加 `router.use(authenticate)`。
2. 列表接口增加 `requireProjectAccess()`。
3. 详情、下载、删除、批量删除改用附件资源级授权。
4. 批量删除只允许删除当前用户可访问项目下的附件。
5. 不要通过 `/uploads` 静态目录裸露文件，下载统一走鉴权接口。

### P0-2 多个列表接口仍只信任前端传入的 `projectId`

证据：

- `server/src/routes/property.js:42`
- `server/src/routes/owner.js:39`
- `server/src/routes/agreement.js:28`
- `server/src/routes/payment.js:27`
- `server/src/routes/survey.js:10`
- `server/src/routes/negotiation.js:10`
- `server/src/routes/workflow.js:10`
- `server/src/routes/workflow.js:80`
- `server/src/routes/attachment.js:53`

影响：

只要知道或猜到其他项目 ID，就可能读取其他项目列表数据。对于多租户 SaaS，这是核心隔离失效。

建议：

所有列表接口必须先执行 `requireProjectAccess()`，或者在查询前通过 `projectId` 验证 `project.tenantId === req.tenant.id` 且当前用户是项目成员。

### P0-3 租户接口可跨租户读取项目和用户列表

证据：

- `server/src/routes/tenant.js:9` 查询任意租户基础信息只要求登录。
- `server/src/routes/tenant.js:40` 查询任意租户项目列表只要求登录。
- `server/src/routes/tenant.js:54` 查询任意租户用户列表只要求登录。

影响：

任意登录用户可通过租户 ID 枚举其他公司的项目和用户。即使不含密码，也属于企业数据泄露。

建议：

这些接口应强制 `req.tenant.id === req.params.id`，或仅系统管理员可跨租户访问。普通租户用户只能读取自身租户。

### P0-4 用户接口存在跨租户读取/修改/删除风险

证据：

- `server/src/routes/user.js:32` 按 ID 查询用户不校验 `tenantId`。
- `server/src/routes/user.js:53` 更新用户不校验 `tenantId`，也不限制只能改自己或管理员改同租户用户。
- `server/src/routes/user.js:65` 删除用户不校验 `tenantId` 和管理员权限。

影响：

任意登录用户可能读取、修改、删除其他租户用户资料。

建议：

1. 查询用户时强制 `tenantId: req.tenant.id`。
2. 修改用户需满足“本人”或“同租户管理员”。
3. 删除用户需同租户管理员权限，并禁止删除租户最后一个管理员。

### P0-5 工作流实例启动和查询绕过项目访问校验

证据：

- `server/src/routes/workflow.js:58` 创建工作流实例只按 workflow ID 查库，没有校验当前用户是否能访问该工作流所属项目。
- `server/src/routes/workflow.js:80` 查询实例只按传入 `projectId` 过滤，没有项目访问校验。

影响：

可对其他项目工作流启动实例或读取实例数据。

建议：

创建实例前对 workflow 资源执行项目访问校验；查询实例前对 `projectId` 执行 `requireProjectAccess()`。

### P0-6 `requireResourceAccess()` 对不存在资源放行，导致错误语义不稳定

证据：

- `server/src/middleware/auth.js:196` 资源不存在时执行 `return next()`。

影响：

后续 `update/delete` 会交给 Prisma 抛错，表现为 500 或非统一错误，而不是明确 404。上线后会增加故障排查成本。

建议：

资源不存在时直接返回 404，或把资源挂到 `req.resource` 供后续复用，避免二次查询。

### P0-7 前端生产依赖 `xlsx` 存在高危漏洞且无修复版本

证据：

- `web/package.json:24` 使用 `xlsx`。
- `web/src/views/Properties.vue:153` 在浏览器端解析 Excel。
- `npm audit --omit=dev --registry=https://registry.npmjs.org` 报告 `xlsx` high severity，包含 Prototype Pollution 与 ReDoS，且 `No fix available`。

影响：

用户上传恶意 Excel 文件可能造成前端卡死或触发依赖漏洞。由于无修复版本，不能仅升级解决。

建议：

优先替换为维护状态更好的解析库，或将 Excel 解析移到后端受控环境并设置大小、sheet 数、行数、超时和任务隔离。上线前至少限制导入文件来源和大小，并加入安全提示。

## 4. P1 高优先级问题

| 问题 | 证据 | 建议 |
|---|---|---|
| 编号生成仍可能并发重复 | 协议/放款在事务内仍是 `count + 1`，未加锁或唯一重试 | 使用数据库序列、独立编号表加行锁，或唯一约束冲突重试 |
| Docker 仍暴露数据库和 Redis | `docker/docker-compose.yml:14`、`:29` | 生产环境移除 5432/6379 端口映射 |
| Docker 仍有默认弱密码 | `docker/docker-compose.yml:10`、`:26`、`:44`、`:45` | 去掉默认值，缺少环境变量时启动失败 |
| 后端 API 端口直接暴露 | `docker/docker-compose.yml:53` | 生产只暴露 Nginx，backend 仅内网访问 |
| 容器未设置非 root 用户 | `docker/Dockerfile.server`、`docker/Dockerfile.web` | 使用非 root 用户、最小权限运行 |
| 前端包体仍偏大 | build 输出 `index` 约 1.23MB、`Dashboard` 约 1.04MB | 拆分 Element Plus/ECharts/xlsx，按需加载 |
| localStorage 保存 token | `web/src/services/api.js` 从 localStorage 取 token | 评估 httpOnly refresh token + 短期 access token |

## 5. 已改善项

| 改善项 | 状态 |
|---|---|
| 后端 lint 修复 | 已通过 |
| 前端 lint 修复 | 已通过 |
| 测绘创建接口未定义变量 | 已修复 |
| 工作流字段名与 Prisma schema 不一致 | 已修复为 `dataType/dataId/currentNode` |
| 通知单条标记/删除跨用户操作 | 已改为按 `id + userId` 更新/删除 |
| 草稿协议创建即标记物业 signed | 已移除，签署后再更新物业状态 |
| 后端现有测试 | 41 个用例全部通过 |

## 6. 建议上线前检查清单

生产上线前至少完成：

1. 修复所有 P0。
2. 为附件、租户、用户、列表接口、工作流实例补充越权测试。
3. 生产 compose 去掉 DB/Redis/API 暴露端口和默认密码。
4. 配置 HTTPS、真实域名 CORS、强 JWT_SECRET、强 ENCRYPTION_KEY。
5. 替换或隔离 `xlsx`。
6. 备份脚本做加密、异地存储和恢复演练。
7. 增加基础监控：进程、HTTP 5xx、数据库连接、磁盘、上传目录容量。

## 7. 最终意见

当前代码已经从“明显无法过质量门禁”提升到“基础检查可通过”，但仍不满足生产上线要求。尤其是附件、租户、用户和列表接口的访问控制问题，属于真实数据上线的红线。建议先完成 P0 修复并补充对应自动化测试，再进行第二轮上线审核。
