// 认证中间件
import { verifyToken } from '../utils/jwt.js'
import prisma from '../db/index.js'
import redis from '../db/redis.js'
import { ForbiddenError } from './errorHandler.js'
import { projectRoleMeetsRequirement, projectRoleAllowedFor } from '../services/commercialRules.js'

/**
 * 认证中间件 - 验证用户身份
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        code: 401,
        message: '请先登录'
      })
    }

    const token = authHeader.substring(7)

    if (redis) {
      const isBlacklisted = await redis.get(`bl_${token}`)
      if (isBlacklisted) {
        return res.status(401).json({
          code: 401,
          message: '令牌已失效，请重新登录'
        })
      }
    }

    const decoded = verifyToken(token)

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        tenant: true
      }
    })

    if (!user) {
      return res.status(401).json({
        code: 401,
        message: '用户不存在'
      })
    }

    if (user.status !== 'active') {
      return res.status(401).json({
        code: 401,
        message: '账号已被禁用'
      })
    }

    if (user.tenant.status !== 'active') {
      return res.status(403).json({
        code: 403,
        message: '租户已被禁用'
      })
    }

    req.user = user
    req.tenant = user.tenant

    next()
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        code: 401,
        message: '登录已过期，请重新登录'
      })
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        code: 401,
        message: '无效的认证令牌'
      })
    }
    next(error)
  }
}

/**
 * 项目访问中间件 - 验证用户对项目的访问权限
 * options:
 *   - requireRole: 最低角色层级（owner > manager > finance > member > viewer）
 *   - allowedRoles: 明确角色白名单（互斥于 requireRole，用于 finance-only 等场景）
 */
export const requireProjectAccess = (options = {}) => {
  const { requireRole = null, allowedRoles = null } = options

  return async (req, res, next) => {
    try {
      const projectId = req.params.projectId || req.params.id || req.body.projectId || req.query.projectId

      if (!projectId) {
        return res.status(400).json({
          code: 400,
          message: '缺少项目ID'
        })
      }

      // 获取项目信息
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        include: {
          tenant: true
        }
      })

      if (!project) {
        return res.status(404).json({
          code: 404,
          message: '项目不存在'
        })
      }

      // 验证租户匹配
      if (project.tenantId !== req.tenant.id) {
        throw new ForbiddenError('没有权限访问此项目')
      }

      // 检查用户在项目中的角色
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: req.user.id
          }
        }
      })

      if (!membership) {
        throw new ForbiddenError('不是项目成员，无权访问')
      }

      // allowedRoles 显式白名单校验
      if (allowedRoles) {
        if (!projectRoleAllowedFor(membership.role, allowedRoles)) {
          throw new ForbiddenError(`此操作仅允许角色：${allowedRoles.join('、')}`)
        }
      } else if (requireRole) {
        if (!projectRoleMeetsRequirement(membership.role, requireRole)) {
          throw new ForbiddenError(`需要${requireRole}权限`)
        }
      }

      req.project = project
      req.projectMembership = membership

      next()
    } catch (error) {
      next(error)
    }
  }
}

/**
 * 租户所有者权限中间件 - 仅允许租户创建者/所有者
 */
export const requireOwner = () => {
  return async (req, res, next) => {
    try {
      const tenantId = req.params.id || req.params.tenantId

      if (!tenantId) {
        return res.status(400).json({ code: 400, message: '缺少租户ID' })
      }

      if (req.tenant.id !== tenantId) {
        throw new ForbiddenError('无权操作此租户')
      }

      const userRole = await prisma.userRole.findFirst({
        where: {
          userId: req.user.id,
          role: { code: 'admin' }
        },
        include: { role: true }
      })

      if (!userRole) {
        throw new ForbiddenError('需要管理员权限')
      }

      next()
    } catch (error) {
      next(error)
    }
  }
}

/**
 * 资源级访问中间件 - 通过资源ID校验项目访问权限
 * 适用于按资源ID操作的路由（GET/PUT/DELETE /:id），无需前端传入projectId
 */
export const requireResourceAccess = (modelName, options = {}) => {
  const { idParam = 'id', projectIdField = 'projectId', requireRole = null, allowedRoles = null } = options

  return async (req, res, next) => {
    try {
      const resourceId = req.params[idParam]
      const resource = await prisma[modelName].findUnique({
        where: { id: resourceId }
      })

      if (!resource) {
        return res.status(404).json({ code: 404, message: '资源不存在' })
      }

      const projectId = resource[projectIdField]
      if (!projectId) {
        return res.status(404).json({ code: 404, message: '资源不属于任何项目' })
      }

      const project = await prisma.project.findUnique({
        where: { id: projectId },
        include: { tenant: true }
      })

      if (!project || project.tenantId !== req.tenant.id) {
        throw new ForbiddenError('没有权限访问此资源')
      }

      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: req.user.id
          }
        }
      })

      if (!membership) {
        throw new ForbiddenError('不是项目成员，无权访问')
      }

      if (allowedRoles) {
        if (!projectRoleAllowedFor(membership.role, allowedRoles)) {
          throw new ForbiddenError(`此操作仅允许角色：${allowedRoles.join('、')}`)
        }
      } else if (requireRole && !projectRoleMeetsRequirement(membership.role, requireRole)) {
        throw new ForbiddenError(`需要${requireRole}权限`)
      }

      req.project = project
      req.projectMembership = membership
      req.resource = resource
      req.params.projectId = projectId
      next()
    } catch (error) {
      next(error)
    }
  }
}

/**
 * 权限检查中间件 - 基于用户角色
 */
export const requirePermission = (...permissions) => {
  return async (req, res, next) => {
    try {
      // 获取用户的全部权限
      const userRoles = await prisma.userRole.findMany({
        where: { userId: req.user.id },
        include: {
          role: {
            include: {
              permissions: true
            }
          }
        }
      })

      const userPermissions = userRoles
        .flatMap(r => r.role.permissions)
        .map(p => p.code)

      // 检查是否有所需权限
      const hasPermission = permissions.some(p => userPermissions.includes(p))

      if (!hasPermission) {
        throw new ForbiddenError(`缺少权限: ${permissions.join(', ')}`)
      }

      next()
    } catch (error) {
      next(error)
    }
  }
}
