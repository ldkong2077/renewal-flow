// 测绘路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()
router.use(authenticate)

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { propertyId } = req.query
    const { page, pageSize } = parsePagination(req.query)

    const where = { projectId }
    if (propertyId) where.propertyId = propertyId

    const [surveys, total] = await Promise.all([
      prisma.survey.findMany({
        where,
        include: { property: { select: { name: true } } },
        orderBy: { surveyDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.survey.count({ where })
    ])

    res.json({ code: 0, data: { list: surveys, pagination: { page, pageSize, total } } })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { surveyNo, surveyType, surveyDate, surveyor, result, propertyId, data, projectId } = req.body
    if (!projectId) return res.status(400).json({ code: 1, message: '缺少 projectId' })

    const survey = await prisma.survey.create({
      data: {
        surveyNo, surveyType,
        surveyDate: surveyDate ? new Date(surveyDate) : new Date(),
        surveyor, result, data,
        propertyId: propertyId || null,
        projectId
      }
    })
    await logOperation('survey', 'create', 'survey', survey.id, `新增测绘: ${surveyNo}`, req)
    res.json({ code: 0, message: '创建成功', data: survey })
  } catch (error) { next(error) }
})

router.put('/:id', requireResourceAccess('survey'), async (req, res, next) => {
  try {
    const { surveyNo, surveyType, surveyDate, surveyor, result, data, propertyId } = req.body
    const survey = await prisma.survey.update({
      where: { id: req.params.id },
      data: {
        ...(surveyNo !== undefined && { surveyNo }),
        ...(surveyType !== undefined && { surveyType }),
        ...(surveyDate !== undefined && { surveyDate: surveyDate ? new Date(surveyDate) : null }),
        ...(surveyor !== undefined && { surveyor }),
        ...(result !== undefined && { result }),
        ...(data !== undefined && { data }),
        ...(propertyId !== undefined && { propertyId: propertyId || null })
      }
    })
    await logOperation('survey', 'update', 'survey', survey.id, `更新测绘: ${survey.surveyNo}`, req)
    res.json({ code: 0, message: '更新成功', data: survey })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('survey'), async (req, res, next) => {
  try {
    await prisma.survey.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router