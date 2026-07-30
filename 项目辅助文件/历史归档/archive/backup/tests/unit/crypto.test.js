import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import {
  encrypt,
  decrypt,
  encryptSensitiveFields,
  decryptSensitiveFields,
  generateEncryptionKey
} from '../../src/utils/crypto.js'

describe('crypto.js - AES-256-GCM 加密工具', () => {
  const originalKey = process.env.ENCRYPTION_KEY

  afterEach(() => {
    process.env.ENCRYPTION_KEY = originalKey
  })

  describe('encrypt()', () => {
    it('应返回符合 iv:authTag:ciphertext 格式的加密字符串', () => {
      const result = encrypt('320106199001011234')
      const parts = result.split(':')
      expect(parts).toHaveLength(3)
      expect(parts[0]).toHaveLength(32)
      expect(parts[1]).toHaveLength(32)
      expect(parts[2].length).toBeGreaterThan(0)
    })

    it('相同明文每次加密结果应不同（随机IV）', () => {
      const result1 = encrypt('320106199001011234')
      const result2 = encrypt('320106199001011234')
      expect(result1).not.toBe(result2)
    })

    it('null输入应返回null', () => {
      expect(encrypt(null)).toBeNull()
    })

    it('空字符串应返回null（falsy值保护）', () => {
      const result = encrypt('')
      expect(result).toBeNull()
    })

    it('ENCRYPTION_KEY缺失时应抛出异常', () => {
      delete process.env.ENCRYPTION_KEY
      expect(() => encrypt('test')).toThrow('缺少 ENCRYPTION_KEY 环境变量')
    })

    it('ENCRYPTION_KEY长度不足32字节时应抛出异常', () => {
      process.env.ENCRYPTION_KEY = 'short'
      expect(() => encrypt('test')).toThrow('ENCRYPTION_KEY 必须为32字节')
    })
  })

  describe('decrypt()', () => {
    it('应正确解密加密后的字符串', () => {
      const plaintext = '320106199001011234'
      const encrypted = encrypt(plaintext)
      const decrypted = decrypt(encrypted)
      expect(decrypted).toBe(plaintext)
    })

    it('null输入应返回null', () => {
      expect(decrypt(null)).toBeNull()
    })

    it('非加密格式字符串应原样返回（安全降级）', () => {
      expect(decrypt('plain-text')).toBe('plain-text')
      expect(decrypt('not:encrypted')).toBe('not:encrypted')
    })

    it('篡改后的密文应返回原值（防篡改检测，authTag不匹配时安全降级）', () => {
      const encrypted = encrypt('test-data')
      const parts = encrypted.split(':')
      const tampered = `${parts[0]}:${parts[1]}:modified_data`
      expect(decrypt(tampered)).toBe(tampered)
    })

    it('中文内容应正确加解密', () => {
      const plaintext = '张三'
      const encrypted = encrypt(plaintext)
      expect(decrypt(encrypted)).toBe(plaintext)
    })

    it('银行账号等长数字应正确加解密', () => {
      const plaintext = '6222021234567890123'
      const encrypted = encrypt(plaintext)
      expect(decrypt(encrypted)).toBe(plaintext)
    })
  })

  describe('encryptSensitiveFields()', () => {
    it('应加密 idNumber、accountNo、accountName 字段', () => {
      const data = {
        name: '张三',
        idNumber: '320106199001011234',
        accountNo: '6222021234567890123',
        accountName: '张三',
        phone: '13800138000'
      }
      const encrypted = encryptSensitiveFields(data)

      expect(encrypted.name).toBe('张三')
      expect(encrypted.phone).toBe('13800138000')
      expect(encrypted.idNumber).not.toBe('320106199001011234')
      expect(encrypted.accountNo).not.toBe('6222021234567890123')
      expect(encrypted.accountName).not.toBe('张三')
      expect(encrypted.idNumber).toContain(':')
      expect(encrypted.accountNo).toContain(':')
    })

    it('已为空的敏感字段不加密', () => {
      const data = { name: '李四', idNumber: null }
      const encrypted = encryptSensitiveFields(data)
      expect(encrypted.idNumber).toBeNull()
    })

    it('null输入应原样返回', () => {
      expect(encryptSensitiveFields(null)).toBeNull()
    })

    it('非对象输入应原样返回', () => {
      expect(encryptSensitiveFields('string')).toBe('string')
    })
  })

  describe('decryptSensitiveFields()', () => {
    it('应解密通过 encryptSensitiveFields 加密的数据', () => {
      const original = {
        name: '张三',
        idNumber: '320106199001011234',
        accountNo: '6222021234567890123',
        accountName: '张三',
        phone: '13800138000'
      }
      const encrypted = encryptSensitiveFields(original)
      const decrypted = decryptSensitiveFields(encrypted)

      expect(decrypted.name).toBe('张三')
      expect(decrypted.idNumber).toBe('320106199001011234')
      expect(decrypted.accountNo).toBe('6222021234567890123')
      expect(decrypted.accountName).toBe('张三')
      expect(decrypted.phone).toBe('13800138000')
    })

    it('null输入应返回null', () => {
      expect(decryptSensitiveFields(null)).toBeNull()
    })
  })

  describe('generateEncryptionKey()', () => {
    it('应生成64位十六进制字符串（32字节）', () => {
      const key = generateEncryptionKey()
      expect(key).toHaveLength(64)
      expect(/^[0-9a-f]{64}$/.test(key)).toBe(true)
    })

    it('每次生成的密钥应不同', () => {
      const key1 = generateEncryptionKey()
      const key2 = generateEncryptionKey()
      expect(key1).not.toBe(key2)
    })
  })
})