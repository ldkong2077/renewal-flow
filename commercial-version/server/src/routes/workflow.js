// 工作流路由
import express from 'express'
import { z } from 'zod'
import prisma from '../db/index.js'
import { authenticate, requireProjectAccess, requireResourceAccess } from '../middleware/auth.js'
import { logOperation } from '../services/logService.js'
import {
  createTaskForNode,
  getNextWorkflowState,
  getNodeAt,
  normalizeNodes,
  workflowStatuses
} from '../services/workflowService.js'
import { parsePagination } from '../middleware/validate.js'

const router = express.Router()
router.use(authenticate)

const createWorkflowSchema = z.object({
  name: z.string().min(1, '请输入工作流名称'),
  type: z.string().min(1, '请输入工作流类型'),
  nodes: z.array(z.object({
    name: z.string().optional(),
    title: z.string().optional(),
    assigneeId: z.string().optional(),
    userId: z.string().optional(),
    assignee: z.string().optional(),
    role: z.string().optional()
  })).min(1, '至少需要一个审批节点'),
  projectId: z.string().min(1, '缺少 projectId')
})

const updateWorkflowSchema = createWorkflowSchema.partial().extend({
  status: z.enum(['active', 'disabled']).optional()
})

const createInstanceSchema = z.object({
  dataType: z.string().min(1, '缺少业务类型'),
  dataId: z.string().min(1, '缺少业务数据ID')
})

const taskActionSchema = z.object({
  action: z.enum(['approve', 'reject']),
  comment: z.string().optional()
})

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

router.post('/', requireProjectAccess({ requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { name, type, nodes, projectId } = createWorkflowSchema.parse(req.body)

    const workflow = await prisma.workflow.create({
      data: {
        name, type, nodes: normalizeNodes(nodes),
        projectId
      }
    })
    await logOperation('workflow', 'create', 'workflow', workflow.id, `创建工作流: ${name}`, req)
    res.json({ code: 0, message: '创建成功', data: workflow })
  } catch (error) { next(error) }
})

router.put('/:id', requireResourceAccess('workflow', { requireRole: 'manager' }), async (req, res, next) => {
  try {
    const data = updateWorkflowSchema.parse(req.body)
    const workflow = await prisma.workflow.update({
      where: { id: req.params.id },
      data: {
        ...data,
        nodes: data.nodes ? normalizeNodes(data.nodes) : undefined
      }
    })
    res.json({ code: 0, message: '更新成功', data: workflow })
  } catch (error) { next(error) }
})

router.delete('/:id', requireResourceAccess('workflow', { requireRole: 'manager' }), async (req, res, next) => {
  try {
    await prisma.workflow.delete({ where: { id: req.params.id } })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) { next(error) }
})

// 工作流实例 - 创建
router.post('/:id/instances', requireResourceAccess('workflow', { requireRole: 'manager' }), async (req, res, next) => {
  try {
    const { dataType, dataId } = createInstanceSchema.parse(req.body)
    const workflow = await prisma.workflow.findUnique({ where: { id: req.params.id } })
    if (!workflow) return res.status(404).json({ code: 1, message: '工作流不存在' })
    if (workflow.status !== 'active') return res.status(400).json({ code: 1, message: '工作流未启用' })

    const firstNode = getNodeAt(workflow.nodes, 0)
    if (!firstNode?.assigneeId) {
      return res.status(400).json({ code: 1, message: '首个审批节点未配置审批人' })
    }

    if (dataType === 'agreement') {
      const agreement = await prisma.agreement.findFirst({
        where: { id: dataId, projectId: workflow.projectId }
      })
      if (!agreement) return res.status(400).json({ code: 1, message: '协议不存在或不属于当前项目' })
      if (!['draft', 'approved'].includes(agreement.status)) {
        return res.status(400).json({ code: 1, message: '仅草稿或已审批协议可启动审批流程' })
      }
    }

    const instance = await prisma.$transaction(async (tx) => {
      const created = await tx.workflowInstance.create({
        data: {
          workflowId: req.params.id,
          dataType,
          dataId,
          agreementId: dataType === 'agreement' ? dataId : null,
          projectId: workflow.projectId,
          status: workflowStatuses.pending,
          currentNode: 0
        }
      })
      await createTaskForNode(tx, created.id, 0, firstNode)
      if (dataType === 'agreement') {
        await tx.agreement.update({
          where: { id: dataId },
          data: { status: 'pending' }
        })
      }
      return created
    })

    await logOperation('workflow', 'start', 'workflowInstance', instance.id, `启动工作流: ${workflow.name}`, req)
    res.json({ code: 0, message: '启动成功', data: instance })
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ code: 1, message: '该业务数据已存在审批流程' })
    }
    next(error)
  }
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
      include: {
        workflow: { select: { name: true, nodes: true } },
        tasks: { orderBy: { createdAt: 'asc' } }
      },
      orderBy: { createdAt: 'desc' }
    })
    res.json({ code: 0, data: instances })
  } catch (error) { next(error) }
})

