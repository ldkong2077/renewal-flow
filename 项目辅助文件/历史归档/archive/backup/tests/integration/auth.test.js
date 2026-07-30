import { jest, describe, it, expect, beforeEach } from '@jest/globals'
import express from 'express'
import request from 'supertest'
import { mockUser, mockTenant } from '../fixtures/index.js'

const mockPrisma = {
  agreement: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn()
  },
  payment: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn()
  },
  user: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn()
  },
  tenant: {
    findUnique: jest.fn(),
    create: jest.fn()
  },
  role: {
    create: jest.fn()
  },
  userRole: {
    create: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn()
  },
  project: {
    findUnique: jest.fn()
  },
  projectMember: {
    findUnique: jest.fn()
  },
  property: {
    update: jest.fn()
  },
  operationLog: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn()
  },
  $transaction: jest.fn(),
  $connect: jest.fn(),
  $disconnect: jest.fn()
}

mockPrisma.$transaction.mockImplementation((fn) => fn(mockPrisma))
mockPrisma.$connect.mockResolvedValue(undefined)
mockPrisma.$disconnect.mockResolvedValue(undefined)

const mockJwt = {
  generateToken: jest.fn().mockReturnValue('eyJhbGciOiJIUzI1NiJ9.mock-token'),
  verifyToken: jest.fn().mockReturnValue({ userId: 'user-001', tenantId: 'tenant-001', exp: Date.now() / 1000 + 3600 }),
  hashPassword: jest.fn().mockResolvedValue('$2a$12$hashed_password_string_123456789'),
  verifyPassword: jest.fn().mockResolvedValue(true),
  generateRandomString: jest.fn().mockReturnValue('random_string_abcdef')
}

jest.unstable_mockModule('../../src/db/index.js', () => ({ default: mockPrisma }))
jest.unstable_mockModule('../../src/db/redis.js', () => ({ default: null }))
jest.unstable_mockModule('../../src/services/logService.js', () => ({
  logOperation: jest.fn().mockResolvedValue(undefined),
  getOperationLogs: jest.fn().mockResolvedValue({ logs: [], total: 0 })
}))
jest.unstable_mockModule('../../src/utils/jwt.js', () => mockJwt)

const { default: authRoutes } = await import('../../src/routes/auth.js')

describe('Auth API - 认证接口', () => {
  let app

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrisma.$transaction.mockImplementation((fn) => fn(mockPrisma))
    mockPrisma.$connect.mockResolvedValue(undefined)
    mockPrisma.$disconnect.mockResolvedValue(undefined)
    mockJwt.verifyPassword.mockResolvedValue(true)
    mockJwt.hashPassword.mockResolvedValue('$2a$12$hashed')
    mockJwt.generateToken.mockReturnValue('eyJhbGciOiJIUzI1NiJ9.mock-token')

    app = express()
    app.use(express.json())
    app.use('/api/auth', authRoutes)
    app.use((err, req, res, _next) => {
      if (err.issues) {
        const messages = err.issues.map(i => i.message).join('; ')
        return res.status(400).json({ code: 400, message: messages || '请求参数有误' })
      }
      if (err.statusCode) {
        return res.status(err.statusCode).json({ code: err.statusCode, message: err.message })
      }
      res.status(err.status || 500).json({ code: err.status || 500, message: err.message || '服务器内部错误' })
    })
  })

  describe('POST /api/auth/login', () => {
    const validLoginBody = {
      email: 'test@example.com',
      password: 'Password123'
    }

    it('应返回200和token（正确凭证）', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        password: '$2a$12$hashed',
        tenant: { ...mockTenant },
        roles: [{ role: { permissions: [{ code: '*' }] } }]
      })

      const res = await request(app)
        .post('/api/auth/login')
        .send(validLoginBody)

      expect(res.status).toBe(200)
      expect(res.body.code).toBe(0)
      expect(res.body.data.token).toBeDefined()
      expect(res.body.data.user.email).toBe('test@example.com')
    })

    it('用户名不存在时应返回401', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null)

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nonexistent@example.com', password: 'Password123' })

      expect(res.status).toBe(401)
      expect(res.body.code).toBe(401)
      expect(res.body.message).toContain('邮箱或密码错误')
    })

    it('密码错误时应返回401', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        password: '$2a$12$differenthash',
        tenant: { ...mockTenant },
        roles: []
      })
      mockJwt.verifyPassword.mockResolvedValue(false)

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@example.com', password: 'WrongPassword' })

      expect(res.status).toBe(401)
      expect(res.body.message).toContain('邮箱或密码错误')
    })

    it('缺失密码字段时应返回400（Zod校验）', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@example.com' })

      expect(res.status).toBe(400)
    })

    it('邮箱格式无效时应返回400', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'invalid', password: 'Password123' })

      expect(res.status).toBe(400)
    })
  })

  describe('POST /api/auth/register', () => {
    it('应返回200和token（有效注册信息）', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null)
      mockPrisma.tenant.create.mockResolvedValue({ id: 'tenant-new', name: '新拆迁公司', code: 'T001', plan: 'basic' })
      mockPrisma.user.create.mockResolvedValue({ ...mockUser, id: 'user-new', email: 'new@example.com', name: '新用户' })
      mockPrisma.role.create.mockResolvedValue({ id: 'role-new', code: 'admin' })
      mockPrisma.userRole.create.mockResolvedValue({})

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'new@example.com',
          password: 'Password123',
          name: '新用户',
          tenantName: '新拆迁公司'
        })

      expect(res.status).toBe(200)
      expect(res.body.code).toBe(0)
      expect(res.body.data.token).toBeDefined()
    })

    it('邮箱已注册时应返回400', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser)

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'test@example.com',
          password: 'Password123',
          name: '测试',
          tenantName: '公司'
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('已被注册')
    })

    it('密码不符合复杂度要求时应返回400', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'new@example.com',
          password: 'simple',
          name: '用户',
          tenantName: '公司'
        })

      expect(res.status).toBe(400)
    })
  })
})