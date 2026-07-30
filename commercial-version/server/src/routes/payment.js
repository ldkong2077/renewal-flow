// 放款路由
import express from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { encryptSensitiveFields, decryptAndMaskSensitiveFields, decryptSensitiveFields } from '../utils/crypto.js'
import { parsePagination } from '../middleware/validate.js'

const { Decimal } = Prisma
const router = express.Router()
router.use(authenticate)

// 角色白名单（显式，不复用 requireRole 层级）
const ROLES_APPLY = ['owner', 'manager', 'finance']      // 申请放款
const ROLES_VERIFY = ['owner', 'finance']                // 复核
const ROLES_CONFIRM = ['owner', 'finance']               // 确认放款
const ROLES_CANCEL = ['owner', 'manager']                // 撤销
const ROLES_REVERSE = ['owner', 'manager']               // 冲正
const ROLES_DELETE = ['owner', 'manager']                // 删除（仅未确认可删）

const createPaymentSchema = z.object({
  agreementId: z.string().min(1, '请选择协议'),
  amount: z.union([z.number(), z.string()]).transform(v => new Decimal(v)).refine(d => d.gt(0), '金额必须大于0'),
  method: z.string().optional(),
  applyDate: z.string().optional(),
  accountNo: z.string().optional(),
  bankName: z.string().optional(),
  accountName: z.string().optional(),
  remark: z.string().optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const verifyPaymentSchema = z.object({
  approve: z.boolean().default(true),
  comment: z.string().max(500).optional()
})

const confirmPaymentSchema = z.object({
  payDate: z.string().optional()
})

const cancelPaymentSchema = z.object({
  reason: z.string().min(1, '请填写撤销原因').max(500, '撤销原因不能超过500字')
})

const reversePaymentSchema = z.object({
  amount: z.union([z.number(), z.string()]).transform(v => new Decimal(v)).refine(d => d.gt(0), '冲正金额必须大于0'),
  reason: z.string().min(1, '请填写冲正原因').max(500)
})

const formatPayment = (payment) => ({
  ...payment,
  amount: payment.amount != null ? payment.amount.toString() : null,
  agreementNo: payment.agreement?.agreementNo,
  ownerName: payment.owner?.name
})

const sumAmount = (items, statuses) => items
  .filter(item => (Array.isArray(statuses) ? statuses.includes(item.status) : item.status === statuses))
  .reduce((sum, item) => sum.plus(new Decimal(item.amount || 0)), new Decimal(0))

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { status } = req.query
    const { page, pageSize } = parsePagination(req.query)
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
        skip: (page - 1) * pageSize, take: pageSize
      }),
      prisma.payment.count({ where })
    ])

    res.json({ code: 0, data: { list: payments.map(p => formatPayment(decryptAndMaskSensitiveFields(p))), pagination: { page, pageSize, total } } })
  } catch (error) { next(error) }
})

router.get('/summary', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId

    const [agreementAgg, payments, paymentCounts, reversalAgg] = await Promise.all([
      prisma.agreement.aggregate({
        where: { projectId, status: 'signed' },
        _sum: { totalAmount: true },
        _count: { id: true }
      }),
      prisma.payment.findMany({
        where: { projectId },
        select: { amount: true, status: true }
      }),
      prisma.payment.groupBy({
        by: ['status'],
        where: { projectId },
        _count: { id: true }
      }),
      prisma.paymentReversal.aggregate({
        where: { projectId },
        _sum: { amount: true }
      })
    ])

    const totalAgreementAmount = new Decimal(agreementAgg._sum.totalAmount || 0)
    const pendingAmount = sumAmount(payments, ['pending', 'verifying'])
    const paidAmount = sumAmount(payments, 'paid')
    const cancelledAmount = sumAmount(payments, 'cancelled')
    const reversedAmount = new Decimal(reversalAgg._sum.amount || 0)
    // 已放款净额 = paid - 冲正总额
    const netPaidAmount = paidAmount.minus(reversedAmount)
    const occupiedAmount = pendingAmount.plus(paidAmount).minus(reversedAmount)
    const remainingAvailable = Decimal.max(totalAgreementAmount.minus(occupiedAmount), new Decimal(0))

    res.json({
      code: 0,
      data: {
        totalAgreementAmount: totalAgreementAmount.toFixed(2),
        signedAgreementCount: agreementAgg._count.id,
        pendingAmount: pendingAmount.toFixed(2),
        paidAmount: paidAmount.toFixed(2),
        netPaidAmount: netPaidAmount.toFixed(2),
        reversedAmount: reversedAmount.toFixed(2),
        cancelledAmount: cancelledAmount.toFixed(2),
        occupiedAmount: occupiedAmount.toFixed(2),
        remainingAvailableAmount: remainingAvailable.toFixed(2),
        paymentCounts: Object.fromEntries(paymentCounts.map(item => [item.status, item._count.id]))
      }
    })
  } catch (error) { next(error) }
})

