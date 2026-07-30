// 物业路由
import express from 'express'
import multer from 'multer'
import exceljs from 'exceljs'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { invalidateStatsCache } from './project.js'

const router = express.Router()

router.use(authenticate)

const excelUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel'
    ]
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('仅支持 .xlsx 和 .xls 格式的 Excel 文件'), false)
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
})

const createPropertySchema = z.object({
  name: z.string().min(1, '请输入物业名称'),
  address: z.string().min(1, '请输入地址'),
  propertyNo: z.string().optional(),
  type: z.string().optional(),
  area: z.number().positive('面积必须大于0').optional(),
  landArea: z.number().optional(),
  floors: z.number().int().positive().optional(),
  structureType: z.string().optional(),
  usageType: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  remark: z.string().optional(),
  status: z.string().optional(),
  projectId: z.string().min(1, '缺少项目ID')
})

const bulkImportSchema = z.object({
  properties: z.array(z.object({
    name: z.string().min(1, '请输入物业名称'),
    address: z.string().min(1, '请输入地址'),
    propertyNo: z.string().optional(),
    type: z.string().optional(),
    area: z.number().optional(),
    usageType: z.string().optional(),
    structureType: z.string().optional()
  })).min(1, '至少需要一条数据'),
  projectId: z.string().min(1, '缺少项目ID')
})

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { status, usageType, search, page = 1, pageSize = 20 } = req.query
    const projectId = req.query.projectId

    const where = { projectId }

    if (status) where.status = status
    if (usageType) where.usageType = usageType
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { address: { contains: search } }
      ]
    }

    const [properties, total] = await Promise.all([
      prisma.property.findMany({
        where,
        include: {
          owners: {
            select: { id: true, name: true }
          },
          _count: {
            select: { agreements: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: parseInt(pageSize)
      }),
      prisma.property.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: properties,
        pagination: {
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          total
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

router.get('/template/download', requireProjectAccess(), async (req, res, next) => {
  try {
    const workbook = new exceljs.Workbook()
    const worksheet = workbook.addWorksheet('物业数据')

    worksheet.columns = [
      { header: '物业名称', key: 'name', width: 20 },
      { header: '地址', key: 'address', width: 30 },
      { header: '建筑面积', key: 'area', width: 12 },
      { header: '占地面积', key: 'landArea', width: 12 },
      { header: '楼层', key: 'floors', width: 8 },
      { header: '结构类型', key: 'structureType', width: 15 },
      { header: '用途', key: 'usageType', width: 15 },
      { header: '状态', key: 'status', width: 12 }
    ]

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=物业导入模板.xlsx')

    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    next(error)
  }
})

router.get('/:id', requireResourceAccess('property'), async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: {
        owners: true,
        surveys: {
          orderBy: { surveyDate: 'desc' },
          take: 1
        },
        agreements: {
          include: {
            owner: { select: { name: true } }
          }
        },
        annotations: true,
        attachments: true
      }
    })

    if (!property) {
      return res.status(404).json({ code: 404, message: '物业不存在' })
    }

    res.json({ code: 0, data: property })
  } catch (error) {
    next(error)
  }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = createPropertySchema.parse(req.body)
    const property = await prisma.property.create({
      data: {
        ...data,
        projectId: req.params.projectId || data.projectId
      }
    })

    await logOperation('property', 'create', 'property', property.id, `新增物业: ${property.name}`, req)

    await invalidateStatsCache(property.projectId)

    res.json({ code: 0, message: '创建成功', data: property })
  } catch (error) {
    next(error)
  }
})

router.put('/:id', requireResourceAccess('property'), async (req, res, next) => {
  try {
    const oldProperty = await prisma.property.findUnique({ where: { id: req.params.id } })

    const property = await prisma.property.update({
      where: { id: req.params.id },
      data: req.body
    })

    await logOperation('property', 'update', 'property', property.id,
      `更新物业: ${oldProperty?.name} -> ${property.name}`, req)

    await invalidateStatsCache(property.projectId)

    res.json({ code: 0, message: '更新成功', data: property })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', requireResourceAccess('property'), async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { owners: true, agreements: true } } }
    })

    if (property._count.owners > 0) {
      return res.status(400).json({ code: 400, message: '该物业下有关联业主，无法删除' })
    }

    if (property._count.agreements > 0) {
      return res.status(400).json({ code: 400, message: '该物业下有关联协议，无法删除' })
    }

    await prisma.property.delete({ where: { id: req.params.id } })
    await logOperation('property', 'delete', 'property', req.params.id, `删除物业: ${property.name}`, req)

    await invalidateStatsCache(property.projectId)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    next(error)
  }
})

