// 补偿标准路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()
router.use(authenticate)

// ============================================
// CompensationItem（补偿项字典，租户级）
// ============================================

const itemSchema = z.object({
  name: z.string().min(1, '名称不能为空').max(50),
  code: z.string().min(1, '编码不能为空').max(50).regex(/^[a-zA-Z0-9_-]+$/, '编码只能包含字母数字下划线短横线'),
  category: z.enum(['main', 'decoration', 'relocation', 'temp_housing', 'reward', 'ancillary']),
  unit: z.string().min(1).max(20),
  computeMode: z.enum(['by_area', 'by_unit', 'fixed']),
  formula: z.string().max(200).optional().nullable(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional()
})

// 列表
router.get('/items', async (req, res, next) => {
  try {
    const items = await prisma.compensationItem.findMany({
      where: { tenantId: req.tenant.id },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    })
    res.json({ code: 0, data: items })
  } catch (error) { next(error) }
})

// 新增
router.post('/items', async (req, res, next) => {
  try {
    const data = itemSchema.parse(req.body)
    const item = await prisma.compensationItem.create({
      data: { ...data, tenantId: req.tenant.id }
    })
    await logOperation('compensation', 'create-item', 'compensationItem', item.id,
      `新增补偿项：${item.name}(${item.code})`, req)
    res.json({ code: 0, message: '创建成功', data: item })
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ code: 400, message: '编码已存在，请更换' })
    }
    next(error)
  }
})

// 更新
router.put('/items/:id', async (req, res, next) => {
  try {
    const existing = await prisma.compensationItem.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id }
    })
    if (!existing) return res.status(404).json({ code: 404, message: '补偿项不存在' })
    const data = itemSchema.partial().parse(req.body)
    const item = await prisma.compensationItem.update({
      where: { id: req.params.id },
      data
    })
    await logOperation('compensation', 'update-item', 'compensationItem', item.id,
      `更新补偿项：${item.name}(${item.code})`, req)
    res.json({ code: 0, message: '更新成功', data: item })
  } catch (error) { next(error) }
})

// 停用/启用（软删除）
router.delete('/items/:id', async (req, res, next) => {
  try {
    const existing = await prisma.compensationItem.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id }
    })
    if (!existing) return res.status(404).json({ code: 404, message: '补偿项不存在' })
    // 若已被标准/明细引用，仅停用；未引用则可硬删
    const [stdCount, lineCount] = await Promise.all([
      prisma.compensationStandard.count({ where: { itemId: existing.id } }),
      prisma.agreementLineItem.count({ where: { itemId: existing.id } })
    ])
    if (stdCount > 0 || lineCount > 0) {
      await prisma.compensationItem.update({
        where: { id: existing.id },
        data: { isActive: false }
      })
      await logOperation('compensation', 'deactivate-item', 'compensationItem', existing.id,
        `停用补偿项（已被引用无法删除）：${existing.name}`, req)
      return res.json({ code: 0, message: '已停用（该项被历史标准或协议明细引用）' })
    }
    await prisma.compensationItem.delete({ where: { id: existing.id } })
    await logOperation('compensation', 'delete-item', 'compensationItem', existing.id,
      `删除补偿项：${existing.name}`, req)
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

// ============================================
// CompensationStandard（补偿标准，项目级）
// ============================================

const standardSchema = z.object({
  itemId: z.string().min(1, '请选择补偿项'),
  propertyType: z.string().optional().nullable(),
  structureType: z.string().optional().nullable(),
  usageType: z.string().optional().nullable(),
  unitPrice: z.union([z.number(), z.string()]).transform(v => String(v)),
  effectiveFrom: z.string().min(1, '生效日期不能为空'),
  effectiveTo: z.string().optional().nullable(),
  projectId: z.string().min(1, '缺少项目ID')
})

// 项目下所有标准
router.get('/standards', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const standards = await prisma.compensationStandard.findMany({
      where: { projectId },
      include: {
        item: { select: { id: true, name: true, code: true, category: true, unit: true, computeMode: true } }
      },
      orderBy: [{ effectiveFrom: 'desc' }]
    })
    res.json({ code: 0, data: standards })
  } catch (error) { next(error) }
})

// 新增标准（manager+）
router.post('/standards', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const data = standardSchema.parse(req.body)
    // 校验 itemId 属于当前租户
    const item = await prisma.compensationItem.findFirst({
      where: { id: data.itemId, tenantId: req.tenant.id }
    })
    if (!item) return res.status(400).json({ code: 400, message: '所选补偿项不属于当前租户' })

    const std = await prisma.compensationStandard.create({
      data: {
        itemId: data.itemId,
        projectId: data.projectId,
        propertyType: data.propertyType || null,
        structureType: data.structureType || null,
        usageType: data.usageType || null,
        unitPrice: data.unitPrice,
        effectiveFrom: new Date(data.effectiveFrom),
        effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null
      },
      include: { item: true }
    })
    await logOperation('compensation', 'create-standard', 'compensationStandard', std.id,
      `新增补偿标准：${item.name} 单价 ${data.unitPrice}`, req)
    res.json({ code: 0, message: '创建成功', data: std })
  } catch (error) { next(error) }
})

// 更新标准
router.put('/standards/:id', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const existing = await prisma.compensationStandard.findUnique({
      where: { id: req.params.id },
      include: { project: true }
    })
    if (!existing) return res.status(404).json({ code: 404, message: '补偿标准不存在' })
    if (existing.project.tenantId !== req.tenant.id) {
      return res.status(403).json({ code: 403, message: '无权修改此标准' })
    }
    const data = standardSchema.partial().parse(req.body)
    const updated = await prisma.compensationStandard.update({
      where: { id: req.params.id },
      data: {
        propertyType: data.propertyType,
        structureType: data.structureType,
        usageType: data.usageType,
        unitPrice: data.unitPrice,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : undefined,
        effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : (data.effectiveTo === null ? null : undefined)
      },
      include: { item: true }
    })
    await logOperation('compensation', 'update-standard', 'compensationStandard', updated.id,
      `更新补偿标准：${updated.item.name}`, req)
    res.json({ code: 0, message: '更新成功', data: updated })
  } catch (error) { next(error) }
})

// 停用（设置 effectiveTo=now）或删除
router.delete('/standards/:id', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const existing = await prisma.compensationStandard.findUnique({
      where: { id: req.params.id },
      include: { project: true, item: true }
    })
    if (!existing) return res.status(404).json({ code: 404, message: '补偿标准不存在' })
    if (existing.project.tenantId !== req.tenant.id) {
      return res.status(403).json({ code: 403, message: '无权删除此标准' })
    }
    // 若已被明细引用（agreement_line_items 无直接外键但历史金额已冗余），可直接删；这里选择保守：设置 effectiveTo=now
    await prisma.compensationStandard.update({
      where: { id: existing.id },
      data: { effectiveTo: new Date() }
    })
    await logOperation('compensation', 'deactivate-standard', 'compensationStandard', existing.id,
      `停用补偿标准：${existing.item.name}`, req)
    res.json({ code: 0, message: '已停用' })
  } catch (error) { next(error) }
})

export default router