// 单笔详情（附凭证附件）
router.get('/:id', requireResourceAccess('payment'), async (req, res, next) => {
  try {
    const [payment, attachments, reversals] = await Promise.all([
      prisma.payment.findUnique({
        where: { id: req.params.id },
        include: {
          agreement: { select: { agreementNo: true, totalAmount: true } },
          owner: { select: { name: true } }
        }
      }),
      prisma.attachment.findMany({
        where: { entityType: 'payment', entityId: req.params.id },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.paymentReversal.findMany({
        where: { paymentId: req.params.id },
        orderBy: { createdAt: 'desc' }
      })
    ])
    res.json({
      code: 0,
      data: {
        ...formatPayment(decryptAndMaskSensitiveFields(payment)),
        attachments,
        reversals: reversals.map(r => ({ ...r, amount: r.amount.toString() }))
      }
    })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess({ allowedRoles: ROLES_APPLY }), async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body)

    const agreement = await prisma.agreement.findUnique({
      where: { id: data.agreementId },
      include: { owner: true }
    })

    if (!agreement) return res.status(404).json({ code: 404, message: '协议不存在' })

    const projectId = req.params.projectId || data.projectId
    if (agreement.projectId !== projectId) {
      return res.status(400).json({ code: 400, message: '所选协议不属于当前项目' })
    }
    if (agreement.status !== 'signed') {
      return res.status(400).json({ code: 400, message: '仅已签署协议可创建放款申请' })
    }
    if (agreement.totalAmount != null && data.amount.gt(agreement.totalAmount)) {
      return res.status(400).json({ code: 400, message: '放款金额不能超过协议补偿总额' })
    }

    const payment = await prisma.$transaction(async (tx) => {
      const paidAgg = await tx.payment.aggregate({
        where: { agreementId: data.agreementId, status: { in: ['pending', 'verifying', 'paid'] } },
        _sum: { amount: true }
      })
      const reversedAgg = await tx.paymentReversal.aggregate({
        where: { payment: { agreementId: data.agreementId } },
        _sum: { amount: true }
      })
      const occupied = new Decimal(paidAgg._sum.amount || 0).minus(new Decimal(reversedAgg._sum.amount || 0))
      if (agreement.totalAmount != null && occupied.plus(data.amount).gt(agreement.totalAmount)) {
        throw new Error('PAYMENT_AMOUNT_EXCEEDED')
      }

      const count = await tx.payment.count({ where: { projectId } })
      const now = new Date()
      const voucherNo = `FK-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`

      return tx.payment.create({
        data: {
          voucherNo,
          agreementId: data.agreementId,
          ownerId: agreement.ownerId,
          projectId,
          amount: data.amount.toFixed(2),
          method: data.method,
          applyDate: data.applyDate ? new Date(data.applyDate) : new Date(),
          ...encryptSensitiveFields({
            accountNo: data.accountNo,
            bankName: data.bankName,
            accountName: data.accountName
          }),
          remark: data.remark,
          status: 'pending'
        },
        include: {
          agreement: { select: { agreementNo: true } },
          owner: { select: { name: true } }
        }
      })
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })

    await logOperation('payment', 'create', 'payment', payment.id, `创建放款申请: ${payment.voucherNo}，金额: ${data.amount.toFixed(2)}元`, req)
    res.json({ code: 0, message: '创建成功', data: formatPayment(payment) })
  } catch (error) {
    if (error.message === 'PAYMENT_AMOUNT_EXCEEDED') {
      return res.status(400).json({ code: 400, message: '累计放款金额不能超过协议补偿总额' })
    }
    next(error)
  }
})

// 复核（finance/owner）：pending → verifying / rejected
router.put('/:id/verify', requireResourceAccess('payment', { allowedRoles: ROLES_VERIFY }), async (req, res, next) => {
  try {
    const data = verifyPaymentSchema.parse(req.body)
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } })
    if (!payment) return res.status(404).json({ code: 404, message: '放款记录不存在' })
    if (payment.status !== 'pending') {
      return res.status(400).json({ code: 400, message: `放款记录状态为"${payment.status}"，无法复核。仅待复核记录可复核` })
    }
    const nextStatus = data.approve ? 'verifying' : 'rejected'
    const updated = await prisma.payment.update({
      where: { id: req.params.id },
      data: {
        status: nextStatus,
        verifierId: req.user.id,
        verifiedAt: new Date()
      }
    })
    await logOperation('payment', 'verify', 'payment', updated.id,
      `${data.approve ? '通过' : '驳回'}复核: ${updated.voucherNo}${data.comment ? '，意见：' + data.comment : ''}`, req)
    res.json({ code: 0, message: data.approve ? '复核通过' : '复核已驳回', data: formatPayment(updated) })
  } catch (error) { next(error) }
})

