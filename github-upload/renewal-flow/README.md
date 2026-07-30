# 拆迁云 · 社区版

> 城市更新与土地整备项目的拆迁资料、协议、测绘协同管理系统

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL%203.0-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-green.svg)](https://nodejs.org/)
[![Vue 3](https://img.shields.io/badge/Vue-3.x-brightgreen.svg)](https://vuejs.org/)
[![CI](https://github.com/ldkong2077/renewal-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/ldkong2077/renewal-flow/actions/workflows/ci.yml)
[![GitHub release](https://img.shields.io/github/v/release/ldkong2077/renewal-flow)](https://github.com/ldkong2077/renewal-flow/releases)

## 项目简介

拆迁云是一款面向城市更新、土地整备、棚户区改造等场景的开源项目管理系统。社区版聚焦基础资料协同，覆盖项目、物业台账、业主管理、协议状态、测绘记录、谈判跟踪、地图分布和操作日志，适合学习、演示和小团队基础台账管理。

**这是社区版（Community Edition）**，采用 AGPL-3.0 许可证开源。如需放款管理、审批工作流、补偿标准、报表导出、电子签章等专业能力，请查看 [功能版本对比](FEATURE_COMPARISON.md) 和 [路线图](ROADMAP.md)。

> 说明：社区版仓库以公开演示和基础业务协同为主。数据库模型中可能保留少量商用版兼容字段或预留模型，但社区版不会开放对应的完整业务闭环。

## 适合用来做什么

- 展示拆迁/城改项目数字化管理的基础流程
- 学习 Vue 3 + Express + Prisma 的前后端项目结构
- 作为内部台账或小型项目的基础协同工具
- 作为专业版私有化交付前的公开演示入口

## 在线介绍页

项目包含一个静态介绍页，可通过 GitHub Pages 发布：`docs/index.html`。

本地预览：

```bash
open docs/index.html
```

## 演示数据

执行 `npm run db:seed` 后会创建一套可重复初始化的演示数据：

- 1 个示例租户
- 1 个城市更新项目
- 多种类型物业
- 业主、协议、测绘、谈判、通知和操作日志

推荐按 [演示指南](DEMO_GUIDE.md) 的顺序体验。

## 功能特性

### 核心功能

- 📊 **项目管理** — 项目创建、成员管理、状态跟踪
- 🏠 **物业台账** — 物业登记、Excel 批量导入、状态管理
- 👤 **业主管理** — 业主信息、关联物业、联系方式
- 📄 **协议管理** — 协议登记、状态跟踪、签署留痕
- 📐 **测绘记录** — 测绘数据记录、关联物业
- 💬 **谈判记录** — 谈判过程记录、跟进计划
- 📍 **项目地图** — 物业位置与状态分布可视化
- 📋 **操作日志** — 完整的审计追踪
- 🔔 **通知系统** — 站内消息通知
- 📎 **附件管理** — 文件上传、下载、关联实体

### 安全特性

- JWT 认证 + Redis Token 黑名单
- 项目级数据隔离
- 租户级数据隔离
- 请求限流（防暴力破解）
- CORS 配置
- Helmet 安全头

### 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Vue 3 + Vite + Element Plus + Pinia + ECharts |
| 后端 | Node.js + Express.js + Prisma ORM |
| 数据库 | PostgreSQL 15 |
| 缓存 | Redis 7（可选） |

## 快速开始

### 前置条件

- Node.js >= 18
- PostgreSQL >= 14
- Redis >= 6（可选，不安装时 Token 黑名单功能不可用）

### 安装步骤

```bash
# 克隆项目
git clone https://github.com/ldkong2077/renewal-flow.git
cd renewal-flow

# 安装后端依赖
cd server && npm install

# 安装前端依赖
cd ../web && npm install

# 配置后端环境变量
cd ../server
cp .env.example .env
# 编辑 .env，填入 DATABASE_URL 和 JWT_SECRET

# 初始化数据库
npx prisma generate
npx prisma db push
npm run db:seed

# 启动后端
npm run dev

# 启动前端（新终端）
cd ../web && npm run dev
```

打开浏览器访问 http://localhost:5173

默认管理员账号：`admin@demo.com` / `Demo1234`（首次登录后请立即修改密码）

详细部署指南请查看 [LOCAL_DEPLOY.md](LOCAL_DEPLOY.md)，演示步骤请查看 [DEMO_GUIDE.md](DEMO_GUIDE.md)。

## 项目结构

```
renewal-flow/
├── server/                  # 后端服务
│   ├── prisma/
│   │   ├── schema.prisma    # 数据库模型
│   │   └── seed.js          # 示例数据
│   ├── src/
│   │   ├── db/              # 数据库连接
│   │   ├── middleware/      # 中间件（认证、权限、错误处理）
│   │   ├── routes/          # API 路由
│   │   ├── services/        # 业务服务
│   │   └── utils/           # 工具函数
│   └── package.json
│
├── web/                     # 前端应用
│   ├── src/
│   │   ├── router/          # 路由配置
│   │   ├── services/        # API 客户端
│   │   ├── stores/          # Pinia 状态管理
│   │   └── views/           # 页面组件
│   └── package.json
│
├── FEATURE_COMPARISON.md    # 功能版本对比
├── LOCAL_DEPLOY.md          # 本地部署指南
├── DEMO_GUIDE.md            # 演示指南
├── ROADMAP.md               # 后续路线图
├── SECURITY.md              # 安全策略
├── CONTRIBUTING.md          # 贡献指南
└── LICENSE                  # AGPL-3.0 许可证
```

## 版本对比

| 功能 | 社区版 | 专业版 |
|------|--------|--------|
| 项目/物业/业主/协议基础管理 | ✅ | ✅ |
| 测绘/谈判记录 | ✅ | ✅ |
| 地图可视化 | ✅ 基础 | ✅ + GIS 围合 |
| 放款管理 | ❌ | ✅ |
| 审批工作流 | ❌ | ✅ |
| 补偿标准/自动计算 | ❌ | ✅ |
| 基础报表导出 | ❌ | ✅ |
| 电子签章/OCR | ❌ | 规划中 |
| 对象存储/水印 | ❌ | 规划中 |

完整对比请查看 [FEATURE_COMPARISON.md](FEATURE_COMPARISON.md)

## 参与贡献

欢迎参与项目贡献！请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解：

- 开发环境搭建
- 代码规范
- 提交信息格式
- PR 流程

## 安全漏洞

如发现安全漏洞，请勿公开提交 Issue。请按照 [SECURITY.md](SECURITY.md) 中的指引私密报告。

## 许可证

本项目采用 [GNU Affero General Public License v3.0](LICENSE) 许可证。

- 个人学习和内部使用：免费
- 修改后提供网络服务：必须开源你的修改
- 闭源商业使用：需购买商业许可，请联系获取

## 联系我们

如需专业版咨询、私有化部署、定制开发或商务合作，请通过以下方式联系：

- **GitHub Issues**: [提交 Issue](https://github.com/ldkong2077/renewal-flow/issues)

---

**城市更新 | 土地整备 | 棚户区改造 | 利益统筹**
