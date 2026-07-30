// 用户路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate } from '../middleware/auth.js'
import { ForbiddenError } from '../middleware/errorHandler.js'

const router = express.Router()

router.use(authenticate)

const isTenantAdmin = async (userId) => {
  const userRole = await prisma.userRole.findFirst({
    where: { userId, projectId: null },
    include: { role: true }
  })
  return userRole && userRole.role.code === 'admin'
}

const countTenantAdmins = async (tenantId) => {
  const admins = await prisma.user.findMany({
    where: { tenantId },
    select: { id: true }
  })
  let count = 0
  for (const u of admins) {
    if (await isTenantAdmin(u.id)) count++
  }
  return count
}

// 获取租户下的用户列表
router.get('/', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { tenantId: req.tenant.id },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatar: true,
        role: true,
        status: true,
        createdAt: true,
        lastLoginAt: true
      }
    })
    res.json({ code: 0, data: users })
  } catch (error) { next(error) }
})

// 获取单个用户
router.get('/:id', async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatar: true,
        role: true,
        status: true,
        tenantId: true
      }
    })
    if (!user) return res.status(404).json({ code: 1, message: '用户不存在' })
    if (user.tenantId !== req.tenant.id) {
      throw new ForbiddenError('无权查看其他租户的用户')
    }
    res.json({ code: 0, data: user })
  } catch (error) { next(error) }
})

// 更新用户信息
router.put('/:id', async (req, res, next) => {
  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, tenantId: true }
    })
    if (!targetUser) return res.status(404).json({ code: 1, message: '用户不存在' })
    if (targetUser.tenantId !== req.tenant.id) {
      throw new ForbiddenError('无权修改其他租户的用户')
    }

    const isSelf = req.params.id === req.user.id
    const isAdmin = await isTenantAdmin(req.user.id)
    if (!isSelf && !isAdmin) {
      throw new ForbiddenError('只能修改自己的信息')
    }

    const { name, phone, avatar } = req.body
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { name, phone, avatar }
    })
    res.json({ code: 0, message: '更新成功', data: user })
  } catch (error) { next(error) }
})

// 删除用户
router.delete('/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ code: 1, message: '不能删除自己' })
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, tenantId: true }
    })
    if (!targetUser) return res.status(404).json({ code: 1, message: '用户不存在' })
    if (targetUser.tenantId !== req.tenant.id) {
      throw new ForbiddenError('无权删除其他租户的用户')
    }

    const isAdmin = await isTenantAdmin(req.user.id)
    if (!isAdmin) {
      throw new ForbiddenError('需要管理员权限才能删除用户')
    }

    const targetIsAdmin = await isTenantAdmin(req.params.id)
    if (targetIsAdmin) {
      const adminCount = await countTenantAdmins(req.tenant.id)
      if (adminCount <= 1) {
        return res.status(400).json({ code: 1, message: '不能删除租户最后一个管理员' })
      }
    }

    await prisma.user.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router