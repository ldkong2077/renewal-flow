// 通知路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate } from '../middleware/auth.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()

router.use(authenticate)

/**
 * GET /api/notifications
 * 获取通知列表
 */
router.get('/', async (req, res, next) => {
  try {
    const { isRead } = req.query
    const { page, pageSize } = parsePagination(req.query)

    const where = { userId: req.user.id }
    if (isRead !== undefined) {
      where.isRead = isRead === 'true'
    }

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: { userId: req.user.id, isRead: false }
      })
    ])

    res.json({
      code: 0,
      data: {
        list: notifications,
        unreadCount,
        pagination: {
          page,
          pageSize,
          total
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/notifications/:id/read
 * 标记已读
 */
router.put('/:id/read', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { isRead: true }
    })

    res.json({
      code: 0,
      message: '已标记为已读'
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/notifications/read-all
 * 全部标记已读
 */
router.put('/read-all', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true }
    })

    res.json({
      code: 0,
      message: '全部已标记为已读'
    })
  } catch (error) {
    next(error)
  }
})

/**
 * DELETE /api/notifications/:id
 * 删除通知
 */
router.delete('/:id', async (req, res, next) => {
  try {
    await prisma.notification.deleteMany({
      where: { id: req.params.id, userId: req.user.id }
    })

    res.json({
      code: 0,
      message: '删除成功'
    })
  } catch (error) {
    next(error)
  }
})

export default router