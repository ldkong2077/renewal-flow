// 放款路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()
router.use(authenticate)

const createPaymentSchema = z.object({
  agreementId: z.string().min(1, '请选择协议'),
  amount: z.number().positive('金额必须大于0'),
  method: z.string().optional(),
  applyDate: z.string().optional(),
  accountNo: z.string().optional(),
  bankName: z.string().optional(),
  accountName: z.string().optional(),
  remark: z.string().optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const confirmPaymentSchema = z.object({
  payDate: z.string().optional()
})

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { status, page = 1, pageSize = 20 } = req.query
    const where = { projectId }
    if (status) where.status = status

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          agreement: { select: { agreementNo: true } },
          owner: { select: { name: true } }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize, take: parseInt(pageSize)
      }),
      prisma.payment.count({ where })
    ])

    res.json({ code: 0, data: { list: payments, pagination: { page: parseInt(page), pageSize: parseInt(pageSize), total } } })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body)

    const agreement = await prisma.agreement.findUnique({
      where: { id: data.agreementId },
      include: { owner: true }
    })

    if (!agreement) return res.status(404).json({ code: 404, message: '协议不存在' })

    const projectId = req.params.projectId || data.projectId

    const payment = await prisma.$transaction(async (tx) => {
      const count = await tx.payment.count({ where: { projectId } })
      const voucherNo = `FK-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`

      return tx.payment.create({
        data: {
          voucherNo,
          agreementId: data.agreementId,
          ownerId: agreement.ownerId,
          projectId,
          amount: data.amount,
          method: data.method,
          applyDate: data.applyDate ? new Date(data.applyDate) : new Date(),
          accountNo: data.accountNo,
          bankName: data.bankName,
          accountName: data.accountName,
          remark: data.remark,
          status: 'pending'
        }
      })
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })

    await logOperation('payment', 'create', 'payment', payment.id, `创建放款申请: ${payment.voucherNo}`, req)
    res.json({ code: 0, message: '创建成功', data: payment })
  } catch (error) { next(error) }
})

router.put('/:id/confirm', requireResourceAccess('payment'), async (req, res, next) => {
  try {
    const data = confirmPaymentSchema.parse(req.body)

    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id },
      include: {
        agreement: { select: { id: true, status: true, agreementNo: true, totalAmount: true } }
      }
    })

    if (!payment) {
      return res.status(404).json({ code: 404, message: '放款记录不存在' })
    }

    if (payment.status !== 'pending') {
      return res.status(400).json({
        code: 400,
        message: `放款记录状态为"${payment.status}"，无法重复确认。仅待放款状态可确认`
      })
    }

    if (payment.agreement.status !== 'signed') {
      return res.status(400).json({
        code: 400,
        message: '关联协议尚未签署，无法确认放款'
      })
    }

    const payDate = data.payDate ? new Date(data.payDate) : new Date()
    const updated = await prisma.payment.update({
      where: { id: req.params.id },
      data: { status: 'paid', payDate }
    })

    await logOperation(
      'payment', 'confirm', 'payment', updated.id,
      `确认放款: ${updated.voucherNo}，金额: ${updated.amount}元，放款日期: ${payDate.toISOString().split('T')[0]}`,
      req
    )

    res.json({ code: 0, message: '放款确认成功', data: updated })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('payment'), async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } })
    if (payment.status === 'paid') return res.status(400).json({ code: 400, message: '已放款记录无法删除' })
    await prisma.payment.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router