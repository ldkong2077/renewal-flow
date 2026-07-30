// 租户路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate, requireOwner } from '../middleware/auth.js'
import { ForbiddenError } from '../middleware/errorHandler.js'

const router = express.Router()

const requireTenantSelf = (req, res, next) => {
  if (req.params.id !== req.tenant.id) {
    throw new ForbiddenError('无权访问其他租户数据')
  }
  next()
}

// 获取租户信息
router.get('/:id', authenticate, requireTenantSelf, async (req, res, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        plan: true,
        status: true,
        createdAt: true,
        expiresAt: true
      }
    })
    if (!tenant) return res.status(404).json({ code: 1, message: '租户不存在' })
    res.json({ code: 0, data: tenant })
  } catch (error) { next(error) }
})

// 更新租户信息
router.put('/:id', authenticate, requireOwner(), async (req, res, next) => {
  try {
    const { name, contactEmail, contactPhone } = req.body
    const tenant = await prisma.tenant.update({
      where: { id: req.params.id },
      data: { name, contactEmail, contactPhone }
    })
    res.json({ code: 0, message: '更新成功', data: tenant })
  } catch (error) { next(error) }
})

// 获取租户下的所有项目
router.get('/:id/projects', authenticate, requireTenantSelf, async (req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: { tenantId: req.params.id },
      include: {
        _count: { select: { properties: true, owners: true, agreements: true } }
      },
      orderBy: { createdAt: 'desc' }
    })
    res.json({ code: 0, data: projects })
  } catch (error) { next(error) }
})

// 获取租户下的所有用户
router.get('/:id/users', authenticate, requireTenantSelf, async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { tenantId: req.params.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
        lastLoginAt: true
      },
      orderBy: { createdAt: 'desc' }
    })
    res.json({ code: 0, data: users })
  } catch (error) { next(error) }
})

// 更新租户套餐（管理员）
router.put('/:id/plan', authenticate, requireOwner(), async (req, res, next) => {
  try {
    const { plan, expiresAt } = req.body
    const tenant = await prisma.tenant.update({
      where: { id: req.params.id },
      data: { plan, expiresAt: expiresAt ? new Date(expiresAt) : undefined }
    })
    res.json({ code: 0, message: '套餐更新成功', data: tenant })
  } catch (error) { next(error) }
})

export default router