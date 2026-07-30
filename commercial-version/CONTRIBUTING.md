# 贡献指南

感谢您对拆迁云项目的关注！本文档描述了参与贡献的流程。

## 开发环境准备

```bash
git clone <repository-url>
cd demolition-cloud/commercial-version

# 后端
cd server
npm install
cp .env.example .env  # 按需修改
npm run db:generate
npm run dev

# 前端（另开终端）
cd web
npm install
npm run dev
```

## 代码规范

### 通用

- 缩进：2 空格
- 换行符：LF
- 文件末尾保留空行
- 中文注释，英文标识符

### 后端（Node.js + ES Modules）

- 使用 `import/export`，不使用 `require`
- 异步操作使用 `async/await`，避免 Promise 链
- 错误处理：路由层 `try/catch + next(error)`，由 errorHandler 统一处理
- API 响应格式统一：
  ```js
  // 成功
  res.json({ code: 0, data: ..., message: '...' })
  // 失败（code 与 HTTP 状态码一致）
  res.status(400).json({ code: 400, message: '参数错误' })
  ```
- 敏感字段（身份证号、银行卡号等）必须经过 `crypto.js` 加密后落库
- 写操作必须调用 `logOperation` 记录审计日志

### 前端（Vue 3 + Composition API）

- 使用 `<script setup>` 语法
- 状态管理使用 Pinia
- API 调用通过 `services/api.js` 封装，不直接使用 axios
- 表单验证使用 Element Plus 的 `el-form` + `rules`
- 权限控制使用 `v-permission` / `v-role` 自定义指令

### Prisma Schema

- 模型名使用 PascalCase，表名使用 snake_case（`@@map`）
- 字段名使用 camelCase，列名使用 snake_case（`@map`）
- 所有外键关系必须显式声明 `onDelete` 行为
- 金额字段使用 `Decimal @db.Decimal(14, 2)`

## 提交规范

使用 [Conventional Commits](https://www.conventionalcommits.org/) 格式：

```
<type>(<scope>): <subject>

<body>

<footer>
```

### type 列表

- `feat`：新功能
- `fix`：缺陷修复
- `refactor`：重构（不改变外部行为）
- `perf`：性能优化
- `docs`：文档
- `test`：测试
- `chore`：构建/工具链
- `security`：安全相关

### 示例

```
feat(payment): 新增放款冲正接口，保留审计流水

fix(attachment): 修复下载降级路径拼接错误导致 404

security(crypto): 敏感字段加密 IV 改为 12 字节符合 NIST 规范
```

## PR 流程

1. Fork 本仓库
2. 基于 `main` 创建特性分支：`git checkout -b feat/your-feature`
3. 提交代码，确保：
   - `npm test`（后端）通过
   - `npm run lint`（前后端）通过
   - `npm run build`（前端）通过
4. 创建 PR，描述：
   - 改动内容
   - 改动原因
   - 测试方式
   - 是否影响现有功能（Breaking Changes）

## 测试要求

- 新增 API 路由必须补充对应的 `tests/route.security.test.js` 断言
- 修复 bug 必须补充回归测试
- 安全相关改动必须有 `commercialSecurity.test.js` 覆盖

## 分支策略

- `main`：稳定分支，始终可部署
- `develop`：开发集成分支（如启用）
- `feat/*`：特性分支
- `fix/*`：修复分支
- `security/*`：安全分支（优先合并）

## Issue 报告

提交 Issue 时请包含：

- 拆迁云版本（或 commit hash）
- 复现步骤
- 期望行为 vs 实际行为
- 浏览器/Node.js 版本
- 相关日志（脱敏后）
