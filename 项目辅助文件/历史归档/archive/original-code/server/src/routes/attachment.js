// 完整附件上传路由
import express from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()

router.use(authenticate)

// 配置上传存储
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let dirName = 'general'
    if (req.params.projectId) {
      dirName = String(req.params.projectId).replace(/[^a-zA-Z0-9_-]/g, '')
    }
    const uploadDir = path.join(process.cwd(), 'uploads', dirName)
    fs.mkdirSync(uploadDir, { recursive: true })
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname)
    cb(null, `${uuidv4()}${ext}`)
  }
})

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
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB
})

// 获取项目的所有附件
router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { entityType, entityId, page = 1, pageSize = 20 } = req.query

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
        take: parseInt(pageSize)
      }),
      prisma.attachment.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: attachments,
        pagination: { page: parseInt(page), pageSize: parseInt(pageSize), total }
      }
    })
  } catch (error) { next(error) }
})

// 上传单个文件
router.post('/upload', requireProjectAccess(), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ code: 1, message: '未上传文件' })

    const { entityType, entityId, description } = req.body
    const projectId = req.body.projectId || req.params.projectId

    const attachment = await prisma.attachment.create({
      data: {
        filename: req.file.originalname,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        path: req.file.path,
        url: `/uploads/${path.basename(req.file.path)}`,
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
      return res.status(400).json({ code: 1, message: '未上传文件' })
    }

    const { entityType, entityId } = req.body
    const projectId = req.body.projectId || req.params.projectId

    const attachments = await Promise.all(req.files.map(async (file) => {
      return prisma.attachment.create({
        data: {
          filename: file.originalname,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          path: file.path,
          url: `/uploads/${path.basename(file.path)}`,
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
    if (!attachment) return res.status(404).json({ code: 1, message: '附件不存在' })
    res.json({ code: 0, data: attachment })
  } catch (error) { next(error) }
})

// 下载附件
router.get('/:id/download', requireResourceAccess('attachment'), async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({ where: { id: req.params.id } })
    if (!attachment) return res.status(404).json({ code: 1, message: '附件不存在' })

    const filePath = path.join(process.cwd(), attachment.path)
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ code: 1, message: '文件不存在' })
    }

    res.download(filePath, attachment.originalName)
  } catch (error) { next(error) }
})

// 删除附件
router.delete('/:id', requireResourceAccess('attachment'), async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({ where: { id: req.params.id } })
    if (!attachment) return res.status(404).json({ code: 1, message: '附件不存在' })

    // 删除物理文件
    const filePath = path.join(process.cwd(), attachment.path)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }

    await prisma.attachment.delete({ where: { id: req.params.id } })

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
      return res.status(400).json({ code: 1, message: '缺少 ids 参数' })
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
      const filePath = path.join(process.cwd(), att.path)
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }

    // 删除数据库记录
    await prisma.attachment.deleteMany({ where: { id: { in: ids } } })

    res.json({ code: 0, message: '批量删除成功' })
  } catch (error) { next(error) }
})

export default router