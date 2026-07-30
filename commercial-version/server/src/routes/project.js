// 项目管理路由
import express from 'express'
import exceljs from 'exceljs'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { decryptSensitiveFields } from '../utils/crypto.js'
import { parsePagination } from '../middleware/validate.js'
import { z } from 'zod'

const router = express.Router()

// 所有路由都需要认证
router.use(authenticate)

// 验证规则
const createProjectSchema = z.object({
  name: z.string().min(1, '请输入项目名称'),
  code: z.string().min(1, '请输入项目编码'),
  type: z.enum(['城市更新', '土地整备', '利益统筹']),
  area: z.string().optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional()
})

const formatDate = (value) => value ? new Date(value).toISOString().slice(0, 10) : ''
const formatDateTime = (value) => value ? new Date(value).toISOString().replace('T', ' ').slice(0, 19) : ''

const sanitizeCell = (value) => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatDate(value)
  const text = String(value)
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

const maskValue = (value, keepStart = 3, keepEnd = 4) => {
  if (!value) return ''
  const text = String(value)
  if (text.length <= keepStart + keepEnd) return `${text.slice(0, 1)}***`
  return `${text.slice(0, keepStart)}${'*'.repeat(Math.min(8, text.length - keepStart - keepEnd))}${text.slice(-keepEnd)}`
}

const money = (value) => Number(value || 0)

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
  worksheet.getRow(1).alignment = { vertical: 'middle' }
  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columns.length }
  }
}

/**
 * GET /api/projects
 * 获取项目列表（仅当前租户）
 */
