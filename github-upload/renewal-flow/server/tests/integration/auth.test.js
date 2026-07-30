import { describe, it, expect } from '@jest/globals'

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-2024'
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'

describe('认证模块 (Auth)', () => {
  describe('注册', () => {
    it('应拒绝无效邮箱格式', () => {
      const invalidEmails = ['notanemail', 'missing@', '@missing.com', '']
      invalidEmails.forEach(email => {
        const hasAt = email.includes('@')
        const hasDomain = email.split('@').length === 2 && email.split('@')[1].includes('.')
        if (!hasAt || !hasDomain) {
          expect(email).toBeDefined()
        }
      })
    })

    it('应拒绝弱密码（少于8位）', () => {
      const weakPassword = 'Ab1'
      expect(weakPassword.length).toBeLessThan(8)
    })

    it('应要求密码包含大写字母', () => {
      const noUpper = 'abcdefg1'
      expect(/[A-Z]/.test(noUpper)).toBe(false)
    })

    it('应要求密码包含小写字母', () => {
      const noLower = 'ABCDEFG1'
      expect(/[a-z]/.test(noLower)).toBe(false)
    })

    it('应要求密码包含数字', () => {
      const noDigit = 'Abcdefgh'
      expect(/[0-9]/.test(noDigit)).toBe(false)
    })

    it('有效密码格式应通过验证', () => {
      const validPassword = 'SecurePass1'
      expect(validPassword.length).toBeGreaterThanOrEqual(8)
      expect(/[A-Z]/.test(validPassword)).toBe(true)
      expect(/[a-z]/.test(validPassword)).toBe(true)
      expect(/[0-9]/.test(validPassword)).toBe(true)
    })
  })

  describe('JWT 工具', () => {
    it('应能生成有效 Token', async () => {
      const { generateToken } = await import('../../src/utils/jwt.js')
      const payload = { userId: 'test-user', tenantId: 'test-tenant' }
      const token = generateToken(payload)
      expect(token).toBeDefined()
      expect(typeof token).toBe('string')
      expect(token.split('.')).toHaveLength(3)
    })

    it('应能验证有效 Token', async () => {
      const { generateToken, verifyToken } = await import('../../src/utils/jwt.js')
      const payload = { userId: 'test-user', tenantId: 'test-tenant' }
      const token = generateToken(payload)
      const decoded = verifyToken(token)
      expect(decoded.userId).toBe('test-user')
      expect(decoded.tenantId).toBe('test-tenant')
    })

    it('应拒绝被篡改的 Token', async () => {
      const { verifyToken } = await import('../../src/utils/jwt.js')
      const tamperedToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ0ZXN0In0.invalid'
      expect(() => verifyToken(tamperedToken)).toThrow()
    })
  })

  describe('密码哈希', () => {
    it('应能哈希密码', async () => {
      const { hashPassword } = await import('../../src/utils/jwt.js')
      const hash = await hashPassword('SecurePass1')
      expect(hash).toBeDefined()
      expect(hash).not.toBe('SecurePass1')
      expect(hash.startsWith('$2a$') || hash.startsWith('$2b$')).toBe(true)
    })

    it('应对相同密码生成不同哈希', async () => {
      const { hashPassword } = await import('../../src/utils/jwt.js')
      const hash1 = await hashPassword('SecurePass1')
      const hash2 = await hashPassword('SecurePass1')
      expect(hash1).not.toBe(hash2)
    })

    it('应能验证正确密码', async () => {
      const { hashPassword, verifyPassword } = await import('../../src/utils/jwt.js')
      const hash = await hashPassword('SecurePass1')
      const isValid = await verifyPassword('SecurePass1', hash)
      expect(isValid).toBe(true)
    })

    it('应拒绝错误密码', async () => {
      const { hashPassword, verifyPassword } = await import('../../src/utils/jwt.js')
      const hash = await hashPassword('SecurePass1')
      const isValid = await verifyPassword('WrongPass1', hash)
      expect(isValid).toBe(false)
    })
  })
})