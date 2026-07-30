const APPROVED_STATUS = 'approved'
const REJECTED_STATUS = 'rejected'
const PENDING_STATUS = 'pending'

export const normalizeNodes = (nodes) => {
  if (!Array.isArray(nodes)) return []
  return nodes.map((node, index) => ({
    name: node.name || node.title || `审批节点${index + 1}`,
    assigneeId: node.assigneeId || node.userId || node.assignee,
    role: node.role || null
  }))
}

export const getNodeAt = (nodes, index) => normalizeNodes(nodes)[index] || null

export const assertNodeReady = (node) => {
  if (!node) throw new Error('WORKFLOW_NODE_NOT_FOUND')
  if (!node.assigneeId) throw new Error('WORKFLOW_NODE_ASSIGNEE_REQUIRED')
}

export const createTaskForNode = async (tx, instanceId, nodeIndex, node, context = {}) => {
  assertNodeReady(node)
  const task = await tx.workflowTask.create({
    data: {
      instanceId,
      nodeIndex,
      nodeName: node.name,
      assigneeId: node.assigneeId,
      status: PENDING_STATUS
    }
  })

  // 创建审批通知
  try {
    await tx.notification.create({
      data: {
        type: 'workflow_task',
        title: `待审批：${node.name}`,
        content: context.initiatorName
          ? `${context.initiatorName} 提交的审批需要您处理：${node.name}`
          : `您有一条新的审批任务：${node.name}`,
        userId: node.assigneeId,
        projectId: context.projectId || null,
        link: `/approvals`
      }
    })
  } catch {
    // 通知创建失败不影响主流程
  }

  return task
}

export const getNextWorkflowState = (nodes, currentNode) => {
  const nextNode = currentNode + 1
  if (nextNode >= normalizeNodes(nodes).length) {
    return { status: APPROVED_STATUS, currentNode }
  }
  return { status: PENDING_STATUS, currentNode: nextNode }
}

export const workflowStatuses = {
  pending: PENDING_STATUS,
  approved: APPROVED_STATUS,
  rejected: REJECTED_STATUS
}
