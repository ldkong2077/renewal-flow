// 协议路由
import express from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import {
  canSignAgreementStatus,
  signableAgreementStatuses,
  AGREEMENT_LOCKED_STATUSES,
  AGREEMENT_EDITABLE_AFTER_LOCK
} from '../services/commercialRules.js'
import { generateLineItems, calculateTotal, validateLineItem } from '../services/compensationEngine.js'
import { parsePagination } from '../middleware/validate.js'

const { Decimal } = Prisma

const router = express.Router()

router.use(authenticate)

const lineItemInput = z.object({
  id: z.string().optional(),
  itemId: z.string().optional().nullable(),
  name: z.string().min(1, '明细名称必填'),
  quantity: z.union([z.number(), z.string()]).transform(v => new Decimal(v)),
  unitPrice: z.union([z.number(), z.string()]).transform(v => new Decimal(v)),
  amount: z.union([z.number(), z.string()]).transform(v => new Decimal(v)),
  remark: z.string().optional().nullable(),
  sortOrder: z.number().int().optional()
})

const createAgreementSchema = z.object({
  ownerId: z.string().min(1, '请选择业主'),
  propertyId: z.string().min(1, '请选择物业'),
  buildingArea: z.number().positive('建筑面积必须大于0').optional(),
  landArea: z.number().optional(),
  unitPrice: z.union([z.number(), z.string()]).transform(v => v == null ? null : new Decimal(v)).optional().nullable(),
  totalAmount: z.union([z.number(), z.string()]).transform(v => v == null ? null : new Decimal(v)).optional().nullable(),
  terms: z.any().optional(),
  lineItems: z.array(lineItemInput).optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const updateAgreementSchema = createAgreementSchema.partial().extend({
  status: z.enum(['draft', 'pending', 'approved', 'signed', 'cancelled']).optional(),
  signDate: z.string().optional().nullable(),
  signLocation: z.string().optional().nullable()
})

const signAgreementSchema = z.object({
  signDate: z.string().optional(),
  signLocation: z.string().optional()
})

const formatAgreement = (agreement) => ({
  ...agreement,
  unitPrice: agreement.unitPrice != null ? agreement.unitPrice.toString() : null,
  totalAmount: agreement.totalAmount != null ? agreement.totalAmount.toString() : null,
  lineItems: (agreement.lineItems || []).map(li => ({
    ...li,
    quantity: li.quantity?.toString(),
    unitPrice: li.unitPrice?.toString(),
    amount: li.amount?.toString()
  })),
  ownerName: agreement.owner?.name,
  propertyName: agreement.property?.name,
  propertyAddress: agreement.property?.address
})

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { status, search } = req.query
    const { page, pageSize } = parsePagination(req.query)
    const projectId = req.query.projectId

    const where = { projectId }

    if (status) where.status = status
    if (search) {
      where.OR = [
        { agreementNo: { contains: search } },
        { owner: { name: { contains: search } } }
      ]
    }

    const [agreements, total] = await Promise.all([
      prisma.agreement.findMany({
        where,
        include: {
          owner: { select: { id: true, name: true } },
          property: { select: { id: true, name: true, address: true } }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.agreement.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: agreements.map(formatAgreement),
        pagination: { page, pageSize, total }
      }
    })
  } catch (error) {
    next(error)
  }
})

// 单条详情（带明细）
router.get('/:id', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const agreement = await prisma.agreement.findUnique({
      where: { id: req.params.id },
      include: {
        owner: { select: { id: true, name: true } },
        property: { select: { id: true, name: true, address: true } },
        lineItems: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }
      }
    })
    if (!agreement) return res.status(404).json({ code: 404, message: '协议不存在' })
    res.json({ code: 0, data: formatAgreement(agreement) })
  } catch (error) { next(error) }
})

