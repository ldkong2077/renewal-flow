// 拆迁管理云端版 - 后端服务入口
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { RedisStore } from 'rate-limit-redis'
import 'dotenv/config'

import { errorHandler } from './middleware/errorHandler.js'
import { requestLogger } from './middleware/requestLogger.js'
import redis from './db/redis.js'
import prisma from './db/index.js'

// 路由
import authRoutes from './routes/auth.js'
import tenantRoutes from './routes/tenant.js'
import userRoutes from './routes/user.js'
import projectRoutes from './routes/project.js'
import propertyRoutes from './routes/property.js'
import ownerRoutes from './routes/owner.js'
import agreementRoutes from './routes/agreement.js'
import paymentRoutes from './routes/payment.js'
import surveyRoutes from './routes/survey.js'
import negotiationRoutes from './routes/negotiation.js'
import workflowRoutes from './routes/workflow.js'
import notificationRoutes from './routes/notification.js'
import attachmentRoutes from './routes/attachment.js'
import logRoutes from './routes/log.js'
import compensationRoutes from './routes/compensation.js'
import annotationRoutes from './routes/annotation.js'

const app = express()
const PORT = process.env.PORT || 3000

// 安全中间件
app.use(helmet())
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}))

// 信任反向代理（Caddy / nginx）：确保 req.ip 获取真实客户端 IP
// 必须设置在 rate-limit 之前，否则限流器会将所有用户视为同一 IP
app.set('trust proxy', 1)

// 全局限流
const limiterStore = redis ? new RedisStore({ sendCommand: (...args) => redis.call(...args) }) : undefined
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  store: limiterStore,
  message: { code: 429, message: '请求过于频繁，请稍后重试' }
})
app.use('/api/', globalLimiter)

// 认证接口限流（防暴力破解）
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  store: limiterStore,
  message: { code: 429, message: '登录尝试过于频繁，请15分钟后再试' }
})
app.use('/api/auth/login', authLimiter)

// 敏感操作限流（放款确认、删除操作）
const sensitiveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: limiterStore,
  message: { code: 429, message: '操作过于频繁，请稍后重试' }
})
app.use('/api/payments/:id/confirm', sensitiveLimiter)

// 请求日志
app.use(requestLogger)

// 解析请求体
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// 上传文件必须通过 /api/attachments/:id/download 鉴权下载。

// API 路由
app.use('/api/auth', authRoutes)
app.use('/api/tenants', tenantRoutes)
app.use('/api/users', userRoutes)
app.use('/api/projects', projectRoutes)
app.use('/api/properties', propertyRoutes)
app.use('/api/owners', ownerRoutes)
app.use('/api/agreements', agreementRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/surveys', surveyRoutes)
app.use('/api/negotiations', negotiationRoutes)
app.use('/api/workflows', workflowRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/attachments', attachmentRoutes)
app.use('/api/logs', logRoutes)
app.use('/api/compensation', compensationRoutes)
app.use('/api/annotations', annotationRoutes)

// 健康检查（增强：探测 DB + Redis 连通性）
app.get('/health', async (req, res) => {
  const checks = { db: false, redis: false }
  try {
    await prisma.$queryRaw`SELECT 1`
    checks.db = true
  } catch {
    checks.db = false
  }
  try {
    if (redis) {
      const pong = await redis.ping()
      checks.redis = pong === 'PONG'
    } else {
      checks.redis = null  // 未启用 Redis 时不算失败
    }
  } catch {
    checks.redis = false
  }
  const ok = checks.db && (checks.redis === null || checks.redis === true)
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    checks,
    timestamp: new Date().toISOString()
  })
})

// 错误处理
app.use(errorHandler)

// 启动服务器
const server = app.listen(PORT, () => {
  console.log(`🏠 拆迁管理云端服务已启动: http://localhost:${PORT}`)
  console.log(`📦 环境: ${process.env.NODE_ENV || 'development'}`)
})

// 进程级错误兜底——防止漏网异常导致进程退出
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ 未捕获的 Promise 拒绝，服务继续运行:', reason instanceof Error ? reason.message : reason)
})
process.on('uncaughtException', (err) => {
  console.error('❌ 未捕获的同步异常，服务继续运行:', err.message)
  // 不调用 process.exit(1)——让健康检查标记 degraded，运维自行决策是否重启
})

// 优雅关闭
const gracefulShutdown = async (signal) => {
  console.log(`\n⚠️  收到 ${signal} 信号，正在优雅关闭服务...`)

  server.close(async () => {
    console.log('🛑 HTTP 服务器已关闭')

    try {
      if (redis) {
        await redis.quit()
        console.log('🔌 Redis 连接已关闭')
      }
    } catch (err) {
      console.warn('Redis 关闭失败:', err.message)
    }

    try {
      await prisma.$disconnect()
      console.log('🗄️  数据库连接已关闭')
    } catch (err) {
      console.warn('数据库关闭失败:', err.message)
    }

    console.log('👋 服务已完全关闭')
    process.exit(0)
  })

  setTimeout(() => {
    console.error('⏰ 强制关闭超时，立即退出')
    process.exit(1)
  }, 10000)
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

export default app
