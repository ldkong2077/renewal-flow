import { describe, expect, it } from '@jest/globals'
import {
  canSignAgreementStatus,
  projectRoleMeetsRequirement,
  projectRoleAllowedFor,
  signableAgreementStatuses,
  AGREEMENT_LOCKED_STATUSES,
  AGREEMENT_EDITABLE_AFTER_LOCK
} from '../src/services/commercialRules.js'

describe('商用版业务闭环规则', () => {
  it('应允许草稿协议和审批通过协议进入签署', () => {
    expect(signableAgreementStatuses).toEqual(['draft', 'approved'])
    expect(canSignAgreementStatus('draft')).toBe(true)
    expect(canSignAgreementStatus('approved')).toBe(true)
  })

  it('应阻止审批中、已签署和已取消协议重复签署', () => {
    expect(canSignAgreementStatus('pending')).toBe(false)
    expect(canSignAgreementStatus('signed')).toBe(false)
    expect(canSignAgreementStatus('cancelled')).toBe(false)
  })

  describe('projectRoleMeetsRequirement（层级检查）', () => {
    it('owner 满足所有角色', () => {
      expect(projectRoleMeetsRequirement('owner', 'manager')).toBe(true)
      expect(projectRoleMeetsRequirement('owner', 'finance')).toBe(true)
    })

    it('manager 满足 manager 及以下', () => {
      expect(projectRoleMeetsRequirement('manager', 'manager')).toBe(true)
      expect(projectRoleMeetsRequirement('manager', 'member')).toBe(true)
    })

    it('member 不能满足 manager 要求', () => {
      expect(projectRoleMeetsRequirement('member', 'manager')).toBe(false)
    })

    it('finance 和 manager 层级相同（3），互不继承对方的层级门槛', () => {
      // finance 不满足层级 4 的 manager 门槛
      expect(projectRoleMeetsRequirement('finance', 'manager')).toBe(false)
    })

    it('未知角色不能通过任何门槛', () => {
      expect(projectRoleMeetsRequirement('unknown', 'viewer')).toBe(false)
      expect(projectRoleMeetsRequirement(undefined, 'viewer')).toBe(false)
    })
  })

  describe('projectRoleAllowedFor（显式白名单）', () => {
    it('白名单为空视为放行', () => {
      expect(projectRoleAllowedFor('member', [])).toBe(true)
      expect(projectRoleAllowedFor('member', null)).toBe(true)
    })

    it('owner 无论白名单如何都放行', () => {
      expect(projectRoleAllowedFor('owner', ['finance'])).toBe(true)
      expect(projectRoleAllowedFor('owner', ['manager'])).toBe(true)
    })

    it('白名单精确匹配', () => {
      expect(projectRoleAllowedFor('finance', ['finance', 'owner'])).toBe(true)
      expect(projectRoleAllowedFor('manager', ['finance', 'owner'])).toBe(false)
    })

    it('manager 不自动继承 finance 权限（P0 合规要求）', () => {
      // 关键测试：finance-only 操作必须由 finance 或 owner 执行，manager 无权
      expect(projectRoleAllowedFor('manager', ['finance', 'owner'])).toBe(false)
    })
  })

  describe('协议字段锁定策略', () => {
    it('已签署/已取消协议进入锁定', () => {
      expect(AGREEMENT_LOCKED_STATUSES).toEqual(['signed', 'cancelled'])
    })

    it('锁定后仅签订地点可改', () => {
      expect(AGREEMENT_EDITABLE_AFTER_LOCK).toContain('signLocation')
      // remark 字段不在 Agreement 模型中，已从可编辑白名单移除
      expect(AGREEMENT_EDITABLE_AFTER_LOCK).not.toContain('remark')
      expect(AGREEMENT_EDITABLE_AFTER_LOCK).not.toContain('totalAmount')
      expect(AGREEMENT_EDITABLE_AFTER_LOCK).not.toContain('ownerId')
    })
  })
})
