// 完整附件上传路由
import express from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { getStorage } from '../storage/index.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()

router.use(authenticate)

const storage = getStorage()

// 文件过滤器
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
  ]
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new Error('不支持的文件类型'), false)
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 }
})

// 获取项目的所有附件
router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { entityType, entityId } = req.query
    const { page, pageSize } = parsePagination(req.query)

    const where = { projectId }
    if (entityType) where.entityType = entityType
    if (entityId) where.entityId = entityId

    const [attachments, total] = await Promise.all([
      prisma.attachment.findMany({
        where,
        include: {
          uploadedBy: { select: { id: true, name: true } }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.attachment.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: attachments,
        pagination: { page, pageSize, total }
      }
    })
  } catch (error) { next(error) }
})

// 支持的关联实体白名单及对应 Prisma model
const ENTITY_MODEL_MAP = {
  payment: 'payment',
  agreement: 'agreement',
  owner: 'owner',
  property: 'property',
  survey: 'survey'
}

// 校验 entityId 属于指定 projectId 的合法资源，防止跨项目伪造
const assertEntityOwnership = async (entityType, entityId, projectId) => {
  if (!entityType || !entityId) return
  const model = ENTITY_MODEL_MAP[entityType]
  if (!model) {
    throw new Error(`不支持的关联实体类型：${entityType}`)
  }
  const record = await prisma[model].findUnique({ where: { id: entityId } })
  if (!record) {
    throw new Error(`关联的${entityType}不存在`)
  }
  if (record.projectId !== projectId) {
    throw new Error(`关联的${entityType}不属于当前项目`)
  }
}

// 上传单个文件
router.post('/upload', requireProjectAccess(), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ code: 400, message: '未上传文件' })

    const { entityType, entityId, description } = req.body
    const projectId = req.body.projectId || req.params.projectId

    try {
      await assertEntityOwnership(entityType, entityId, projectId)
    } catch (err) {
      return res.status(400).json({ code: 400, message: err.message })
    }

    const saved = await storage.save(req.file, { projectId })

    const attachment = await prisma.attachment.create({
      data: {
        filename: req.file.originalname,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        path: saved.path,
        url: saved.url,
        entityType,
        entityId,
        projectId,
        description,
        uploadedBy: req.user.id
      }
    })

    await logOperation('attachment', 'upload', entityType || 'file', attachment.id,
      `上传文件: ${req.file.originalname}`, req)

    res.json({ code: 0, message: '上传成功', data: attachment })
  } catch (error) { next(error) }
})

// 上传多个文件
router.post('/upload-multiple', requireProjectAccess(), upload.array('files', 10), async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ code: 400, message: '未上传文件' })
    }

    const { entityType, entityId } = req.body
    const projectId = req.body.projectId || req.params.projectId

    try {
      await assertEntityOwnership(entityType, entityId, projectId)
    } catch (err) {
      return res.status(400).json({ code: 400, message: err.message })
    }

    const attachments = await Promise.all(req.files.map(async (file) => {
      const saved = await storage.save(file, { projectId })
      return prisma.attachment.create({
        data: {
          filename: file.originalname,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          path: saved.path,
          url: saved.url,
          entityType,
          entityId,
          projectId,
          uploadedBy: req.user.id
        }
      })
    }))

    await logOperation('attachment', 'upload', entityType || 'file', attachments[0].id,
      `批量上传 ${req.files.length} 个文件`, req)

    res.json({ code: 0, message: '上传成功', data: attachments })
  } catch (error) { next(error) }
})

// 获取附件详情
router.get('/:id', requireResourceAccess('attachment'), async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({
      where: { id: req.params.id },
      include: { uploadedBy: { select: { id: true, name: true } } }
    })
    if (!attachment) return res.status(404).json({ code: 404, message: '附件不存在' })
    res.json({ code: 0, data: attachment })
  } catch (error) { next(error) }
})

// 下载附件
router.get('/:id/download', requireResourceAccess('attachment'), async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({ where: { id: req.params.id } })
    if (!attachment) return res.status(404).json({ code: 404, message: '附件不存在' })

    try {
      const stream = await storage.getReadStream(attachment.url)
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`)
      stream.pipe(res)
    } catch {
      const filePath = attachment.path
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ code: 404, message: '文件不存在' })
      }
      res.download(filePath, attachment.originalName)
    }
  } catch (error) { next(error) }
})

// 删除附件（需 manager+ 或上传者本人）
router.delete('/:id', requireResourceAccess('attachment', { allowedRoles: ['owner', 'manager'] }), async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({ where: { id: req.params.id } })
    if (!attachment) return res.status(404).json({ code: 404, message: '附件不存在' })

    // 允许上传者本人删除自己的附件
    if (attachment.uploadedBy !== req.user.id) {
      const membership = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: attachment.projectId, userId: req.user.id } }
      })
      if (!['owner', 'manager'].includes(membership?.role)) {
        return res.status(403).json({ code: 403, message: '仅 manager 或上传者本人可删除附件' })
      }
    }

    await storage.delete(attachment.url).catch(() => {})

    const filePath = path.join(process.cwd(), attachment.path)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }

    await prisma.attachment.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date() }
    })

    await logOperation('attachment', 'delete', attachment.entityType || 'file', attachment.id,
      `删除文件: ${attachment.originalName}`, req)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

// 批量删除附件
router.post('/batch-delete', authenticate, async (req, res, next) => {
  try {
    const { ids } = req.body
    if (!ids || !Array.isArray(ids)) {
      return res.status(400).json({ code: 400, message: '缺少 ids 参数' })
    }

    const attachments = await prisma.attachment.findMany({ where: { id: { in: ids } } })

    const projectIds = [...new Set(attachments.map(a => a.projectId))]
    for (const pid of projectIds) {
      const project = await prisma.project.findUnique({ where: { id: pid }, include: { tenant: true } })
      if (!project || project.tenantId !== req.tenant.id) {
        return res.status(403).json({ code: 403, message: '没有权限删除指定附件' })
      }
      const membership = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: pid, userId: req.user.id } }
      })
      if (!membership) {
        return res.status(403).json({ code: 403, message: '没有权限删除指定附件' })
      }
    }

    // 删除物理文件
    for (const att of attachments) {
      await storage.delete(att.url).catch(() => {})
      const filePath = att.path
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }

    // 软删除数据库记录
    await prisma.attachment.updateMany({
      where: { id: { in: ids } },
      data: { deletedAt: new Date() }
    })

    await logOperation('attachment', 'batch-delete', 'file', ids[0] || 'batch',
      `批量删除 ${attachments.length} 个附件：${attachments.map(a => a.originalName).slice(0, 5).join(', ')}${attachments.length > 5 ? ' 等' : ''}`, req)

    res.json({ code: 0, message: '批量删除成功' })
  } catch (error) { next(error) }
})

export default router