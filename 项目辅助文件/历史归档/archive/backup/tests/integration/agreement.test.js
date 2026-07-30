import { jest, describe, it, expect, beforeEach } from '@jest/globals'
import express from 'express'
import request from 'supertest'
import {
  mockDraftAgreement,
  mockSignedAgreement,
  mockDraftAgreementNoAmount,
  mockDraftAgreementNoIdNumber,
  mockDraftAgreementNoBankInfo,
  mockDraftAgreementNoSurvey
} from '../fixtures/index.js'

const mockLogOperation = jest.fn().mockResolvedValue(undefined)

const mockPrisma = {
  agreement: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn()
  },
  property: {
    update: jest.fn()
  },
  operationLog: {
    create: jest.fn()
  },
  $connect: jest.fn(),
  $disconnect: jest.fn()
}

mockPrisma.$connect.mockResolvedValue(undefined)
mockPrisma.$disconnect.mockResolvedValue(undefined)
mockPrisma.property.update.mockResolvedValue({})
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

const { default: agreementRoutes } = await import('../../src/routes/agreement.js')

describe('Agreement API - 协议签署接口 (PUT /:id/sign)', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrisma.$connect.mockResolvedValue(undefined)
    mockPrisma.$disconnect.mockResolvedValue(undefined)
    mockPrisma.property.update.mockResolvedValue({})
    mockPrisma.operationLog.create.mockResolvedValue({})
    app = express()
    app.use(express.json())
    app.use('/api/agreements', agreementRoutes)
  })

  describe('正常签署流程', () => {
    it('草稿协议满足所有前置条件时应签署成功', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreement)
      mockPrisma.agreement.update.mockResolvedValue({
        ...mockDraftAgreement,
        status: 'signed',
        signDate: new Date('2024-05-20'),
        signLocation: '项目指挥部'
      })

      const res = await request(app)
        .put('/api/agreements/agreement-001/sign')
        .send({ signDate: '2024-05-20', signLocation: '项目指挥部' })

      expect(res.status).toBe(200)
      expect(res.body.code).toBe(0)
      expect(res.body.message).toBe('协议签署成功')
      expect(res.body.data.status).toBe('signed')
    })

    it('签署后应记录审计日志', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreement)
      mockPrisma.agreement.update.mockResolvedValue({
        ...mockDraftAgreement,
        status: 'signed',
        signDate: new Date(),
        signLocation: null
      })

      await request(app)
        .put('/api/agreements/agreement-001/sign')
        .send({})

      expect(mockLogOperation).toHaveBeenCalledWith(
        'agreement', 'sign', 'agreement', 'agreement-001',
        expect.stringContaining('签署协议'),
        expect.anything()
      )
    })
  })

  describe('第1层校验 - 协议存在性', () => {
    it('协议不存在时应返回404', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(null)

      const res = await request(app)
        .put('/api/agreements/nonexistent/sign')
        .send({})

      expect(res.status).toBe(404)
      expect(res.body.message).toBe('协议不存在')
    })
  })

  describe('第2层校验 - 状态机（仅draft可签署）', () => {
    it('已签署协议不能重复签署', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockSignedAgreement)

      const res = await request(app)
        .put('/api/agreements/agreement-001/sign')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('无法签署')
      expect(res.body.message).toContain('signed')
    })
  })

  describe('第3层校验 - 补偿金额', () => {
    it('totalAmount为0时应返回400', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreementNoAmount)

      const res = await request(app)
        .put('/api/agreements/agreement-002/sign')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('补偿金额')
    })
  })

  describe('第4层校验 - 业主身份证号', () => {
    it('业主身份证号缺失时应返回400', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreementNoIdNumber)

      const res = await request(app)
        .put('/api/agreements/agreement-003/sign')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('身份证号')
    })
  })

  describe('第5层校验 - 业主银行账户信息', () => {
    it('银行账户信息不完整时应返回400', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreementNoBankInfo)

      const res = await request(app)
        .put('/api/agreements/agreement-004/sign')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('银行账户')
    })
  })

  describe('第6层校验 - 物业测绘前置条件', () => {
    it('关联物业无测绘记录时应返回400', async () => {
      mockPrisma.agreement.findUnique.mockResolvedValue(mockDraftAgreementNoSurvey)

      const res = await request(app)
        .put('/api/agreements/agreement-005/sign')
        .send({})

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('测绘')
    })
  })
})