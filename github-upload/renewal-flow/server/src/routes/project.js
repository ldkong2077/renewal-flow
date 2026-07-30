// 项目管理路由
import express from 'express'
import prisma from '../db/index.js'
import redis from '../db/redis.js'
import { authenticate, requireProjectAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { z } from 'zod'

const router = express.Router()

const STATS_CACHE_TTL = 60

const getCacheKey = (projectId) => `dashboard_stats:${projectId}`

const getCachedStats = async (projectId) => {
  if (!redis) return null
  try {
    const cached = await redis.get(getCacheKey(projectId))
    return cached ? JSON.parse(cached) : null
  } catch {
    return null
  }
}

const setCachedStats = async (projectId, data) => {
  if (!redis) return
  try {
    await redis.set(getCacheKey(projectId), JSON.stringify(data), 'EX', STATS_CACHE_TTL)
  } catch { /* 缓存写入失败不影响业务 */ }
}

export const invalidateStatsCache = async (projectId) => {
  if (!redis) return
  try {
    await redis.del(getCacheKey(projectId))
  } catch { /* 缓存删除失败不影响业务 */ }
}

// 所有路由都需要认证
router.use(authenticate)

// 验证规则
const createProjectSchema = z.object({
  name: z.string().min(1, '请输入项目名称'),
  code: z.string().min(1, '请输入项目编码'),
  type: z.enum(['城市更新', '土地整备', '利益统筹']),
  area: z.string().optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional()
})

/**
 * GET /api/projects
 * 获取项目列表（仅当前租户）
 */
router.get('/', async (req, res, next) => {
  try {
    const { status, type, page = 1, pageSize = 20 } = req.query

    const where = {
      tenantId: req.tenant.id
    }

    if (status) where.status = status
    if (type) where.type = type

    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where,
        include: {
          owner: {
            select: { id: true, name: true }
          },
          _count: {
            select: {
              properties: true,
              agreements: true,
              members: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: parseInt(pageSize)
      }),
      prisma.project.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: projects.map(p => ({
          ...p,
          propertyCount: p._count.properties,
          agreementCount: p._count.agreements,
          memberCount: p._count.members
        })),
        pagination: {
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/projects/:id
 * 获取项目详情
 */
router.get('/:id', requireProjectAccess(), async (req, res, next) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        owner: {
          select: { id: true, name: true, email: true }
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatar: true }
            }
          }
        },
        _count: {
          select: {
            properties: true,
            owners: true,
            agreements: true
          }
        }
      }
    })

    res.json({
      code: 0,
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/projects
 * 创建项目
 */
router.post('/', async (req, res, next) => {
  try {
    const data = createProjectSchema.parse(req.body)

    // 检查项目编码是否唯一
    const existing = await prisma.project.findUnique({
      where: {
        tenantId_code: {
          tenantId: req.tenant.id,
          code: data.code
        }
      }
    })

    if (existing) {
      return res.status(400).json({
        code: 400,
        message: '项目编码已存在'
      })
    }

    // 创建项目
    const project = await prisma.project.create({
      data: {
        ...data,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
        tenantId: req.tenant.id,
        ownerId: req.user.id,
        members: {
          create: {
            userId: req.user.id,
            role: 'owner'
          }
        }
      },
      include: {
        owner: {
          select: { id: true, name: true }
        }
      }
    })

    // 记录日志
    await logOperation('project', 'create', 'project', project.id, `创建项目: ${project.name}`)

    res.json({
      code: 0,
      message: '项目创建成功',
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/projects/:id
 * 更新项目
 */
router.put('/:id', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { name, type, status, area, description, startDate, endDate } = req.body

    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: {
        name,
        type,
        status,
        area,
        description,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined
      }
    })

    await logOperation('project', 'update', 'project', project.id, `更新项目: ${project.name}`)

    res.json({
      code: 0,
      message: '项目更新成功',
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * DELETE /api/projects/:id
 * 删除项目（仅项目负责人可删除）
 */
router.delete('/:id', requireProjectAccess({ requireRole: 'owner' }), async (req, res, next) => {
  try {
    // 检查项目是否有数据
    const counts = await prisma.project.findUnique({
      where: { id: req.params.id },
      select: {
        _count: {
          select: {
            properties: true,
            owners: true,
            agreements: true
          }
        }
      }
    })

    if (counts._count.properties > 0 || counts._count.owners > 0 || counts._count.agreements > 0) {
      return res.status(400).json({
        code: 400,
        message: '项目下存在数据，无法删除'
      })
    }

    await prisma.project.delete({
      where: { id: req.params.id }
    })

    await logOperation('project', 'delete', 'project', req.params.id, '删除项目')

    res.json({
      code: 0,
      message: '项目删除成功'
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/projects/:id/stats
 * 获取项目统计数据
 */
router.get('/:id/stats', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.params.id

    const cached = await getCachedStats(projectId)
    if (cached) {
      return res.json({ code: 0, data: cached })
    }

    const [
      propertyStatusCount,
      structureTypeCount,
      usageTypeCount,
      ownerCount,
      agreementAgg
    ] = await Promise.all([
      prisma.property.groupBy({
        by: ['status'],
        where: { projectId },
        _count: { id: true }
      }),
      prisma.property.groupBy({
        by: ['structureType'],
        where: { projectId, structureType: { not: null } },
        _count: { id: true }
      }),
      prisma.property.groupBy({
        by: ['usageType'],
        where: { projectId, usageType: { not: null } },
        _count: { id: true }
      }),
      prisma.owner.count({ where: { projectId } }),
      prisma.agreement.aggregate({
        where: { projectId, status: 'signed' },
        _sum: { totalAmount: true, buildingArea: true },
        _count: { id: true }
      })
    ])

    const propertyCount = propertyStatusCount.reduce((sum, g) => sum + g._count.id, 0)
    const signedCount = agreementAgg._count.id
    const totalCompensation = agreementAgg._sum.totalAmount || 0
    const totalBuildingArea = agreementAgg._sum.buildingArea || 0

    const statusCountMap = {}
    propertyStatusCount.forEach(g => {
      statusCountMap[g.status || 'unsigned'] = g._count.id
    })

    const structureTypeMap = {}
    structureTypeCount.forEach(g => {
      if (g.structureType) structureTypeMap[g.structureType] = g._count.id
    })

    const usageTypeMap = {}
    usageTypeCount.forEach(g => {
      if (g.usageType) usageTypeMap[g.usageType] = g._count.id
    })

    const statsData = {
      propertyCount,
      ownerCount,
      agreementCount: signedCount,
      signedCount,
      propertyStatusCount: statusCountMap,
      structureTypeCount: structureTypeMap,
      usageTypeCount: usageTypeMap,
      totalCompensation,
      totalBuildingArea,
      avgCompensation: signedCount > 0 ? totalCompensation / signedCount : 0
    }

    await setCachedStats(projectId, statsData)

    res.json({ code: 0, data: statsData })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/projects/:id/members
 * 添加项目成员
 */
router.post('/:id/members', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { userId, role = 'member' } = req.body

    if (!userId) {
      return res.status(400).json({
        code: 400,
        message: '请选择用户'
      })
    }

    // 验证用户属于同一租户
    const user = await prisma.user.findUnique({
      where: { id: userId }
    })

    if (!user || user.tenantId !== req.tenant.id) {
      return res.status(400).json({
        code: 400,
        message: '用户不存在或不属于同一公司'
      })
    }

    // 检查是否已是成员
    const existing = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: req.params.id,
          userId
        }
      }
    })

    if (existing) {
      return res.status(400).json({
        code: 400,
        message: '该用户已是项目成员'
      })
    }

    const member = await prisma.projectMember.create({
      data: {
        projectId: req.params.id,
        userId,
        role
      },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        }
      }
    })

    // 创建通知
    await prisma.notification.create({
      data: {
        type: 'system',
        title: '您已被添加为项目成员',
        content: `您已被添加为项目"${req.project.name}"的${role === 'owner' ? '负责人' : role === 'manager' ? '管理员' : '成员'}`,
        userId,
        projectId: req.params.id
      }
    })

    res.json({
      code: 0,
      message: '成员添加成功',
      data: member
    })
  } catch (error) {
    next(error)
  }
})

/**
 * DELETE /api/projects/:id/members/:userId
 * 移除项目成员
 */
router.delete('/:id/members/:userId', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    // 不能移除项目负责人
    const project = await prisma.project.findUnique({
      where: { id: req.params.id }
    })

    if (project.ownerId === req.params.userId) {
      return res.status(400).json({
        code: 400,
        message: '不能移除项目负责人'
      })
    }

    await prisma.projectMember.delete({
      where: {
        projectId_userId: {
          projectId: req.params.id,
          userId: req.params.userId
        }
      }
    })

    res.json({
      code: 0,
      message: '成员已移除'
    })
  } catch (error) {
    next(error)
  }
})

export default router
