// 数据库客户端
import { PrismaClient } from '@prisma/client'
import { logger } from '../middleware/requestLogger.js'

// 支持软删除的模型列表
const SOFT_DELETE_MODELS = ['Property', 'Owner', 'Agreement', 'Payment', 'Attachment']

const prisma = new PrismaClient()

prisma.$connect()
  .then(() => logger.info('数据库连接成功'))
  .catch(err => logger.error('数据库连接失败', { error: err.message }))

// 错误处理中间件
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

// 软删除查询中间件：自动过滤 deletedAt 不为 null 的记录
prisma.$use(async (params, next) => {
  if (SOFT_DELETE_MODELS.includes(params.model)) {
    const isFindAction = ['findMany', 'findFirst', 'findUnique', 'findFirstOrThrow', 'findUniqueOrThrow'].includes(params.action)
    if (isFindAction) {
      // 如果查询条件中未显式包含 deletedAt，则自动排除已删除记录
      if (!params.args?.where?.deletedAt) {
        params.args = params.args || {}
        params.args.where = params.args.where || {}
        params.args.where.deletedAt = null
      }
    }
  }
  return next(params)
})

export default prisma