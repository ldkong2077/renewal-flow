import { describe, it, expect } from '@jest/globals'
import { mockOwner } from '../fixtures/index.js'

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-2024'
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'

describe('敏感数据加密 (Crypto)', () => {
  it('应加密敏感字段', async () => {
    const { encryptSensitiveFields } = await import('../../src/utils/crypto.js')
    const owner = { ...mockOwner }
    const encrypted = encryptSensitiveFields(owner)

    expect(encrypted.idNumber).toBeDefined()
    expect(encrypted.idNumber).not.toBe(mockOwner.idNumber)
    expect(encrypted.accountNo).toBeDefined()
    expect(encrypted.accountNo).not.toBe(mockOwner.accountNo)
    expect(encrypted.accountName).toBeDefined()
    expect(encrypted.accountName).not.toBe(mockOwner.accountName)
  })

  it('应解密敏感字段', async () => {
    const { encryptSensitiveFields, decryptSensitiveFields } = await import('../../src/utils/crypto.js')
    const owner = { ...mockOwner }
    const encrypted = encryptSensitiveFields(owner)
    const decrypted = decryptSensitiveFields(encrypted)

    expect(decrypted.idNumber).toBe(mockOwner.idNumber)
    expect(decrypted.phone).toBe(mockOwner.phone)
    expect(decrypted.accountNo).toBe(mockOwner.accountNo)
    expect(decrypted.accountName).toBe(mockOwner.accountName)
  })

  it('应保留非敏感字段不变', async () => {
    const { encryptSensitiveFields, decryptSensitiveFields } = await import('../../src/utils/crypto.js')
    const owner = { ...mockOwner }
    const encrypted = encryptSensitiveFields(owner)
    const decrypted = decryptSensitiveFields(encrypted)

    expect(decrypted.id).toBe(mockOwner.id)
    expect(decrypted.name).toBe(mockOwner.name)
    expect(decrypted.bankName).toBe(mockOwner.bankName)
    expect(decrypted.projectId).toBe(mockOwner.projectId)
  })

  it('处理空值时不应崩溃', async () => {
    const { encryptSensitiveFields, decryptSensitiveFields } = await import('../../src/utils/crypto.js')
    const owner = { id: 'test', name: 'test', idNumber: null, phone: '', accountNo: undefined }
    const encrypted = encryptSensitiveFields(owner)
    const decrypted = decryptSensitiveFields(encrypted)

    expect(decrypted.id).toBe('test')
    expect(decrypted.name).toBe('test')
  })
})