// 审计日志服务
import prisma from '../db/index.js'
import { logger } from '../middleware/requestLogger.js'

export const logOperation = async (module, action, targetType, targetId, detail, req) => {
  try {
    await prisma.operationLog.create({
      data: {
        module,
        action,
        targetType,
        targetId,
        detail,
        userId: req?.user?.id || 'system',
        projectId: req?.project?.id || null,
        ip: req?.ip || req?.connection?.remoteAddress || null,
        userAgent: req?.headers?.['user-agent'] || null
      }
    })
  } catch (error) {
    logger.error('日志记录失败', { module, action, error: error.message })
  }
}

export const getOperationLogs = async (options = {}) => {
  const { tenantId, projectId, userId, module, startDate, endDate, page = 1, pageSize = 50 } = options

  const where = {}

  if (tenantId) {
    where.OR = [
      { user: { tenantId } },
      { project: { tenantId } }
    ]
  }
  if (projectId) where.projectId = projectId
  if (userId) where.userId = userId
  if (module) where.module = module

  if (startDate || endDate) {
    where.createdAt = {}
    if (startDate) where.createdAt.gte = new Date(startDate)
    if (endDate) where.createdAt.lte = new Date(endDate)
  }

  const [logs, total] = await Promise.all([
    prisma.operationLog.findMany({
      where,
      include: {
        user: {
          select: { name: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.operationLog.count({ where })
  ])

  return { logs, total }
}
