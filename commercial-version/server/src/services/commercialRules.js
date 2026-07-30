export const signableAgreementStatuses = ['draft', 'approved']

export const canSignAgreementStatus = (status) => signableAgreementStatuses.includes(status)

/**
 * 项目角色层级（数值越大权限越高）
 * finance 与 manager 同级，但职责不同——通过 allowedRoles 显式区分
 */
export const projectRoleLevels = {
  owner: 5,
  manager: 4,
  finance: 3,
  member: 2,
  viewer: 1
}

/**
 * 判断实际角色是否满足最低层级要求（用于通用管理动作，manager 不自动继承 finance 的资金审批权）
 */
export const projectRoleMeetsRequirement = (actualRole, requiredRole) => {
  if (!requiredRole) return true
  const actualLevel = projectRoleLevels[actualRole] || 0
  const requiredLevel = projectRoleLevels[requiredRole] || 0
  return actualLevel >= requiredLevel
}

/**
 * 判断实际角色是否在允许角色白名单里（用于资金/审批等需要显式授权的动作）
 * owner 总是通过。
 */
export const projectRoleAllowedFor = (actualRole, allowedRoles) => {
  if (!allowedRoles || allowedRoles.length === 0) return true
  if (actualRole === 'owner') return true
  return allowedRoles.includes(actualRole)
}

/**
 * 已签署/已取消协议的字段级锁定策略
 * 仅允许修改这些"辅助字段"
 */
export const AGREEMENT_LOCKED_STATUSES = ['signed', 'cancelled']
export const AGREEMENT_EDITABLE_AFTER_LOCK = ['signLocation']
