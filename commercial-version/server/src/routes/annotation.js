import { Router } from 'express'
import prisma from '../db/index.js'
import { requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = Router()

/**
 * GET /api/annotations?projectId=xxx
 * 获取项目下的所有地图标注
 */
router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { projectId } = req.query
    if (!projectId) {
      return res.status(400).json({ code: 1, message: '缺少 projectId 参数' })
    }
    const annotations = await prisma.mapAnnotation.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' }
    })
    res.json({ code: 0, data: annotations })
  } catch (error) { next(error) }
})

/**
 * POST /api/annotations
 * 创建地图标注
 */
router.post('/', requireProjectAccess({ allowedRoles: ['owner', 'manager', 'member'] }), async (req, res, next) => {
  try {
    const { type, lat, lng, radius, geometry, label, description, color, propertyId, surveyId, projectId } = req.body
    if (!type || lat == null || lng == null || !projectId) {
      return res.status(400).json({ code: 1, message: '缺少必要参数: type, lat, lng, projectId' })
    }
    const annotation = await prisma.mapAnnotation.create({
      data: {
        type,
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        radius: radius ? parseFloat(radius) : null,
        geometry: geometry || null,
        label: label || null,
        description: description || null,
        color: color || null,
        propertyId: propertyId || null,
        surveyId: surveyId || null,
        projectId,
        createdBy: req.user.id
      }
    })
    await logOperation('annotation', 'create', 'annotation', annotation.id, `创建地图标注: ${label || type}`, req)
    res.json({ code: 0, message: '创建成功', data: annotation })
  } catch (error) { next(error) }
})

/**
 * PUT /api/annotations/:id
 * 更新地图标注
 */
router.put('/:id', requireResourceAccess('mapAnnotation', { allowedRoles: ['owner', 'manager', 'member'] }), async (req, res, next) => {
  try {
    const { type, lat, lng, radius, geometry, label, description, color, propertyId, surveyId } = req.body
    const annotation = await prisma.mapAnnotation.update({
      where: { id: req.params.id },
      data: {
        ...(type !== undefined && { type }),
        ...(lat !== undefined && { lat: parseFloat(lat) }),
        ...(lng !== undefined && { lng: parseFloat(lng) }),
        ...(radius !== undefined && { radius: radius ? parseFloat(radius) : null }),
        ...(geometry !== undefined && { geometry }),
        ...(label !== undefined && { label }),
        ...(description !== undefined && { description }),
        ...(color !== undefined && { color }),
        ...(propertyId !== undefined && { propertyId: propertyId || null }),
        ...(surveyId !== undefined && { surveyId: surveyId || null })
      }
    })
    await logOperation('annotation', 'update', 'annotation', annotation.id, `更新地图标注: ${label || type || ''}`, req)
    res.json({ code: 0, message: '更新成功', data: annotation })
  } catch (error) { next(error) }
})

/**
 * DELETE /api/annotations/:id
 * 删除地图标注
 */
router.delete('/:id', requireResourceAccess('mapAnnotation', { allowedRoles: ['owner', 'manager'] }), async (req, res, next) => {
  try {
    await prisma.mapAnnotation.delete({ where: { id: req.params.id } })
    await logOperation('annotation', 'delete', 'annotation', req.params.id, '删除地图标注', req)
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

export default router
