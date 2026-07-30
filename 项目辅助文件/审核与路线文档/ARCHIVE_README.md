# 拆迁管理云端版 - 归档说明

## 目录结构

```
.
├── github-version/      # 开源 GitHub 版（社区版，AGPL-3.0）
│   ├── README.md        # 开源版 README
│   ├── LICENSE          # AGPL-3.0 许可证
│   ├── FEATURE_COMPARISON.md
│   ├── LOCAL_DEPLOY.md
│   ├── WEBSITE_STRATEGY.md
│   ├── SECURITY.md
│   ├── CONTRIBUTING.md
│   ├── server/
│   └── web/
│
├── commercial-version/  # 商业收费版（完整版）
│   ├── README.md
│   ├── server/
│   └── web/
│
└── archive/             # 历史文件归档
    ├── backup/
    ├── backup_reports/
    ├── original-code/   # 原始完整代码（用于备份）
    ├── COMMERCIAL_LAUNCH_REVIEW.md
    └── DEPLOY.md
```

## github-version（开源社区版）

- **许可**: AGPL-3.0
- **裁剪内容**: 移除了 `payment` 和 `workflow` 路由（放款管理、审批工作流）
- **保留功能**: 项目管理、物业台账、业主管理、协议管理、测绘记录、谈判记录、地图可视化、基础权限等
- **前端**: 放款管理菜单项标记为禁用（显示 Pro 标签）
- **其他**: 包含完整开源规范文件（LICENSE, SECURITY.md, CONTRIBUTING.md 等）

## commercial-version（商业收费版）

- **完整功能**: 包含所有功能，包括放款管理和审批工作流
- **原始代码**: 移除了开源文件（LICENSE, FEATURE_COMPARISON.md 等）
- **适合**: 私有化部署或商业授权

## archive（历史归档）

- **backup/**: 历史备份文件（Docker 配置、测试等）
- **backup_reports/**: 历史评估报告
- **original-code/**: 原始完整代码备份
