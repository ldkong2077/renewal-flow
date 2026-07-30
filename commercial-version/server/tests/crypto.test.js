import { describe, expect, it } from '@jest/globals'

const owner = {
  id: 'owner-1',
  name: '张三',
  idNumber: '440300199001011234',
  phone: '13800138000',
  accountNo: '6222020202020202020',
  accountName: '张三',
  bankName: '中国工商银行'
}

describe('商用版敏感数据保护', () => {
  it('应加密并解密业主敏感字段', async () => {
    const { encryptSensitiveFields, decryptSensitiveFields } = await import('../src/utils/crypto.js')

    const encrypted = encryptSensitiveFields(owner)
    expect(encrypted.idNumber).not.toBe(owner.idNumber)
    expect(encrypted.accountNo).not.toBe(owner.accountNo)

    const decrypted = decryptSensitiveFields(encrypted)
    expect(decrypted.idNumber).toBe(owner.idNumber)
    expect(decrypted.phone).toBe(owner.phone)
    expect(decrypted.accountNo).toBe(owner.accountNo)
    expect(decrypted.bankName).toBe(owner.bankName)
  })
})
