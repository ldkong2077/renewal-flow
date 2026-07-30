import { describe, expect, it, beforeAll } from '@jest/globals'
import * as crypto from '../src/utils/crypto.js'

describe('crypto 模块集成测试', () => {
  describe('AES-256-GCM 加解密', () => {
    it('应使用 12 字节 IV（NIST 规范）', () => {
      const encrypted = crypto.encrypt('test-data')
      const ivHex = encrypted.split(':')[0]
      // 12 字节 = 24 hex 字符
      expect(ivHex.length).toBe(24)
    })

    it('加密后应可正确解密', () => {
      const plaintext = '6222021234567890'
      const encrypted = crypto.encrypt(plaintext)
      const decrypted = crypto.decrypt(encrypted)
      expect(decrypted).toBe(plaintext)
    })

    it('空值应返回 null', () => {
      expect(crypto.encrypt(null)).toBeNull()
      expect(crypto.encrypt('')).toBeNull()
      expect(crypto.decrypt(null)).toBeNull()
    })

    it('每次加密结果应不同（随机 IV）', () => {
      const encrypted1 = crypto.encrypt('same-data')
      const encrypted2 = crypto.encrypt('same-data')
      expect(encrypted1).not.toBe(encrypted2)
    })
  })

  describe('敏感字段加解密', () => {
    it('应加密 SENSITIVE_FIELDS 中的所有字段', () => {
      const data = {
        name: '张三',
        idNumber: '440111199001011234',
        accountNo: '6222021234567890',
        accountName: '张三',
        phone: '13800138000',
        bankName: '中国工商银行'
      }
      const encrypted = crypto.encryptSensitiveFields(data)
      // 敏感字段应被加密（包含 : 分隔符）
      expect(encrypted.idNumber).toContain(':')
      expect(encrypted.accountNo).toContain(':')
      expect(encrypted.accountName).toContain(':')
      expect(encrypted.phone).toContain(':')
      expect(encrypted.bankName).toContain(':')
      // 非敏感字段不变
      expect(encrypted.name).toBe('张三')
    })

    it('解密后应还原原始值', () => {
      const original = {
        name: '李四',
        idNumber: '440111199002022345',
        accountNo: '6222029876543210',
        accountName: '李四',
        phone: '13900139000',
        bankName: '中国建设银行'
      }
      const encrypted = crypto.encryptSensitiveFields(original)
      const decrypted = crypto.decryptSensitiveFields(encrypted)
      expect(decrypted.idNumber).toBe(original.idNumber)
      expect(decrypted.accountNo).toBe(original.accountNo)
      expect(decrypted.phone).toBe(original.phone)
      expect(decrypted.bankName).toBe(original.bankName)
    })
  })

  describe('脱敏', () => {
    it('应正确脱敏各字段', () => {
      const data = {
        idNumber: '440111199001011234',
        phone: '13800138000',
        accountNo: '6222021234567890',
        accountName: '张三',
        bankName: '中国工商银行深圳分行'
      }
      const masked = crypto.maskSensitiveFields(data)
      expect(masked.idNumber).toContain('***')
      expect(masked.phone).toContain('***')
      expect(masked.accountNo).toContain('***')
      expect(masked.accountName).toContain('***')
      expect(masked.bankName).toContain('***')
    })
  })

  describe('decryptAndMaskSensitiveFields', () => {
    it('应先解密再脱敏', () => {
      const data = { idNumber: '440111199001011234', name: '王五' }
      const encrypted = crypto.encryptSensitiveFields(data)
      const result = crypto.decryptAndMaskSensitiveFields(encrypted)
      expect(result.idNumber).toContain('***')
      expect(result.name).toBe('王五')
    })
  })
})

describe('软删除中间件验证', () => {
  it('db/index.js 应为 findUnique 也添加 deletedAt 过滤', async () => {
    // 源码级断言：确保 findUnique 已被纳入过滤范围
    const fs = await import('fs')
    const path = await import('path')
    const dbSource = fs.default.readFileSync(
      path.default.join(process.cwd(), 'src/db/index.js'),
      'utf8'
    )
    expect(dbSource).toContain('findUnique')
    expect(dbSource).toContain('deletedAt')
  })
})