router.get('/tasks/my', async (req, res, next) => {
  try {
    const { status = 'pending' } = req.query
    const { page, pageSize } = parsePagination(req.query)
    const where = { assigneeId: req.user.id }
    if (status) where.status = status

    const [tasks, total] = await Promise.all([
      prisma.workflowTask.findMany({
        where,
        include: {
          instance: {
            include: {
              workflow: { select: { name: true, type: true } },
              project: { select: { id: true, name: true, tenantId: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.workflowTask.count({ where })
    ])

    const list = tasks.filter(task => task.instance.project.tenantId === req.tenant.id)
    res.json({ code: 0, data: { list, pagination: { page, pageSize, total } } })
  } catch (error) { next(error) }
})

router.put('/tasks/:id/action', async (req, res, next) => {
  try {
    const { action, comment } = taskActionSchema.parse(req.body)
    const task = await prisma.workflowTask.findUnique({
      where: { id: req.params.id },
      include: {
        instance: {
          include: {
            workflow: true,
            project: true
          }
        }
      }
    })

    if (!task) return res.status(404).json({ code: 404, message: '审批任务不存在' })
    if (task.assigneeId !== req.user.id) return res.status(403).json({ code: 403, message: '只能处理分配给自己的审批任务' })
    if (task.instance.project.tenantId !== req.tenant.id) return res.status(403).json({ code: 403, message: '无权处理该审批任务' })
    if (task.status !== workflowStatuses.pending) return res.status(400).json({ code: 400, message: '该审批任务已处理' })

    const result = await prisma.$transaction(async (tx) => {
      const taskStatus = action === 'approve' ? workflowStatuses.approved : workflowStatuses.rejected
      const updatedTask = await tx.workflowTask.update({
        where: { id: task.id },
        data: { status: taskStatus, comment, actedAt: new Date() }
      })

      if (action === 'reject') {
        const instance = await tx.workflowInstance.update({
          where: { id: task.instanceId },
          data: { status: workflowStatuses.rejected }
        })
        if (task.instance.dataType === 'agreement') {
          await tx.agreement.update({ where: { id: task.instance.dataId }, data: { status: 'draft' } })
        }
        // 通知申请人：审批已驳回
        try {
          const firstTask = await tx.workflowTask.findFirst({ where: { instanceId: task.instanceId, nodeIndex: 0 } })
          if (firstTask && firstTask.assigneeId !== req.user.id) {
            await tx.notification.create({
              data: {
                type: 'workflow_rejected',
                title: '审批已驳回',
                content: `您提交的审批「${task.instance.workflow.name}」已被驳回${comment ? '，原因：' + comment : ''}`,
                userId: firstTask.assigneeId,
                projectId: task.instance.projectId,
                link: `/approvals`
              }
            })
          }
        } catch { /* 通知失败不影响主流程 */ }
        return { task: updatedTask, instance }
      }

      const nextState = getNextWorkflowState(task.instance.workflow.nodes, task.nodeIndex)
      const instance = await tx.workflowInstance.update({
        where: { id: task.instanceId },
        data: nextState
      })

      if (nextState.status === workflowStatuses.approved) {
        if (task.instance.dataType === 'agreement') {
          await tx.agreement.update({ where: { id: task.instance.dataId }, data: { status: 'approved' } })
        }
        // 通知申请人：审批已通过
        try {
          const firstTask = await tx.workflowTask.findFirst({ where: { instanceId: task.instanceId, nodeIndex: 0 } })
          if (firstTask && firstTask.assigneeId !== req.user.id) {
            await tx.notification.create({
              data: {
                type: 'workflow_approved',
                title: '审批已通过',
                content: `您提交的审批「${task.instance.workflow.name}」已全部通过`,
                userId: firstTask.assigneeId,
                projectId: task.instance.projectId,
                link: `/approvals`
              }
            })
          }
        } catch { /* 通知失败不影响主流程 */ }
      } else {
        const nextNode = getNodeAt(task.instance.workflow.nodes, nextState.currentNode)
        await createTaskForNode(tx, task.instanceId, nextState.currentNode, nextNode, {
          initiatorName: req.user.name,
          projectId: task.instance.projectId
        })
      }

      return { task: updatedTask, instance }
    })

    await logOperation('workflow', action, 'workflowTask', task.id, `${action === 'approve' ? '通过' : '驳回'}审批任务: ${task.nodeName}`, req)
    res.json({ code: 0, message: action === 'approve' ? '审批通过' : '已驳回', data: result })
  } catch (error) { next(error) }
})

export default router
