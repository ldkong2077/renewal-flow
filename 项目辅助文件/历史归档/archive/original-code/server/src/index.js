// 拆迁管理云端版 - 后端服务入口
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import 'dotenv/config'

import { errorHandler } from './src/middleware/errorHandler.js'
import { requestLogger } from './src/middleware/requestLogger.js'
import redis from './src/db/redis.js'
import prisma from './src/db/index.js'

// 路由
import authRoutes from './src/routes/auth.js'
import tenantRoutes from './src/routes/tenant.js'
import userRoutes from './src/routes/user.js'
import projectRoutes from './src/routes/project.js'
import propertyRoutes from './src/routes/property.js'
import ownerRoutes from './src/routes/owner.js'
import agreementRoutes from './src/routes/agreement.js'
import surveyRoutes from './src/routes/survey.js'
import negotiationRoutes from './src/routes/negotiation.js'
import notificationRoutes from './src/routes/notification.js'
import attachmentRoutes from './src/routes/attachment.js'
import logRoutes from './src/routes/log.js'

const app = express()
const PORT = process.env.PORT || 3000

// 安全中间件
app.use(helmet())
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}))

// 全局限流
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 429, message: '请求过于频繁，请稍后重试' }
})
app.use('/api/', globalLimiter)

// 认证接口限流（防暴力破解）
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 429, message: '登录尝试过于频繁，请15分钟后再试' }
})
app.use('/api/auth/login', authLimiter)
app.use(requestLogger)

// 解析请求体
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// 静态文件服务（上传的文件）
app.use('/uploads', express.static('uploads'))

// API 路由
app.use('/api/auth', authRoutes)
app.use('/api/tenants', tenantRoutes)
app.use('/api/users', userRoutes)
app.use('/api/projects', projectRoutes)
app.use('/api/properties', propertyRoutes)
app.use('/api/owners', ownerRoutes)
app.use('/api/agreements', agreementRoutes)
app.use('/api/surveys', surveyRoutes)
app.use('/api/negotiations', negotiationRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/attachments', attachmentRoutes)
app.use('/api/logs', logRoutes)

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// 错误处理
app.use(errorHandler)

// 启动服务器
const server = app.listen(PORT, () => {
  console.log(`🏠 拆迁管理云端服务已启动: http://localhost:${PORT}`)
  console.log(`📦 环境: ${process.env.NODE_ENV || 'development'}`)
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