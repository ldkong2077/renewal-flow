// 租户路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireOwner } from '../middleware/auth.js'
import { ForbiddenError } from '../middleware/errorHandler.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()

const requireTenantSelf = (req, res, next) => {
  if (req.params.id !== req.tenant.id) {
    throw new ForbiddenError('无权访问其他租户数据')
  }
  next()
}

const updateTenantSchema = z.object({
  name: z.string().min(1, '公司名称不能为空').max(100, '公司名称不能超过100字'),
  contactEmail: z.string().email('请输入有效的邮箱').max(100).optional().nullable(),
  contactPhone: z.string().max(20).optional().nullable()
})

// 获取租户信息（含联系方式，前端保存后回显需要）
router.get('/:id', authenticate, requireTenantSelf, async (req, res, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        code: true,
        plan: true,
        status: true,
        contactEmail: true,
        contactPhone: true,
        createdAt: true,
        expiresAt: true
      }
    })
    if (!tenant) return res.status(404).json({ code: 1, message: '租户不存在' })
    res.json({ code: 0, data: tenant })
  } catch (error) { next(error) }
})

// 更新租户信息（含审计日志）
router.put('/:id', authenticate, requireOwner(), async (req, res, next) => {
  try {
    const data = updateTenantSchema.parse(req.body)
    const before = await prisma.tenant.findUnique({ where: { id: req.params.id } })
    const tenant = await prisma.tenant.update({
      where: { id: req.params.id },
      data: {
        name: data.name,
        contactEmail: data.contactEmail ?? null,
        contactPhone: data.contactPhone ?? null
      },
      select: {
        id: true, name: true, code: true, plan: true, status: true,
        contactEmail: true, contactPhone: true, createdAt: true, expiresAt: true
      }
    })
    await logOperation('tenant', 'update', 'tenant', tenant.id,
      `更新公司信息：${before?.name} → ${tenant.name}`, req)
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
    await logOperation('tenant', 'update-plan', 'tenant', tenant.id,
      `更新套餐：${plan}`, req)
    res.json({ code: 0, message: '套餐更新成功', data: tenant })
  } catch (error) { next(error) }
})

export default router