// 确认放款（finance/owner）：verifying → paid（或兼容旧数据允许 pending → paid，若未启用复核）
router.put('/:id/confirm', requireResourceAccess('payment', { allowedRoles: ROLES_CONFIRM }), async (req, res, next) => {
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

    // 允许 verifying → paid（推荐）或 pending → paid（兼容）
    if (payment.status !== 'verifying' && payment.status !== 'pending') {
      return res.status(400).json({
        code: 400,
        message: `放款记录状态为"${payment.status}"，无法确认放款`
      })
    }

    if (payment.agreement.status !== 'signed') {
      return res.status(400).json({
        code: 400,
        message: '关联协议尚未签署，无法确认放款'
      })
    }

    if (payment.agreement.totalAmount != null) {
      const paidAgg = await prisma.payment.aggregate({
        where: {
          agreementId: payment.agreementId,
          status: 'paid',
          id: { not: payment.id }
        },
        _sum: { amount: true }
      })
      const reversedAgg = await prisma.paymentReversal.aggregate({
        where: { payment: { agreementId: payment.agreementId } },
        _sum: { amount: true }
      })
      const netPaid = new Decimal(paidAgg._sum.amount || 0).minus(new Decimal(reversedAgg._sum.amount || 0))
      if (netPaid.plus(new Decimal(payment.amount)).gt(payment.agreement.totalAmount)) {
        return res.status(400).json({ code: 400, message: '累计确认放款金额不能超过协议补偿总额' })
      }
    }

    const payDate = data.payDate ? new Date(data.payDate) : new Date()
    const updated = await prisma.payment.update({
      where: { id: req.params.id },
      data: { status: 'paid', payDate, confirmerId: req.user.id }
    })

    await logOperation(
      'payment', 'confirm', 'payment', updated.id,
      `确认放款: ${updated.voucherNo}，金额: ${new Decimal(updated.amount).toFixed(2)}元，放款日期: ${payDate.toISOString().split('T')[0]}`,
      req
    )

    res.json({ code: 0, message: '放款确认成功', data: formatPayment(updated) })
  } catch (error) { next(error) }
})

