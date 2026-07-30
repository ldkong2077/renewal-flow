// 工作流路由
import express from 'express'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'

const router = express.Router()
router.use(authenticate)

router.get('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { type } = req.query
    const where = { projectId }
    if (type) where.type = type

    const workflows = await prisma.workflow.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    })
    res.json({ code: 0, data: workflows })
  } catch (error) { next(error) }
})

router.post('/', requireProjectAccess(), async (req, res, next) => {
  try {
    const { name, type, nodes, projectId } = req.body
    if (!projectId) return res.status(400).json({ code: 1, message: '缺少 projectId' })

    const workflow = await prisma.workflow.create({
      data: {
        name, type, nodes: nodes || [],
        projectId
      }
    })
    await logOperation('workflow', 'create', 'workflow', workflow.id, `创建工作流: ${name}`, req)
    res.json({ code: 0, message: '创建成功', data: workflow })
  } catch (error) { next(error) }
})

router.put('/:id', requireResourceAccess('workflow'), async (req, res, next) => {
  try {
    const workflow = await prisma.workflow.update({
      where: { id: req.params.id },
      data: req.body
    })
    res.json({ code: 0, message: '更新成功', data: workflow })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('workflow'), async (req, res, next) => {
  try {
    await prisma.workflow.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

// 工作流实例 - 创建
router.post('/:id/instances', requireResourceAccess('workflow'), async (req, res, next) => {
  try {
    const { dataType, dataId } = req.body
    const workflow = await prisma.workflow.findUnique({ where: { id: req.params.id } })
    if (!workflow) return res.status(404).json({ code: 1, message: '工作流不存在' })

    const instance = await prisma.workflowInstance.create({
      data: {
        workflowId: req.params.id,
        dataType,
        dataId,
        projectId: workflow.projectId,
        status: 'pending',
        currentNode: 0
      }
    })

    res.json({ code: 0, message: '启动成功', data: instance })
  } catch (error) { next(error) }
})

// 工作流实例 - 查询
router.get('/instances', requireProjectAccess(), async (req, res, next) => {
  try {
    const projectId = req.query.projectId
    const { dataType, dataId, status } = req.query
    const where = { projectId }
    if (dataType) where.dataType = dataType
    if (dataId) where.dataId = dataId
    if (status) where.status = status

    const instances = await prisma.workflowInstance.findMany({
      where,
      include: { workflow: { select: { name: true } } },
      orderBy: { createdAt: 'desc' }
    })
    res.json({ code: 0, data: instances })
  } catch (error) { next(error) }
})

export default router