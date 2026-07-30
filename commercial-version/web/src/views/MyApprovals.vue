<template>
  <div class="my-approvals">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>我的审批</span>
          <el-segmented v-model="status" :options="statusOptions" @change="loadData" />
        </div>
      </template>

      <el-table :data="list" v-loading="loading">
        <el-table-column prop="nodeName" label="审批节点" width="140" />
        <el-table-column label="流程" min-width="180">
          <template #default="{ row }">{{ row.instance?.workflow?.name }}</template>
        </el-table-column>
        <el-table-column label="项目" min-width="160">
          <template #default="{ row }">{{ row.instance?.project?.name }}</template>
        </el-table-column>
        <el-table-column label="业务类型" width="120">
          <template #default="{ row }">{{ typeText(row.instance?.dataType) }}</template>
        </el-table-column>
        <el-table-column prop="createdAt" label="提交时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending'" link type="success" @click="handleAction(row, 'approve')">通过</el-button>
            <el-button v-if="row.status === 'pending'" link type="danger" @click="handleAction(row, 'reject')">驳回</el-button>
            <span v-else>{{ row.comment || '已处理' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { workflow as workflowApi } from '../services/api.js'

const loading = ref(false)
const list = ref([])
const status = ref('pending')
const statusOptions = [
  { label: '待审批', value: 'pending' },
  { label: '已通过', value: 'approved' },
  { label: '已驳回', value: 'rejected' },
  { label: '全部', value: '' }
]

const loadData = async () => {
  loading.value = true
  try {
    const res = await workflowApi.myTasks({ status: status.value, pageSize: 100 })
    list.value = res.data.list
  } catch (error) {
    ElMessage.error(error.message || '加载失败')
  } finally {
    loading.value = false
  }
}

const handleAction = async (row, action) => {
  try {
    const title = action === 'approve' ? '审批通过' : '审批驳回'
    const { value } = await ElMessageBox.prompt('请输入审批意见', title, {
      inputType: 'textarea',
      inputPlaceholder: '可填写处理意见',
      confirmButtonText: action === 'approve' ? '通过' : '驳回',
      cancelButtonText: '取消'
    })
    await workflowApi.action(row.id, { action, comment: value })
    ElMessage.success(action === 'approve' ? '已通过' : '已驳回')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

const statusText = (value) => ({ pending: '待审批', approved: '已通过', rejected: '已驳回' }[value] || value)
const statusType = (value) => ({ pending: 'warning', approved: 'success', rejected: 'danger' }[value] || 'info')
const typeText = (value) => ({ agreement: '协议审批' }[value] || value)
const formatTime = (time) => time ? new Date(time).toLocaleString() : ''

loadData()
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
</style>
