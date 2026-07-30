// 协议路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { invalidateStatsCache } from './project.js'

const router = express.Router()

router.use(authenticate)

const createAgreementSchema = z.object({
  ownerId: z.string().min(1, '请选择业主'),
  propertyId: z.string().min(1, '请选择物业'),
  buildingArea: z.number().positive('建筑面积必须大于0').optional(),
  landArea: z.number().optional(),
  unitPrice: z.number().positive('单价必须大于0').optional(),
  totalAmount: z.number().positive('总金额必须大于0').optional(),
  terms: z.any().optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const signAgreementSchema = z.object({
  signDate: z.string().optional(),
  signLocation: z.string().optional()
})

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { status, search, page = 1, pageSize = 20 } = req.query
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
        take: parseInt(pageSize)
      }),
      prisma.agreement.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: agreements,
        pagination: { page: parseInt(page), pageSize: parseInt(pageSize), total }
      }
    })
  } catch (error) {
    next(error)
  }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = createAgreementSchema.parse(req.body)
    const projectId = req.params.projectId || data.projectId

    const agreement = await prisma.$transaction(async (tx) => {
      const count = await tx.agreement.count({ where: { projectId } })
      const agreementNo = `XC-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`

      return tx.agreement.create({
        data: {
          agreementNo,
          ownerId: data.ownerId,
          propertyId: data.propertyId,
          projectId,
          buildingArea: data.buildingArea,
          landArea: data.landArea,
          unitPrice: data.unitPrice,
          totalAmount: data.totalAmount,
          terms: data.terms,
          status: 'draft'
        },
        include: {
          owner: { select: { name: true } },
          property: { select: { name: true } }
        }
      })
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })

    await logOperation('agreement', 'create', 'agreement', agreement.id,
      `创建协议: ${agreement.agreementNo}`, req)

    await invalidateStatsCache(agreement.projectId)

    res.json({ code: 0, message: '创建成功', data: agreement })
  } catch (error) {
    next(error)
  }
})

router.put('/:id', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const old = await prisma.agreement.findUnique({ where: { id: req.params.id } })

    const agreement = await prisma.agreement.update({
      where: { id: req.params.id },
      data: req.body
    })

    await logOperation('agreement', 'update', 'agreement', agreement.id,
      `更新协议: ${old?.agreementNo}`, req)

    await invalidateStatsCache(agreement.projectId)

    res.json({ code: 0, message: '更新成功', data: agreement })
  } catch (error) {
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

    if (agreement.status !== 'draft') {
      return res.status(400).json({
        code: 400,
        message: `协议当前状态为"${agreement.status}"，无法签署。仅草稿状态的协议可签署`
      })
    }

    if (!agreement.totalAmount || agreement.totalAmount <= 0) {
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
      `签署协议: ${updated.agreementNo}，补偿金额: ${updated.totalAmount}元，签署日期: ${updated.signDate?.toISOString().split('T')[0]}`, req)

    await invalidateStatsCache(updated.projectId)

    res.json({ code: 0, message: '协议签署成功', data: updated })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', requireResourceAccess('agreement'), async (req, res, next) => {
  try {
    const agreement = await prisma.agreement.findUnique({ where: { id: req.params.id } })

    if (agreement.status === 'signed') {
      return res.status(400).json({ code: 400, message: '已签订的协议不能删除' })
    }

    await prisma.agreement.delete({ where: { id: req.params.id } })

    await logOperation('agreement', 'delete', 'agreement', req.params.id,
      `删除协议: ${agreement?.agreementNo}`, req)

    await invalidateStatsCache(agreement.projectId)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    next(error)
  }
})

export default router