// 明细计算校验：若 lineItems 传入，校验并覆盖 totalAmount
const buildLineItemsData = (rawItems) => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return { lineItems: null, totalAmount: null }
  const invalid = rawItems.map((r, i) => ({ i, err: validateLineItem(r) })).find(x => x.err)
  if (invalid) throw new Error(invalid.err)
  const totalAmount = calculateTotal(rawItems)
  return {
    lineItems: rawItems.map((r, idx) => ({
      itemId: r.itemId || null,
      name: r.name,
      quantity: new Decimal(r.quantity).toFixed(4),
      unitPrice: new Decimal(r.unitPrice).toFixed(2),
      amount: new Decimal(r.amount).toFixed(2),
      remark: r.remark || null,
      sortOrder: r.sortOrder ?? idx
    })),
    totalAmount: totalAmount.toFixed(2)
  }
}

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = createAgreementSchema.parse(req.body)
    const projectId = req.params.projectId || data.projectId

    const [owner, property] = await Promise.all([
      prisma.owner.findFirst({ where: { id: data.ownerId, projectId } }),
      prisma.property.findFirst({ where: { id: data.propertyId, projectId } })
    ])

    if (!owner) return res.status(400).json({ code: 400, message: '所选业主不属于当前项目' })
    if (!property) return res.status(400).json({ code: 400, message: '所选物业不属于当前项目' })

    let lineItemsPayload = null
    let totalAmountFinal = data.totalAmount ? data.totalAmount.toFixed(2) : null
    if (Array.isArray(data.lineItems) && data.lineItems.length > 0) {
      try {
        const built = buildLineItemsData(data.lineItems)
        lineItemsPayload = built.lineItems
        totalAmountFinal = built.totalAmount
      } catch (err) {
        return res.status(400).json({ code: 400, message: err.message })
      }
    }

    const agreement = await prisma.$transaction(async (tx) => {
      const count = await tx.agreement.count({ where: { projectId } })
      const now = new Date()
      const agreementNo = `XC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`

      return tx.agreement.create({
        data: {
          agreementNo,
          ownerId: data.ownerId,
          propertyId: data.propertyId,
          projectId,
          buildingArea: data.buildingArea,
          landArea: data.landArea,
          unitPrice: data.unitPrice ? data.unitPrice.toFixed(2) : null,
          totalAmount: totalAmountFinal,
          terms: data.terms,
          status: 'draft',
          ...(lineItemsPayload && { lineItems: { create: lineItemsPayload } })
        },
        include: {
          owner: { select: { name: true } },
          property: { select: { name: true, address: true } },
          lineItems: true
        }
      })
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })

    await logOperation('agreement', 'create', 'agreement', agreement.id,
      `创建协议: ${agreement.agreementNo}${totalAmountFinal ? '，金额: ' + totalAmountFinal + '元' : ''}`, req)

    res.json({ code: 0, message: '创建成功', data: formatAgreement(agreement) })
  } catch (error) {
    next(error)
  }
})

router.put('/:id', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const old = await prisma.agreement.findUnique({ where: { id: req.params.id } })
    if (!old) return res.status(404).json({ code: 404, message: '协议不存在' })

    const data = updateAgreementSchema.parse(req.body)

    // 已签署/已取消：只允许改辅助字段
    if (AGREEMENT_LOCKED_STATUSES.includes(old.status)) {
      const modifiedKeys = Object.keys(req.body).filter(k => data[k] !== undefined && !AGREEMENT_EDITABLE_AFTER_LOCK.includes(k))
      if (modifiedKeys.length > 0) {
        return res.status(400).json({
          code: 400,
          message: `已${old.status === 'signed' ? '签署' : '取消'}的协议不可修改字段：${modifiedKeys.join(', ')}`
        })
      }
    }

    if (data.ownerId) {
      const owner = await prisma.owner.findFirst({ where: { id: data.ownerId, projectId: req.project.id } })
      if (!owner) return res.status(400).json({ code: 400, message: '所选业主不属于当前项目' })
    }

    if (data.propertyId) {
      const property = await prisma.property.findFirst({ where: { id: data.propertyId, projectId: req.project.id } })
      if (!property) return res.status(400).json({ code: 400, message: '所选物业不属于当前项目' })
    }

    // 明细覆盖式更新
    let lineItemsPayload = null
    let totalAmountFinal
    if (Array.isArray(data.lineItems)) {
      try {
        const built = buildLineItemsData(data.lineItems)
        lineItemsPayload = built.lineItems
        totalAmountFinal = built.totalAmount
      } catch (err) {
        return res.status(400).json({ code: 400, message: err.message })
      }
    } else if (data.totalAmount !== undefined) {
      totalAmountFinal = data.totalAmount ? data.totalAmount.toFixed(2) : null
    }

    const agreement = await prisma.$transaction(async (tx) => {
      return tx.agreement.update({
        where: { id: req.params.id },
        data: {
          ownerId: data.ownerId,
          propertyId: data.propertyId,
          buildingArea: data.buildingArea,
          landArea: data.landArea,
          unitPrice: data.unitPrice ? data.unitPrice.toFixed(2) : (data.unitPrice === null ? null : undefined),
          totalAmount: totalAmountFinal !== undefined ? totalAmountFinal : undefined,
          terms: data.terms,
          status: data.status,
          signDate: data.signDate ? new Date(data.signDate) : (data.signDate === null ? null : undefined),
          signLocation: data.signLocation,
          ...(lineItemsPayload && { lineItems: { set: lineItemsPayload.map(item => ({ ...item, agreementId: req.params.id })) } })
        },
        include: {
          owner: { select: { name: true } },
          property: { select: { name: true, address: true } },
          lineItems: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }
        }
      })
    })

    await logOperation('agreement', 'update', 'agreement', agreement.id,
      `更新协议: ${old.agreementNo}`, req)

    res.json({ code: 0, message: '更新成功', data: formatAgreement(agreement) })
  } catch (error) {
    next(error)
  }
})

