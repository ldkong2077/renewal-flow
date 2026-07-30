# 贡献指南 | Contributing Guide

感谢您对本项目的关注！我们欢迎并鼓励社区参与贡献。本文档将帮助您了解如何参与项目开发。

---

## 如何参与贡献

### 基本流程

```
Fork → Branch → Commit → PR
```

1. **Fork 仓库**：点击 GitHub 页面右上角的 Fork 按钮，将仓库复制到您的账号下
2. **创建分支**：从 `main` 分支创建新的功能分支
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/your-feature-name
   ```
3. **开发和提交**：进行代码修改并提交
   ```bash
   git add .
   git commit -m "feat: 添加新功能描述"
   ```
4. **推送和创建 PR**：将分支推送到您的 Fork，然后向主仓库提交 Pull Request
   ```bash
   git push origin feature/your-feature-name
   ```

### 分支命名规范

| 类型 | 格式 | 示例 |
| --- | --- | --- |
| 新功能 | `feature/描述` | `feature/user-export` |
| 修复 | `fix/描述` | `fix/login-error` |
| 文档 | `docs/描述` | `docs/api-guide` |
| 重构 | `refactor/描述` | `refactor/auth-module` |
| 性能优化 | `perf/描述` | `perf/list-rendering` |

---

## 开发环境搭建

### 前置要求

- Node.js >= 18.x
- npm >= 9.x 或 pnpm >= 8.x
- Git >= 2.x

### 搭建步骤

1. **克隆项目**
   ```bash
   git clone https://github.com/ldkong2077/renewal-flow.git
   cd renewal-flow
   ```

2. **安装依赖**
   ```bash
   # 安装后端依赖
   cd server && npm install

   # 安装前端依赖
   cd ../web && npm install

   # 返回项目根目录
   cd ..
   ```

3. **配置环境变量**
   ```bash
   cd server
   cp ../.env.example .env
   ```
   根据实际情况修改 `.env` 文件中的配置项。

4. **初始化数据库**
   ```bash
   cd server
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

5. **启动后端开发服务器**
   ```bash
   cd server
   npm run dev
   ```

6. **启动前端开发服务器**（新终端）
   ```bash
   cd web
   npm run dev
   ```

7. **运行测试**
   ```bash
   cd server
   npm test
   ```

8. **构建项目**
   ```bash
   cd web
   npm run build
   ```

---

## 代码规范

### ESLint

项目使用 ESLint 进行代码质量检查。提交代码前请确保通过 ESLint 检查：

```bash
npm run lint
```

如有可自动修复的问题，运行：

```bash
npm run lint:fix
```

### Prettier

项目使用 Prettier 进行代码格式化。提交代码前请格式化代码：

```bash
npm run format
```

### 代码风格要点

- 使用 2 个空格缩进
- 使用单引号
- 语句末尾不加分号
- 行宽不超过 100 字符
- 使用 `const` 优先，仅在需要重新赋值时使用 `let`
- 优先使用箭头函数
- 优先使用模板字符串

---

## 提交信息格式

我们遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范。提交信息格式如下：

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Type（必填）

| 类型 | 说明 |
| --- | --- |
| `feat` | 新功能 |
| `fix` | 修复 Bug |
| `docs` | 文档变更 |
| `style` | 代码格式（不影响功能） |
| `refactor` | 重构（既不是新功能也不是修复） |
| `perf` | 性能优化 |
| `test` | 添加或修改测试 |
| `chore` | 构建过程或辅助工具的变动 |
| `ci` | CI/CD 配置变更 |
| `revert` | 回滚提交 |

### Scope（可选）

表示影响范围，如模块名、文件名等。

### Subject（必填）

简短描述本次变更，不超过 50 个字符：
- 使用中文或英文均可，保持项目一致性
- 不以句号结尾
- 使用祈使句（如"添加"而非"添加了"）

### 示例

```
feat(auth): 增加登录失败保护

增加登录失败次数限制和 Token 黑名单校验，
降低暴力破解和异常会话复用风险。

Closes #123
```

```
fix(export): 修复大数据量导出内存溢出问题

采用流式处理替代全量加载，解决导出超过 10 万条
数据时的内存溢出错误。

Fixes #456
```

---

## PR 流程和审核标准

### 提交 PR 前的检查清单

- [ ] 代码通过 ESLint 检查（`npm run lint`）
- [ ] 代码已使用 Prettier 格式化（`npm run format`）
- [ ] 所有测试通过（`npm test`）
- [ ] 新功能已添加相应测试
- [ ] 提交信息符合 Conventional Commits 规范
- [ ] 如有必要，已更新相关文档
- [ ] 无硬编码的密钥、密码等敏感信息

### PR 标题格式

PR 标题应遵循与提交信息相同的格式：

```
<type>(<scope>): <subject>
```

### PR 描述模板

```markdown
## 变更类型
- [ ] 新功能 (feat)
- [ ] 修复 (fix)
- [ ] 重构 (refactor)
- [ ] 文档 (docs)
- [ ] 其他

## 变更说明
简要描述本次变更的内容和原因。

## 关联 Issue
Closes #

## 测试说明
描述如何测试本次变更。

## 截图（如适用）
```

### 审核标准

1. **代码质量**：代码清晰、可读、可维护
2. **功能正确性**：实现符合需求描述，边界情况已处理
3. **测试覆盖**：新功能有对应的测试用例
4. **性能影响**：无明显性能退化
5. **安全性**：无安全隐患（如 SQL 注入、XSS 等）
6. **兼容性**：不破坏现有功能
7. **代码规范**：符合项目的 ESLint 和 Prettier 配置

### 审核流程

1. 提交 PR 后，至少需要 **1 位** 维护者审核通过
2. 审核者可能提出修改意见，请根据反馈进行调整
3. 审核通过后，由维护者合并 PR
4. 合并方式：使用 Squash and Merge，保持提交历史整洁

---

## 行为准则

### 我们的承诺

为了营造开放和友好的环境，我们作为贡献者和维护者承诺：无论年龄、体型、残疾、种族、性别认同和表达、经验水平、教育程度、社会经济地位、国籍、外貌、种族、宗教或性取向如何，参与本项目和社区都将为每个人提供无骚扰的体验。

### 我们的标准

**积极行为示例：**

- 使用友好和包容的语言
- 尊重不同的观点和经验
- 优雅地接受建设性批评
- 关注对社区最有利的事情
- 对其他社区成员表示同理心

**不可接受的行为示例：**

- 使用性化的语言或图像，以及不受欢迎的性关注或性骚扰
- 捣乱、侮辱/贬损评论以及人身或政治攻击
- 公开或私下的骚扰
- 未经明确许可，发布他人的私人信息（如地址、邮箱等）
- 在专业环境中可能被合理认为不适当的其他行为

### 执行责任

项目维护者有责任阐明可接受行为的标准，并期望对任何不可接受行为采取适当和公平的纠正措施。

维护者有权利和责任删除、编辑或拒绝与本行为准则不符的评论、提交、代码、问题编辑、贡献者和其他贡献，或暂时或永久禁止任何他们认为有不适当、威胁、冒犯或有害行为的贡献者。

### 适用范围

本行为准则适用于项目空间和公共空间，当个人代表项目或其社区时也适用。

### 联系方式

如果您遇到或观察到违反行为准则的行为，请通过项目 GitHub 仓库的 Issue 或邮件联系项目维护者。所有投诉都将被审查和调查，并将做出被认为必要和适当的回应。

---

再次感谢您的贡献！每一个贡献都让这个项目变得更好。
