import { describe, expect, it } from '@jest/globals'
import { Prisma } from '@prisma/client'
import { calculateTotal, validateLineItem } from '../src/services/compensationEngine.js'

const { Decimal } = Prisma

describe('补偿引擎 · Decimal 精度与校验', () => {
  describe('calculateTotal', () => {
    it('对空数组返回 Decimal(0)', () => {
      const total = calculateTotal([])
      expect(total.toString()).toBe('0')
    })

    it('0.1 + 0.2 精确等于 0.3（不出现 0.30000000004）', () => {
      const items = [{ amount: '0.1' }, { amount: '0.2' }]
      const total = calculateTotal(items)
      expect(total.toFixed(2)).toBe('0.30')
    })

    it('大额资金求和不失真', () => {
      const items = [
        { amount: '3325000.00' },
        { amount: '11000000.00' },
        { amount: '4200000.00' }
      ]
      const total = calculateTotal(items)
      expect(total.toFixed(2)).toBe('18525000.00')
    })

    it('接受 Decimal / number / string 混合', () => {
      const items = [
        { amount: new Decimal('123.45') },
        { amount: 100 },
        { amount: '77.55' }
      ]
      const total = calculateTotal(items)
      expect(total.toFixed(2)).toBe('301.00')
    })
  })

  describe('validateLineItem', () => {
    it('缺失名称报错', () => {
      const err = validateLineItem({ name: '', quantity: 1, unitPrice: 1, amount: 1 })
      expect(err).toContain('名称')
    })

    it('负数数量拒绝', () => {
      const err = validateLineItem({ name: '装修', quantity: -1, unitPrice: 100, amount: -100 })
      expect(err).toContain('负')
    })

    it('金额与数量×单价不一致拒绝', () => {
      const err = validateLineItem({ name: '装修', quantity: 10, unitPrice: 100, amount: 999 })
      expect(err).toContain('金额与数量×单价不一致')
    })

    it('金额正确通过', () => {
      const err = validateLineItem({ name: '装修', quantity: 10, unitPrice: 100, amount: 1000 })
      expect(err).toBeNull()
    })

    it('小数精度允许（半分位四舍五入到2位）', () => {
      // 100.5 * 3 = 301.5，两位小数应为 301.50
      const err = validateLineItem({ name: '临时安置', quantity: 3, unitPrice: 100.5, amount: 301.5 })
      expect(err).toBeNull()
    })
  })
})