// 按补偿标准生成明细（不落库，仅返回明细数组供前端预览确认；前端再走 PUT 保存）
router.post('/:id/generate-line-items', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const agreement = await prisma.agreement.findUnique({ where: { id: req.params.id } })
    if (!agreement) return res.status(404).json({ code: 404, message: '协议不存在' })
    if (AGREEMENT_LOCKED_STATUSES.includes(agreement.status)) {
      return res.status(400).json({ code: 400, message: '已签署或已取消的协议不可重新生成明细' })
    }
    const result = await prisma.$transaction(async (tx) => generateLineItems(agreement.propertyId, agreement.projectId, tx))
    res.json({
      code: 0,
      data: {
        lineItems: result.lineItems.map(li => ({
          ...li,
          quantity: li.quantity.toFixed(4),
          unitPrice: li.unitPrice.toFixed(2),
          amount: li.amount.toFixed(2)
        })),
        totalAmount: result.totalAmount.toFixed(2)
      }
    })
  } catch (error) {
    if (error.message === '物业不存在') return res.status(404).json({ code: 404, message: '物业不存在' })
    next(error)
  }
})

router.put('/:id/sign', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const data = signAgreementSchema.parse(req.body)

    const agreement = await prisma.agreement.findUnique({
      where: { id: req.params.id },
      include: {
        owner: { select: { id: true, idNumber: true, accountNo: true, bankName: true } },
        property: {
          select: {
            id: true,
            surveys: { select: { id: true }, take: 1 }
          }
        }
      }
    })

    if (!agreement) {
      return res.status(404).json({ code: 404, message: '协议不存在' })
    }

    if (!canSignAgreementStatus(agreement.status)) {
      return res.status(400).json({
        code: 400,
        message: `协议当前状态为"${agreement.status}"，无法签署。仅${signableAgreementStatuses.join('、')}状态的协议可签署`
      })
    }

    if (!agreement.totalAmount || new Decimal(agreement.totalAmount).lte(0)) {
      return res.status(400).json({
        code: 400,
        message: '协议补偿金额未填写，请先完善协议信息'
      })
    }

    if (!agreement.owner.idNumber) {
      return res.status(400).json({
        code: 400,
        message: '业主身份证号未填写，请先完善业主信息'
      })
    }

    if (!agreement.owner.accountNo || !agreement.owner.bankName) {
      return res.status(400).json({
        code: 400,
        message: '业主银行账户信息不完整，请先完善业主信息'
      })
    }

    if (!agreement.property.surveys || agreement.property.surveys.length === 0) {
      return res.status(400).json({
        code: 400,
        message: '关联物业尚未完成测绘，请先完成测绘记录'
      })
    }

    const updated = await prisma.agreement.update({
      where: { id: req.params.id },
      data: {
        status: 'signed',
        signDate: data.signDate ? new Date(data.signDate) : new Date(),
        signLocation: data.signLocation
      }
    })

    await prisma.property.update({
      where: { id: updated.propertyId },
      data: { status: 'signed' }
    })

    await logOperation('agreement', 'sign', 'agreement', updated.id,
      `签署协议: ${updated.agreementNo}，补偿金额: ${new Decimal(updated.totalAmount).toFixed(2)}元，签署日期: ${updated.signDate?.toISOString().split('T')[0]}`, req)

    res.json({ code: 0, message: '协议签署成功', data: formatAgreement(updated) })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const agreement = await prisma.agreement.findUnique({ where: { id: req.params.id } })

    if (!agreement) return res.status(404).json({ code: 404, message: '协议不存在' })

    if (agreement.status === 'signed') {
      return res.status(400).json({ code: 400, message: '已签订的协议不能删除' })
    }

    await prisma.agreement.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date() }
    })

    await logOperation('agreement', 'delete', 'agreement', req.params.id,
      `删除协议: ${agreement?.agreementNo}`, req)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    next(error)
  }
})

export default router
