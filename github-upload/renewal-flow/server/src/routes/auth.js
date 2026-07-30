// Copyright (C) 2026 ldkong2077
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

// 认证路由
import express from 'express'
import rateLimit from 'express-rate-limit'
import prisma from '../db/index.js'
import { generateToken, hashPassword, verifyPassword, verifyToken } from '../utils/jwt.js'
import { authenticate } from '../middleware/auth.js'
import redis from '../db/redis.js'
import { v4 as uuidv4 } from 'uuid'
import { z } from 'zod'

const router = express.Router()

const registerSchema = z.object({
  email: z.string().email('请输入有效的邮箱'),
  password: z.string().min(8, '密码至少8位')
    .regex(/[A-Z]/, '密码必须包含大写字母')
    .regex(/[a-z]/, '密码必须包含小写字母')
    .regex(/[0-9]/, '密码必须包含数字'),
  name: z.string().min(1, '请输入姓名'),
  tenantName: z.string().min(1, '请输入公司名称')
})

const loginSchema = z.object({
  email: z.string().email('请输入有效的邮箱'),
  password: z.string().min(1, '请输入密码')
})

const changePasswordSchema = z.object({
  oldPassword: z.string().min(1, '请输入旧密码'),
  newPassword: z.string().min(8, '新密码至少8位')
    .regex(/[A-Z]/, '密码必须包含大写字母')
    .regex(/[a-z]/, '密码必须包含小写字母')
    .regex(/[0-9]/, '密码必须包含数字')
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: { code: 429, message: '登录尝试次数过多，请15分钟后再试' }
})

/**
 * POST /api/auth/register
 * 注册（创建租户和用户）
 */
router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body)

    // 检查邮箱是否已被注册
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email }
    })

    if (existingUser) {
      return res.status(400).json({
        code: 400,
        message: '该邮箱已被注册'
      })
    }

    // 创建租户和用户（在事务中）
    const result = await prisma.$transaction(async (tx) => {
      // 创建租户
      const tenant = await tx.tenant.create({
        data: {
          name: data.tenantName,
          code: `tenant_${uuidv4().slice(0, 8)}`,
          plan: 'basic'
        }
      })

      // 创建用户
      const user = await tx.user.create({
        data: {
          email: data.email,
          password: await hashPassword(data.password),
          name: data.name,
          tenantId: tenant.id
        }
      })

      // 创建默认角色
      const adminRole = await tx.role.create({
        data: {
          name: '管理员',
          code: 'admin',
          description: '系统管理员，拥有全部权限',
          isSystem: true,
          tenantId: tenant.id,
          permissions: {
            create: [
              { code: '*', name: '全部权限', module: 'system' }
            ]
          }
        }
      })

      // 关联用户和管理员角色
      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: adminRole.id
        }
      })

      return { user, tenant }
    })

    // 生成 Token
    const token = generateToken({
      userId: result.user.id,
      tenantId: result.tenant.id
    })

    res.json({
      code: 0,
      message: '注册成功',
      data: {
        token,
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name
        },
        tenant: {
          id: result.tenant.id,
          name: result.tenant.name,
          plan: result.tenant.plan
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/auth/login
 * 登录
 */
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body)

    // 查找用户
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        tenant: true,
        roles: {
          include: {
            role: {
              include: {
                permissions: true
              }
            }
          }
        }
      }
    })

    if (!user) {
      return res.status(401).json({
        code: 401,
        message: '邮箱或密码错误'
      })
    }

    // 验证密码
    const isValid = await verifyPassword(data.password, user.password)
    if (!isValid) {
      return res.status(401).json({
        code: 401,
        message: '邮箱或密码错误'
      })
    }

    // 检查状态
    if (user.status !== 'active') {
      return res.status(401).json({
        code: 401,
        message: '账号已被禁用'
      })
    }

    if (user.tenant.status !== 'active') {
      return res.status(403).json({
        code: 403,
        message: '公司账号已被禁用'
      })
    }

    // 更新最后登录
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    })

    // 生成 Token
    const token = generateToken({
      userId: user.id,
      tenantId: user.tenantId
    })

    // 收集权限
    const permissions = user.roles
      .flatMap(r => r.role.permissions)
      .map(p => p.code)

    res.json({
      code: 0,
      message: '登录成功',
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar
        },
        tenant: {
          id: user.tenant.id,
          name: user.tenant.name,
          plan: user.tenant.plan
        },
        permissions
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/auth/logout
 * 登出
 */
router.post('/logout', authenticate, async (req, res) => {
  const token = req.headers.authorization?.substring(7)
  if (token && redis) {
    const decoded = verifyToken(token)
    if (decoded.exp) {
      const ttl = decoded.exp - Math.floor(Date.now() / 1000)
      if (ttl > 0) {
        await redis.set(`bl_${token}`, '1', 'EX', ttl)
      }
    }
  }
  res.json({
    code: 0,
    message: '已退出登录'
  })
})

/**
 * GET /api/auth/me
 * 获取当前用户信息
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        tenant: true,
        roles: {
          include: {
            role: {
              include: {
                permissions: true
              }
            }
          }
        },
        ownedProjects: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      }
    })

    if (!user) {
      return res.status(404).json({
        code: 404,
        message: '用户不存在'
      })
    }

    const permissions = user.roles
      .flatMap(r => r.role.permissions)
      .map(p => p.code)

    res.json({
      code: 0,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar
        },
        tenant: {
          id: user.tenant.id,
          name: user.tenant.name,
          plan: user.tenant.plan,
          expiresAt: user.tenant.expiresAt
        },
        permissions
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/auth/password
 * 修改密码
 */
router.put('/password', authenticate, async (req, res, next) => {
  try {
    const data = changePasswordSchema.parse(req.body)

    const isValid = await verifyPassword(data.oldPassword, req.user.password)
    if (!isValid) {
      return res.status(401).json({
        code: 401,
        message: '旧密码错误'
      })
    }

    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: await hashPassword(data.newPassword) }
    })

    res.json({
      code: 0,
      message: '密码修改成功'
    })
  } catch (error) {
    next(error)
  }
})

export default router