FROM node:20-alpine

WORKDIR /app

# 依赖安装
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Prisma
COPY prisma ./prisma
RUN npx prisma generate

# 源码 + 脚本（包含 create-admin.js）
COPY src ./src
COPY scripts ./scripts

ENV NODE_ENV=production
EXPOSE 3000

# 创建非 root 用户并确保上传目录可写
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node

# 健康检查（供 K8s / Docker healthcheck 使用）
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1:3000/health || exit 1

CMD ["node", "src/index.js"]
