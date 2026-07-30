import { jest, describe, it, expect, beforeEach } from '@jest/globals'
import express from 'express'
import request from 'supertest'
import {
  mockPendingPayment,
  mockPaidPayment,
  mockPendingPaymentUnsignedAgreement
} from '../fixtures/index.js'

const mockLogOperation = jest.fn().mockResolvedValue(undefined)

const mockPrisma = {
  payment: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn()
  },
  agreement: {
    findUnique: jest.fn()
  },
  operationLog: {
    create: jest.fn()
  },
  $connect: jest.fn(),
  $disconnect: jest.fn()
}

mockPrisma.$connect.mockResolvedValue(undefined)
mockPrisma.$disconnect.mockResolvedValue(undefined)
mockPrisma.operationLog.create.mockResolvedValue({})

jest.unstable_mockModule('../../src/db/index.js', () => ({ default: mockPrisma }))
jest.unstable_mockModule('../../src/db/redis.js', () => ({ default: null }))
jest.unstable_mockModule('../../src/services/logService.js', () => ({
  logOperation: mockLogOperation,
  getOperationLogs: jest.fn().mockResolvedValue({ logs: [], total: 0 })
}))
jest.unstable_mockModule('../../src/middleware/auth.js', () => ({
  authenticate: (req, res, next) => {
    req.user = { id: 'user-001', tenant: { id: 'tenant-001' } }
    req.tenant = { id: 'tenant-001' }
    next()
  },
  requireProjectAccess: () => (req, res, next) => {
    req.project = { id: 'project-001', tenantId: 'tenant-001' }
    req.projectMembership = { role: 'manager' }
    next()
  },
  requireResourceAccess: (modelName) => async (req, res, next) => {
    const resource = await mockPrisma[modelName].findUnique({
      where: { id: req.params.id },
      select: { projectId: true }
    })
    if (!resource) return next()
    req.params.projectId = resource.projectId
    req.project = { id: resource.projectId, tenantId: 'tenant-001' }
    next()
  }
}))

const { default: paymentRoutes } = await import('../../src/routes/payment.js')

describe('Payment API - 放款确认接口 (PUT /:id/confirm)', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrisma.$connect.mockResolvedValue(undefined)
    mockPrisma.$disconnect.mockResolvedValue(undefined)
    mockPrisma.operationLog.create.mockResolvedValue({})
    app = express()
    app.use(express.json())
    app.use('/api/payments', paymentRoutes)
  })

  describe('正常确认流程', () => {
    it('pending状态 + 已签署协议时应确认成功', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(mockPendingPayment)
      mockPrisma.payment.update.mockResolvedValue({
        ...mockPendingPayment,
        status: 'paid',
        payDate: new Date('2024-06-15')
      })

      const res = await request(app)
        .put('/api/payments/payment-001/confirm')
        .send({ payDate: '2024-06-15' })

      expect(res.status).toBe(200)
      expect(res.body.code).toBe(0)
      expect(res.body.message).toBe('放款确认成功')
      expect(res.body.data.status).toBe('paid')
    })

    it('确认后应记录审计日志（包含金额和日期）', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(mockPendingPayment)
      mockPrisma.payment.update.mockResolvedValue({
        ...mockPendingPayment,
        status: 'paid',
        payDate: new Date('2024-06-15')
      })

      await request(app)
        .put('/api/payments/payment-001/confirm')
        .send({ payDate: '2024-06-15' })

      expect(mockLogOperation).toHaveBeenCalledWith(
        'payment', 'confirm', 'payment', 'payment-001',
        expect.stringMatching(/金额.*500000.*元.*放款日期.*2024-06-15/),
        expect.anything()
      )
    })
  })

  describe('存在性校验', () => {
    it('放款记录不存在时应返回404', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(null)

      const res = await request(app)
        .put('/api/payments/nonexistent/confirm')
        .send({})

      expect(res.status).toBe(404)
      expect(res.body.message).toBe('放款记录不存在')
    })
  })

  describe('幂等性校验（仅pending可确认）', () => {
    it('已放款记录不能重复确认', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(mockPaidPayment)

      const res = await request(app)
        .put('/api/payments/payment-002/confirm')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('无法重复确认')
      expect(res.body.message).toContain('paid')
    })
  })

  describe('协议关联校验', () => {
    it('关联协议未签署时应返回400', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(mockPendingPaymentUnsignedAgreement)

      const res = await request(app)
        .put('/api/payments/payment-003/confirm')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('尚未签署')
    })
  })
})