router.post('/bulk', requireProjectAccess(), async (req, res, next) => {
  try {
    const data = bulkImportSchema.parse(req.body)

    const projectId = req.params.projectId || data.projectId

    const result = await prisma.property.createMany({
      data: data.properties.map(p => ({
        ...p,
        projectId,
        createdAt: new Date()
      }))
    })

    await logOperation('property', 'bulk_import', 'property', null,
      `批量导入 ${result.count} 条物业数据`, req)

    await invalidateStatsCache(projectId)

    res.json({ code: 0, message: `成功导入 ${result.count} 条数据`, data: { count: result.count } })
  } catch (error) {
    next(error)
  }
})

const EXCEL_PARSE_TIMEOUT = 30000
const MAX_SHEET_COUNT = 1
const MAX_COLUMN_COUNT = 50

router.post('/parse-excel', requireProjectAccess(), excelUpload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 1, message: '未上传文件' })
    }

    const workbook = new exceljs.Workbook()

    const parsePromise = workbook.xlsx.load(req.file.buffer)
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('EXCEL_PARSE_TIMEOUT')), EXCEL_PARSE_TIMEOUT)
    )
    await Promise.race([parsePromise, timeoutPromise])

    if (workbook.worksheets.length === 0) {
      return res.status(400).json({ code: 1, message: 'Excel 文件中没有工作表' })
    }

    if (workbook.worksheets.length > MAX_SHEET_COUNT) {
      return res.status(400).json({ code: 1, message: `仅支持单工作表导入，当前文件包含 ${workbook.worksheets.length} 个工作表` })
    }

    const worksheet = workbook.worksheets[0]
    if (worksheet.columnCount > MAX_COLUMN_COUNT) {
      return res.status(400).json({ code: 1, message: `列数超过限制（最多 ${MAX_COLUMN_COUNT} 列）` })
    }

    if (worksheet.rowCount > 5001) {
      return res.status(400).json({ code: 1, message: '单次最多导入 5000 条数据' })
    }

    const rows = worksheet.getSheetValues()
    if (rows.length < 2) {
      return res.status(400).json({ code: 1, message: 'Excel 文件中没有数据行' })
    }

    const headerRow = rows[1]
    const headerMap = {}
    if (Array.isArray(headerRow)) {
      headerRow.forEach((val, idx) => {
        if (val && idx <= MAX_COLUMN_COUNT) headerMap[String(val).trim()] = idx
      })
    }

    const properties = []
    for (let i = 2; i < rows.length; i++) {
      const row = rows[i]
      if (!row || !Array.isArray(row)) continue
      const name = row[headerMap['物业名称']] ? String(row[headerMap['物业名称']]).trim() : ''
      if (!name) continue
      properties.push({
        name,
        address: row[headerMap['地址']] ? String(row[headerMap['地址']]).trim() : '',
        area: row[headerMap['建筑面积']] ? parseFloat(row[headerMap['建筑面积']]) || 0 : 0,
        landArea: row[headerMap['占地面积']] ? parseFloat(row[headerMap['占地面积']]) || 0 : 0,
        floors: row[headerMap['楼层']] ? parseInt(row[headerMap['楼层']]) || 0 : 0,
        structureType: row[headerMap['结构类型']] ? String(row[headerMap['结构类型']]).trim() : '',
        usageType: row[headerMap['用途']] ? String(row[headerMap['用途']]).trim() : '',
        status: row[headerMap['状态']] ? String(row[headerMap['状态']]).trim() : 'unsigned'
      })
    }

    if (properties.length === 0) {
      return res.status(400).json({ code: 1, message: '未解析到有效数据，请检查 Excel 格式' })
    }

    res.json({ code: 0, data: { properties } })
  } catch (error) {
    if (error.message === 'EXCEL_PARSE_TIMEOUT') {
      return res.status(400).json({ code: 1, message: 'Excel 文件解析超时（超过30秒），请检查文件是否异常' })
    }
    if (error.message && error.message.includes('不支持')) {
      return res.status(400).json({ code: 1, message: error.message })
    }
    next(error)
  }
})

export default router