router.get('/', async (req, res, next) => {
  try {
    const { status, type, page: rawPage, pageSize: rawSize } = req.query
    const { page, pageSize } = parsePagination(req.query)

    const where = {
      tenantId: req.tenant.id
    }

    if (status) where.status = status
    if (type) where.type = type

    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where,
        include: {
          owner: {
            select: { id: true, name: true }
          },
          _count: {
            select: {
              properties: true,
              agreements: true,
              members: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.project.count({ where })
    ])

    res.json({
      code: 0,
      data: {
        list: projects.map(p => ({
          ...p,
          propertyCount: p._count.properties,
          agreementCount: p._count.agreements,
          memberCount: p._count.members
        })),
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/projects/:id/my-role
 * 获取当前用户在指定项目中的角色（前端路由守卫依赖此接口）
 */
router.get('/:id/my-role', requireProjectAccess(), async (req, res, next) => {
  try {
    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: req.params.id, userId: req.user.id } },
      select: { role: true }
    })
    if (!membership) {
      return res.status(403).json({ code: 403, message: '非项目成员' })
    }
    res.json({ code: 0, data: { role: membership.role } })
  } catch (error) { next(error) }
})

/**
 * GET /api/projects/:id
 * 获取项目详情
 */
router.get('/:id', requireProjectAccess(), async (req, res, next) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        owner: {
          select: { id: true, name: true, email: true }
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatar: true }
            }
          }
        },
        _count: {
          select: {
            properties: true,
            owners: true,
            agreements: true,
            payments: true
          }
        }
      }
    })

    res.json({
      code: 0,
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/projects
 * 创建项目
 */
router.post('/', async (req, res, next) => {
  try {
    const data = createProjectSchema.parse(req.body)

    // 检查项目编码是否唯一
    const existing = await prisma.project.findUnique({
      where: {
        tenantId_code: {
          tenantId: req.tenant.id,
          code: data.code
        }
      }
    })

    if (existing) {
      return res.status(400).json({
        code: 400,
        message: '项目编码已存在'
      })
    }

    // 创建项目
    const project = await prisma.project.create({
      data: {
        ...data,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
        tenantId: req.tenant.id,
        ownerId: req.user.id,
        members: {
          create: {
            userId: req.user.id,
            role: 'owner'
          }
        }
      },
      include: {
        owner: {
          select: { id: true, name: true }
        }
      }
    })

    // 记录日志
    await logOperation('project', 'create', 'project', project.id, `创建项目: ${project.name}`, {
      ...req,
      project
    })

    res.json({
      code: 0,
      message: '项目创建成功',
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/projects/:id
 * 更新项目
 */
router.put('/:id', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { name, type, status, area, description, startDate, endDate } = req.body

    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: {
        name,
        type,
        status,
        area,
        description,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined
      }
    })

    await logOperation('project', 'update', 'project', project.id, `更新项目: ${project.name}`, req)

    res.json({
      code: 0,
      message: '项目更新成功',
      data: project
    })
  } catch (error) {
    next(error)
  }
})

/**
 * DELETE /api/projects/:id
 * 删除项目（仅项目负责人可删除）
 */
router.delete('/:id', requireProjectAccess({ requireRole: 'owner' }), async (req, res, next) => {
  try {
    // 检查项目是否有数据
    const counts = await prisma.project.findUnique({
      where: { id: req.params.id },
      select: {
        _count: {
          select: {
            properties: true,
            owners: true,
            agreements: true
          }
        }
      }
    })

    if (counts._count.properties > 0 || counts._count.owners > 0 || counts._count.agreements > 0) {
      return res.status(400).json({
        code: 400,
        message: '项目下存在数据，无法删除'
      })
    }

    await prisma.project.delete({
      where: { id: req.params.id }
    })

    await logOperation('project', 'delete', 'project', req.params.id, '删除项目', req)

    res.json({
      code: 0,
      message: '项目删除成功'
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/projects/:id/stats
 * 获取项目统计数据
 */
router.get('/:id/stats', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.params.id

    const [
      propertyStatusCount,
      structureTypeCount,
      usageTypeCount,
      ownerCount,
      agreementAgg,
      paymentAgg,
      paymentPendingCount
    ] = await Promise.all([
      prisma.property.groupBy({
        by: ['status'],
        where: { projectId },
        _count: { id: true }
      }),
      prisma.property.groupBy({
        by: ['structureType'],
        where: { projectId, structureType: { not: null } },
        _count: { id: true }
      }),
      prisma.property.groupBy({
        by: ['usageType'],
        where: { projectId, usageType: { not: null } },
        _count: { id: true }
      }),
      prisma.owner.count({ where: { projectId } }),
      prisma.agreement.aggregate({
        where: { projectId, status: 'signed' },
        _sum: { totalAmount: true, buildingArea: true },
        _count: { id: true }
      }),
      prisma.payment.aggregate({
        where: { projectId, status: 'paid' },
        _sum: { amount: true }
      }),
      prisma.payment.count({
        where: { projectId, status: 'pending' }
      })
    ])

    const propertyCount = propertyStatusCount.reduce((sum, g) => sum + g._count.id, 0)
    const signedCount = agreementAgg._count.id
    const totalCompensation = Number(agreementAgg._sum.totalAmount || 0)
    const totalBuildingArea = Number(agreementAgg._sum.buildingArea || 0)
    const totalPaidAmount = Number(paymentAgg._sum.amount || 0)

    const statusCountMap = {}
    propertyStatusCount.forEach(g => {
      statusCountMap[g.status || 'unsigned'] = g._count.id
    })

    const structureTypeMap = {}
    structureTypeCount.forEach(g => {
      if (g.structureType) structureTypeMap[g.structureType] = g._count.id
    })

    const usageTypeMap = {}
    usageTypeCount.forEach(g => {
      if (g.usageType) usageTypeMap[g.usageType] = g._count.id
    })

    res.json({
      code: 0,
      data: {
        propertyCount,
        ownerCount,
        agreementCount: signedCount,
        signedCount,
        propertyStatusCount: statusCountMap,
        structureTypeCount: structureTypeMap,
        usageTypeCount: usageTypeMap,
        totalCompensation,
        totalBuildingArea,
        avgCompensation: signedCount > 0 ? totalCompensation / signedCount : 0,
        totalPaidAmount,
        paymentPendingCount
      }
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/projects/:id/export
 * 导出项目交付包（Excel）
 */
router.get('/:id/export', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.params.id

    const [project, properties, owners, agreements, payments] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        include: {
          owner: { select: { name: true, email: true } },
          members: {
            include: { user: { select: { name: true, email: true } } },
            orderBy: { joinedAt: 'asc' }
          }
        }
      }),
      prisma.property.findMany({
        where: { projectId },
        include: { owners: { select: { name: true } } },
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }]
      }),
      prisma.owner.findMany({
        where: { projectId },
        include: { property: { select: { name: true, propertyNo: true } } },
        orderBy: [{ name: 'asc' }, { createdAt: 'asc' }]
      }),
      prisma.agreement.findMany({
        where: { projectId },
        include: {
          owner: { select: { name: true } },
          property: { select: { name: true, propertyNo: true } }
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }]
      }),
      prisma.payment.findMany({
        where: { projectId },
        include: {
          owner: { select: { name: true } },
          agreement: { select: { agreementNo: true } }
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }]
      })
    ])

    if (!project) {
      return res.status(404).json({ code: 404, message: '项目不存在' })
    }

    const decryptedOwners = owners.map(owner => decryptSensitiveFields(owner))
    const workbook = new exceljs.Workbook()
    workbook.creator = '拆迁云数字化系统'
    workbook.created = new Date()
    workbook.modified = new Date()

    const signedAgreements = agreements.filter(item => item.status === 'signed')
    const paidPayments = payments.filter(item => item.status === 'paid')
    const pendingPayments = payments.filter(item => item.status === 'pending')

    const overview = workbook.addWorksheet('项目概览')
    overview.columns = [
      { header: '指标', key: 'name', width: 28 },
      { header: '内容', key: 'value', width: 45 }
    ]
    addRows(overview, [
      { name: '项目名称', value: project.name },
      { name: '项目编码', value: project.code },
      { name: '项目类型', value: project.type },
      { name: '项目状态', value: project.status },
      { name: '项目区域', value: project.area },
      { name: '负责人', value: project.owner?.name },
      { name: '开始日期', value: formatDate(project.startDate) },
      { name: '结束日期', value: formatDate(project.endDate) },
      { name: '物业总数', value: properties.length },
      { name: '业主总数', value: owners.length },
      { name: '协议总数', value: agreements.length },
      { name: '已签协议数', value: signedAgreements.length },
      { name: '已签补偿金额', value: signedAgreements.reduce((sum, item) => sum + money(item.totalAmount), 0) },
      { name: '已放款金额', value: paidPayments.reduce((sum, item) => sum + money(item.amount), 0) },
      { name: '待放款笔数', value: pendingPayments.length },
      { name: '导出时间', value: formatDateTime(new Date()) }
    ])
    styleWorksheet(overview)

    const propertySheet = workbook.addWorksheet('物业清单')
    propertySheet.columns = [
      { header: '物业编号', key: 'propertyNo', width: 18 },
      { header: '物业名称', key: 'name', width: 24 },
      { header: '地址', key: 'address', width: 36 },
      { header: '类型', key: 'type', width: 14 },
      { header: '建筑面积', key: 'area', width: 12 },
      { header: '占地面积', key: 'landArea', width: 12 },
      { header: '楼层', key: 'floors', width: 10 },
      { header: '结构类型', key: 'structureType', width: 14 },
      { header: '用途', key: 'usageType', width: 14 },
      { header: '状态', key: 'status', width: 12 },
      { header: '关联业主', key: 'owners', width: 28 },
      { header: '备注', key: 'remark', width: 30 }
    ]
    addRows(propertySheet, properties.map(item => ({
      propertyNo: item.propertyNo,
      name: item.name,
      address: item.address,
      type: item.type,
      area: item.area,
      landArea: item.landArea,
      floors: item.floors,
      structureType: item.structureType,
      usageType: item.usageType,
      status: item.status,
      owners: item.owners.map(owner => owner.name).join('、'),
      remark: item.remark
    })))
    styleWorksheet(propertySheet)

    const ownerSheet = workbook.addWorksheet('业主清单')
    ownerSheet.columns = [
      { header: '业主姓名', key: 'name', width: 18 },
      { header: '证件类型', key: 'idType', width: 14 },
      { header: '证件号(脱敏)', key: 'idNumber', width: 22 },
      { header: '手机号(脱敏)', key: 'phone', width: 18 },
      { header: '联系地址', key: 'address', width: 34 },
      { header: '开户行', key: 'bankName', width: 22 },
      { header: '银行账号(脱敏)', key: 'accountNo', width: 24 },
      { header: '账户名', key: 'accountName', width: 18 },
      { header: '关联物业', key: 'property', width: 24 },
      { header: '备注', key: 'remark', width: 30 }
    ]
    addRows(ownerSheet, decryptedOwners.map(item => ({
      name: item.name,
      idType: item.idType,
      idNumber: maskValue(item.idNumber),
      phone: maskValue(item.phone, 3, 4),
      address: item.address,
      bankName: item.bankName,
      accountNo: maskValue(item.accountNo, 4, 4),
      accountName: item.accountName,
      property: item.property ? `${item.property.propertyNo || ''} ${item.property.name}`.trim() : '',
      remark: item.remark
    })))
    styleWorksheet(ownerSheet)

    const agreementSheet = workbook.addWorksheet('协议清单')
    agreementSheet.columns = [
      { header: '协议编号', key: 'agreementNo', width: 22 },
      { header: '状态', key: 'status', width: 12 },
      { header: '业主', key: 'owner', width: 18 },
      { header: '物业', key: 'property', width: 26 },
      { header: '建筑面积', key: 'buildingArea', width: 12 },
      { header: '占地面积', key: 'landArea', width: 12 },
      { header: '单价', key: 'unitPrice', width: 12 },
      { header: '补偿总额', key: 'totalAmount', width: 14 },
      { header: '签约日期', key: 'signDate', width: 14 },
      { header: '签约地点', key: 'signLocation', width: 24 }
    ]
    addRows(agreementSheet, agreements.map(item => ({
      agreementNo: item.agreementNo,
      status: item.status,
      owner: item.owner?.name,
      property: item.property ? `${item.property.propertyNo || ''} ${item.property.name}`.trim() : '',
      buildingArea: item.buildingArea,
      landArea: item.landArea,
      unitPrice: item.unitPrice != null ? Number(item.unitPrice) : null,
      totalAmount: item.totalAmount != null ? Number(item.totalAmount) : null,
      signDate: formatDate(item.signDate),
      signLocation: item.signLocation
    })))
    styleWorksheet(agreementSheet)

    const paymentSheet = workbook.addWorksheet('放款清单')
    paymentSheet.columns = [
      { header: '凭证号', key: 'voucherNo', width: 22 },
      { header: '协议编号', key: 'agreementNo', width: 22 },
      { header: '业主', key: 'owner', width: 18 },
      { header: '金额', key: 'amount', width: 14 },
      { header: '方式', key: 'method', width: 12 },
      { header: '状态', key: 'status', width: 12 },
      { header: '申请日期', key: 'applyDate', width: 14 },
      { header: '放款日期', key: 'payDate', width: 14 },
      { header: '撤销日期', key: 'cancelledAt', width: 18 },
      { header: '撤销原因', key: 'cancelReason', width: 32 },
      { header: '开户行', key: 'bankName', width: 22 },
      { header: '账户名', key: 'accountName', width: 18 },
      { header: '银行账号(脱敏)', key: 'accountNo', width: 24 },
      { header: '备注', key: 'remark', width: 30 }
    ]
    addRows(paymentSheet, payments.map(item => ({
      voucherNo: item.voucherNo,
      agreementNo: item.agreement?.agreementNo,
      owner: item.owner?.name,
      amount: item.amount != null ? Number(item.amount) : null,
      method: item.method,
      status: item.status,
      applyDate: formatDate(item.applyDate),
      payDate: formatDate(item.payDate),
      cancelledAt: formatDateTime(item.cancelledAt),
      cancelReason: item.cancelReason,
      bankName: item.bankName,
      accountName: item.accountName,
      accountNo: maskValue(item.accountNo, 4, 4),
      remark: item.remark
    })))
    styleWorksheet(paymentSheet)

    const fileName = `${project.name || project.code}-项目交付包.xlsx`
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`)

    await logOperation('project', 'export', 'project', project.id, `导出项目交付包: ${project.name}`, req)
    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/projects/:id/members
 * 添加项目成员
 */
router.post('/:id/members', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { userId, role = 'member' } = req.body

    if (!userId) {
      return res.status(400).json({
        code: 400,
        message: '请选择用户'
      })
    }

    // 验证用户属于同一租户
    const user = await prisma.user.findUnique({
      where: { id: userId }
    })

    if (!user || user.tenantId !== req.tenant.id) {
      return res.status(400).json({
        code: 400,
        message: '用户不存在或不属于同一公司'
      })
    }

    // 检查是否已是成员
    const existing = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: req.params.id,
          userId
        }
      }
    })

    if (existing) {
      return res.status(400).json({
        code: 400,
        message: '该用户已是项目成员'
      })
    }

    const member = await prisma.projectMember.create({
      data: {
        projectId: req.params.id,
        userId,
        role
      },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        }
      }
    })

    // 创建通知
    await prisma.notification.create({
      data: {
        type: 'system',
        title: '您已被添加为项目成员',
        content: `您已被添加为项目"${req.project.name}"的${role === 'owner' ? '负责人' : role === 'manager' ? '管理员' : '成员'}`,
        userId,
        projectId: req.params.id
      }
    })

    res.json({
      code: 0,
      message: '成员添加成功',
      data: member
    })
  } catch (error) {
    next(error)
  }
})

/**
 * DELETE /api/projects/:id/members/:userId
 * 移除项目成员
 */
router.delete('/:id/members/:userId', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    // 不能移除项目负责人
    const project = await prisma.project.findUnique({
      where: { id: req.params.id }
    })

    if (project.ownerId === req.params.userId) {
      return res.status(400).json({
        code: 400,
        message: '不能移除项目负责人'
      })
    }

    await prisma.projectMember.delete({
      where: {
        projectId_userId: {
          projectId: req.params.id,
          userId: req.params.userId
        }
      }
    })

    res.json({
      code: 0,
      message: '成员已移除'
    })
  } catch (error) {
    next(error)
  }
})

export default router
