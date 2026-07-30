// 谈判路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()
router.use(authenticate)

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { ownerId, page = 1, pageSize = 20 } = req.query

    const where = { projectId }
    if (ownerId) where.ownerId = ownerId

    const [negotiations, total] = await Promise.all([
      prisma.negotiation.findMany({
        where,
        include: { owner: { select: { name: true } } },
        orderBy: { date: 'desc' },
        skip: (page - 1) * pageSize,
        take: parseInt(pageSize)
      }),
      prisma.negotiation.count({ where })
    ])

    res.json({ code: 0, data: { list: negotiations, pagination: { page: parseInt(page), pageSize: parseInt(pageSize), total } } })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { ownerId, date, content, result, nextStep, nextDate } = req.body
    if (!req.body.projectId) return res.status(400).json({ code: 1, message: '缺少 projectId' })

    const negotiation = await prisma.negotiation.create({
      data: {
        ownerId: ownerId || null,
        date: new Date(date),
        content,
        result: result || '继续协商',
        nextStep,
        nextDate: nextDate ? new Date(nextDate) : null,
        projectId: req.body.projectId,
        createdBy: req.user.id
      }
    })
    await logOperation('negotiation', 'create', 'negotiation', negotiation.id, `新增谈判记录`, req)
    res.json({ code: 0, message: '创建成功', data: negotiation })
  } catch (error) { next(error) }
})

router.put('/:id', requireResourceAccess('negotiation'), async (req, res, next) => {
  try {
    const negotiation = await prisma.negotiation.update({
      where: { id: req.params.id },
      data: {
        ...req.body,
        date: req.body.date ? new Date(req.body.date) : undefined,
        nextDate: req.body.nextDate ? new Date(req.body.nextDate) : undefined
      }
    })
    res.json({ code: 0, message: '更新成功', data: negotiation })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('negotiation'), async (req, res, next) => {
  try {
    await prisma.negotiation.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router