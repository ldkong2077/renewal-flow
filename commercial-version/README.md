# 拆迁管理云端版

> 面向房屋征收/拆迁管理企业的全流程 SaaS 系统，支持多租户、多项目、多角色协作。

[![CI](https://github.com/OWNER/demolition-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/demolition-cloud/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 功能概览

- **项目管理**：多项目并行管理，项目成员与角色层级（owner/manager/finance/member/viewer）
- **物业台账**：物业基本信息、业主信息（身份证号/银行卡号 AES-256-GCM 加密落库+脱敏展示）
- **测绘管理**：测绘报告、面积确认、附件归档
- **谈判签约**：谈判记录、协议生成、电子签约、补偿明细自动计算
- **放款管理**：放款申请、多级审批、银行流水、冲正留痕
- **工作流引擎**：可视化审批流、节点指派、催办通知
- **地图标注**：物业位置可视化、自定义标注持久化
- **审计日志**：全操作留痕、敏感操作独立审计
- **多租户隔离**：租户级数据隔离、独立套餐管理

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | Vue 3 + Vite + Pinia + Vue Router + Element Plus + ECharts |
| 后端 | Node.js + Express + Prisma + ES Modules |
| 数据库 | PostgreSQL 14+ |
| 缓存 | Redis 6+（限流/会话黑名单） |
| 反向代理 | Caddy 2（自动 HTTPS / HTTP/3） |
| 容器化 | Docker + Docker Compose |

## 快速开始

### 环境要求

- Node.js ≥ 20
- PostgreSQL ≥ 14
- Redis ≥ 6
- Docker ≥ 24（可选，推荐）

### Docker Compose 一键部署（推荐）

```bash
git clone https://github.com/OWNER/demolition-cloud.git
cd demolition-cloud/commercial-version

cp .env.deploy.example .env.deploy
# 编辑 .env.deploy，设置 DOMAIN / JWT_SECRET / ENCRYPTION_KEY 等

docker compose --env-file .env.deploy -f docker-compose.pro.yml up -d
```

服务启动后访问 `https://<你的域名>` 即可。详见 [LOCAL_DEPLOY.md](./LOCAL_DEPLOY.md)。

### 本地开发

```bash
# 后端
cd server
npm install
cp .env.example .env  # 配置数据库、Redis、JWT 密钥
npm run db:generate
npm run db:migrate
npm run dev

# 前端（另开终端）
cd web
npm install
npm run dev
```

前端默认 `http://localhost:5173`，后端默认 `http://localhost:3000`。

## 项目结构

```
commercial-version/
├── server/                    # 后端服务
│   ├── src/
│   │   ├── routes/            # API 路由（按业务模块拆分）
│   │   ├── middleware/        # 认证、权限、错误处理、请求日志
│   │   ├── services/          # 业务逻辑（商业规则、日志、通知）
│   │   ├── utils/             # 工具（加密、JWT、验证）
│   │   ├── db/                # Prisma 客户端、Redis 连接
│   │   ├── storage/           # 文件存储适配器（本地/OSS）
│   │   └── index.js           # 入口
│   ├── prisma/
│   │   └── schema.prisma      # 数据模型定义
│   └── tests/                 # Jest 测试套件
├── web/                       # 前端应用
│   └── src/
│       ├── views/             # 页面组件
│       ├── stores/            # Pinia 状态管理
│       ├── services/          # API 封装
│       ├── directives/        # 自定义指令（v-permission / v-role）
│       ├── router/            # 路由配置 + 守卫
│       └── main.js
├── Caddyfile                  # Caddy 反向代理配置
├── docker-compose.pro.yml     # 生产部署编排
├── .github/workflows/         # CI/CD
└── docs/                      # 文档
```

## 核心安全设计

- **敏感字段加密**：身份证号、银行卡号、手机号等使用 AES-256-GCM 加密后落库，IV 为 12 字节（NIST 规范）
- **脱敏展示**：列表/详情默认脱敏，完整查看需独立鉴权接口 `GET /api/payments/:id/sensitive`
- **多级权限**：`authenticate → requireProjectAccess → requireResourceAccess` 三层中间件
- **角色层级**：owner > manager > finance > member > viewer，资金类操作通过 `allowedRoles` 显式白名单
- **软删除**：Prisma `$use` 中间件拦截查询，自动过滤 `deletedAt IS NOT NULL`
- **冲正留痕**：放款删除改为冲正流水（PaymentReversal），保留完整审计链
- **限流防护**：全局 500 req/15min、登录 20 req/15min、敏感操作 10 req/min，Redis 存储
- **HSTS**：Caddy 默认开启 `max-age=63072000; includeSubDomains; preload`

## 测试

```bash
cd server
npm test
```

测试套件包含：
- `commercialSecurity.test.js`：敏感字段加密/脱敏
- `commercialRules.test.js`：商业规则与角色层级
- `crypto.test.js`：加密原语
- `integration.test.js`：集成测试
- `route.security.test.js`：路由级安全断言（鉴权/软删除/限流/健康检查/优雅关闭）

## CI/CD

- **CI**（`.github/workflows/ci.yml`）：push/PR 触发，后端 lint+test，前端 lint+build，Docker 镜像构建验证
- **Deploy**（`.github/workflows/deploy.yml`）：tag `v*.*.*` 触发，构建并推送镜像到 GHCR，自动创建 GitHub Release

## 文档

- [本地部署指南](./LOCAL_DEPLOY.md)
- [贡献指南](./CONTRIBUTING.md)
- [安全策略](./SECURITY.md)

## License

[MIT](./LICENSE)
