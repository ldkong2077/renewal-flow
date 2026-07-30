// 数据库客户端
import { PrismaClient } from '@prisma/client'
import { logger } from '../middleware/requestLogger.js'

const prisma = new PrismaClient()

prisma.$connect()
  .then(() => logger.info('数据库连接成功'))
  .catch(err => logger.error('数据库连接失败', { error: err.message }))

prisma.$use(async (params, next) => {
  try {
    return await next(params)
  } catch (error) {
    if (error.code === 'P2002') {
      throw new Error('该记录已存在')
    }
    if (error.code === 'P2025') {
      throw new Error('记录不存在')
    }
    throw error
  }
})

export default prisma