// 撤销（owner/manager）：pending/verifying/rejected → cancelled；已放款请用 reverse
router.put('/:id/cancel', requireResourceAccess('payment', { allowedRoles: ROLES_CANCEL }), async (req, res, next) => {
  try {
    const data = cancelPaymentSchema.parse(req.body)

    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id },
      include: { agreement: { select: { agreementNo: true } } }
    })

    if (!payment) {
      return res.status(404).json({ code: 404, message: '放款记录不存在' })
    }

    if (payment.status === 'paid') {
      return res.status(400).json({
        code: 400,
        message: '已放款记录请使用"冲正"，撤销仅用于未放款记录'
      })
    }

    if (payment.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '记录已撤销，无需重复操作' })
    }

    const updated = await prisma.payment.update({
      where: { id: req.params.id },
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: req.user.id,
        cancelReason: data.reason
      }
    })

    await logOperation(
      'payment', 'cancel', 'payment', updated.id,
      `撤销放款: ${updated.voucherNo}，金额: ${new Decimal(updated.amount).toFixed(2)}元，原因: ${data.reason}`,
      req
    )

    res.json({ code: 0, message: '放款撤销成功', data: formatPayment(updated) })
  } catch (error) { next(error) }
})

// 冲正（owner/manager）：paid 状态下写一笔负金额流水，保留 Payment 主记录状态
router.post('/:id/reverse', requireResourceAccess('payment', { allowedRoles: ROLES_REVERSE }), async (req, res, next) => {
  try {
    const data = reversePaymentSchema.parse(req.body)
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } })
    if (!payment) return res.status(404).json({ code: 404, message: '放款记录不存在' })
    if (payment.status !== 'paid') {
      return res.status(400).json({ code: 400, message: '仅已放款记录可冲正' })
    }
    // 冲正金额不能超过原放款金额减去已冲正额
    const existingReversal = await prisma.paymentReversal.aggregate({
      where: { paymentId: payment.id },
      _sum: { amount: true }
    })
    const alreadyReversed = new Decimal(existingReversal._sum.amount || 0)
    const originalAmount = new Decimal(payment.amount)
    const maxReversible = originalAmount.minus(alreadyReversed)
    if (data.amount.gt(maxReversible)) {
      return res.status(400).json({
        code: 400,
        message: `冲正金额不能超过可冲正余额 ${maxReversible.toFixed(2)} 元`
      })
    }

    const reversal = await prisma.paymentReversal.create({
      data: {
        paymentId: payment.id,
        projectId: payment.projectId,
        amount: data.amount.toFixed(2),
        reason: data.reason,
        operatorId: req.user.id
      }
    })

    await logOperation('payment', 'reverse', 'payment', payment.id,
      `冲正放款 ${payment.voucherNo}：金额 ${data.amount.toFixed(2)} 元，原因：${data.reason}`, req)

    res.json({ code: 0, message: '冲正成功', data: { ...reversal, amount: reversal.amount.toString() } })
  } catch (error) { next(error) }
})

// 删除（owner/manager，且必须未确认）
router.delete('/:id', requireResourceAccess('payment', { allowedRoles: ROLES_DELETE }), async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } })
    if (!payment) return res.status(404).json({ code: 404, message: '放款记录不存在' })
    if (payment.status === 'paid') {
      return res.status(400).json({ code: 400, message: '已放款记录无法删除，请使用冲正并保留审计记录' })
    }
    await prisma.payment.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date() }
    })
    await logOperation('payment', 'delete', 'payment', req.params.id,
      `删除放款记录: ${payment.voucherNo}（状态: ${payment.status}）`, req)
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

// 查看完整银行信息（需 finance/owner 角色 + 审计留痕）
router.get('/:id/sensitive', requireResourceAccess('payment', { allowedRoles: ['owner', 'finance'] }), async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id },
      select: { id: true, voucherNo: true, accountNo: true, bankName: true, accountName: true }
    })
    if (!payment) return res.status(404).json({ code: 404, message: '放款记录不存在' })
    await logOperation('payment', 'reveal_sensitive', 'payment', payment.id,
      `查看放款完整银行信息: ${payment.voucherNo}`, req)
    res.json({ code: 0, data: decryptSensitiveFields(payment) })
  } catch (error) { next(error) }
})

export default router
