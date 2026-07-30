// 操作日志路由
import express from 'express'
import exceljs from 'exceljs'
import { authenticate, requireProjectAccess } from '../middleware/auth.js'
import { getOperationLogs, logOperation } from '../services/logService.js'
import prisma from '../db/index.js'
import { ForbiddenError } from '../middleware/errorHandler.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()

router.use(authenticate)

const formatDateTime = (value) => value ? new Date(value).toISOString().replace('T', ' ').slice(0, 19) : ''

const sanitizeCell = (value) => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatDateTime(value)
  const text = String(value)
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

const addRows = (worksheet, rows) => {
  rows.forEach(row => {
    worksheet.addRow(Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, sanitizeCell(value)])
    ))
  })
}

const styleWorksheet = (worksheet) => {
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2F5597' }
  }
  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columns.length }
  }
}

/**
 * GET /api/logs/export
 * 导出操作日志（Excel）
 */
router.get('/export', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { projectId, module, startDate, endDate } = req.query

    const result = await getOperationLogs({
      tenantId: req.tenant.id,
      projectId,
      module,
      startDate,
      endDate,
      page: 1,
      pageSize: 10000
    })

    const workbook = new exceljs.Workbook()
    workbook.creator = '拆迁云数字化系统'
    workbook.created = new Date()
    workbook.modified = new Date()

    const worksheet = workbook.addWorksheet('操作日志')
    worksheet.columns = [
      { header: '时间', key: 'createdAt', width: 20 },
      { header: '操作人', key: 'userName', width: 18 },
      { header: '模块', key: 'module', width: 14 },
      { header: '操作', key: 'action', width: 14 },
      { header: '对象类型', key: 'targetType', width: 14 },
      { header: '对象ID', key: 'targetId', width: 28 },
      { header: '详情', key: 'detail', width: 60 },
      { header: 'IP', key: 'ip', width: 18 },
      { header: 'User-Agent', key: 'userAgent', width: 45 }
    ]

    addRows(worksheet, result.logs.map(item => ({
      createdAt: formatDateTime(item.createdAt),
      userName: item.user?.name || '',
      module: item.module,
      action: item.action,
      targetType: item.targetType,
      targetId: item.targetId,
      detail: item.detail,
      ip: item.ip,
      userAgent: item.userAgent
    })))
    styleWorksheet(worksheet)

    const suffix = formatDateTime(new Date()).slice(0, 10)
    const fileName = `${req.project.name || req.project.code || '项目'}-操作日志-${suffix}.xlsx`
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`)

    await logOperation('log', 'export', 'operation_log', projectId, `导出操作日志: ${result.total}条`, req)
    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/logs
 * 获取操作日志
 */
router.get('/', async (req, res, next) => {
  try {
    const { projectId, module, startDate, endDate } = req.query
    const { page, pageSize } = parsePagination(req.query, 1, 50)

    // 如果没有指定项目ID，使用当前项目
    if (projectId) {
      const membership = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: req.user.id } },
        include: { project: true }
      })
      if (!membership || membership.project.tenantId !== req.tenant.id) {
        throw new ForbiddenError('没有权限查看该项目日志')
      }
    }

    const result = await getOperationLogs({
      tenantId: req.tenant.id,
      projectId,
      module,
      startDate,
      endDate,
      page,
      pageSize
    })

    res.json({
      code: 0,
      data: {
        list: result.logs,
        pagination: {
          page,
          pageSize,
          total: result.total
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

export default router
