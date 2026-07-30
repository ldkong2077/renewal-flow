import { describe, expect, it } from '@jest/globals'
import {
  assertNodeReady,
  getNextWorkflowState,
  getNodeAt,
  normalizeNodes,
  workflowStatuses
} from '../src/services/workflowService.js'

describe('商用版审批工作流服务', () => {
  it('应规范化审批节点，兼容前端常见字段', () => {
    const nodes = normalizeNodes([
      { title: '项目经理审批', userId: 'user-1' },
      { name: '财务复核', assignee: 'user-2' }
    ])

    expect(nodes).toEqual([
      { name: '项目经理审批', assigneeId: 'user-1', role: null },
      { name: '财务复核', assigneeId: 'user-2', role: null }
    ])
  })

  it('应识别缺少审批人的节点', () => {
    expect(() => assertNodeReady({ name: '空节点' })).toThrow('WORKFLOW_NODE_ASSIGNEE_REQUIRED')
  })

  it('应按节点顺序推进，最后一个节点通过后完成实例', () => {
    const nodes = [
      { name: '一审', assigneeId: 'u1' },
      { name: '二审', assigneeId: 'u2' }
    ]

    expect(getNodeAt(nodes, 0).name).toBe('一审')
    expect(getNextWorkflowState(nodes, 0)).toEqual({
      status: workflowStatuses.pending,
      currentNode: 1
    })
    expect(getNextWorkflowState(nodes, 1)).toEqual({
      status: workflowStatuses.approved,
      currentNode: 1
    })
  })
})
