// 业主路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { encryptSensitiveFields, decryptSensitiveFields, decryptAndMaskSensitiveFields } from '../utils/crypto.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()
router.use(authenticate)

const createOwnerSchema = z.object({
  name: z.string().min(1, '请输入业主姓名'),
  idType: z.string().optional(),
  idNumber: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  bankName: z.string().optional(),
  accountNo: z.string().optional(),
  accountName: z.string().optional(),
  remark: z.string().optional(),
  propertyId: z.string().optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const updateOwnerSchema = z.object({
  name: z.string().min(1).optional(),
  idType: z.string().optional(),
  idNumber: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  bankName: z.string().optional(),
  accountNo: z.string().optional(),
  accountName: z.string().optional(),
  remark: z.string().optional(),
  propertyId: z.string().optional().nullable()
})

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { propertyId, search } = req.query
    const { page, pageSize } = parsePagination(req.query)
    const where = { projectId }
    if (propertyId) where.propertyId = propertyId
    if (search) where.OR = [
      { name: { contains: search } },
      { phone: { contains: search } }
    ]

    const [owners, total] = await Promise.all([
      prisma.owner.findMany({
        where,
        include: { property: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize, take: pageSize
      }),
      prisma.owner.count({ where })
    ])

    const list = owners.map(o => decryptAndMaskSensitiveFields(o))

    res.json({ code: 0, data: { list, pagination: { page, pageSize, total } } })
  } catch (error) { next(error) }
})

router.get('/:id', requireResourceAccess('owner'), async (req, res, next) => {
  try {
    const owner = await prisma.owner.findUnique({
      where: { id: req.params.id },
      include: {
        property: true,
        agreements: { include: { property: { select: { name: true } } } },
        negotiations: { orderBy: { date: 'desc' } }
      }
    })
    if (!owner) return res.status(404).json({ code: 404, message: '业主不存在' })
    res.json({ code: 0, data: decryptAndMaskSensitiveFields(owner) })
  } catch (error) { next(error) }
})

router.get('/:id/sensitive', requireResourceAccess('owner', { requireRole: 'manager' }), async (req, res, next) => {
  try {
    const owner = await prisma.owner.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        idNumber: true,
        phone: true,
        bankName: true,
        accountNo: true,
        accountName: true,
        projectId: true
      }
    })
    if (!owner) return res.status(404).json({ code: 404, message: '业主不存在' })

    await logOperation('owner', 'reveal_sensitive', 'owner', owner.id, `查看业主完整敏感信息: ${owner.name}`, req)
    res.json({ code: 0, data: decryptSensitiveFields(owner) })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = createOwnerSchema.parse(req.body)
    const encryptedData = encryptSensitiveFields(data)
    const owner = await prisma.owner.create({
      data: { ...encryptedData, projectId: req.params.projectId || data.projectId }
    })
    await logOperation('owner', 'create', 'owner', owner.id, `新增业主: ${owner.name}`, req)
    res.json({ code: 0, message: '创建成功', data: decryptAndMaskSensitiveFields(owner) })
  } catch (error) { next(error) }
})

router.put('/:id', requireResourceAccess('owner'), async (req, res, next) => {
  try {
    const data = updateOwnerSchema.parse(req.body)
    const encryptedData = encryptSensitiveFields(data)
    const owner = await prisma.owner.update({ where: { id: req.params.id }, data: encryptedData })
    await logOperation('owner', 'update', 'owner', owner.id, `更新业主: ${owner.name}`, req)
    res.json({ code: 0, message: '更新成功', data: decryptAndMaskSensitiveFields(owner) })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('owner'), async (req, res, next) => {
  try {
    const owner = await prisma.owner.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { agreements: true, payments: true } } }
    })
    if (owner._count.agreements > 0 || owner._count.payments > 0) {
      return res.status(400).json({ code: 400, message: '该业主有关联协议或放款记录，无法删除' })
    }
    await prisma.owner.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date() }
    })
    await logOperation('owner', 'delete', 'owner', req.params.id, `删除业主: ${owner.name}`, req)
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router
