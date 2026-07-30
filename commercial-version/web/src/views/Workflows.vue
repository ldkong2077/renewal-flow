<template>
  <div class="workflows">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>审批流程</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新建流程
          </el-button>
        </div>
      </template>

      <el-table :data="list" v-loading="loading">
        <el-table-column prop="name" label="流程名称" min-width="180" />
        <el-table-column prop="type" label="业务类型" width="120">
          <template #default="{ row }">{{ typeText(row.type) }}</template>
        </el-table-column>
        <el-table-column label="审批节点" min-width="260">
          <template #default="{ row }">
            <el-tag v-for="node in row.nodes" :key="node.name + node.assigneeId" class="node-tag">
              {{ node.name }}：{{ userName(node.assigneeId) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small">
              {{ row.status === 'active' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑审批流程' : '新建审批流程'" width="720px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="流程名称" prop="name">
          <el-input v-model="form.name" placeholder="如：协议审批流程" />
        </el-form-item>
        <el-form-item label="业务类型" prop="type">
          <el-select v-model="form.type" style="width: 100%">
            <el-option label="协议审批" value="agreement" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio-button label="active">启用</el-radio-button>
            <el-radio-button label="disabled">停用</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-divider content-position="left">审批节点</el-divider>
        <div v-for="(node, index) in form.nodes" :key="index" class="node-row">
          <el-input v-model="node.name" class="node-name" :placeholder="`第 ${index + 1} 节点名称`" />
          <el-select v-model="node.assigneeId" class="node-user" placeholder="审批人">
            <el-option v-for="u in users" :key="u.id" :label="u.name" :value="u.id" />
          </el-select>
          <el-button :icon="Delete" circle @click="removeNode(index)" :disabled="form.nodes.length === 1" />
        </div>
        <el-button text type="primary" @click="addNode">
          <el-icon><Plus /></el-icon> 增加节点
        </el-button>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Plus } from '@element-plus/icons-vue'
import { user as userApi, workflow as workflowApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()
const loading = ref(false)
const submitting = ref(false)
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref(null)
const list = ref([])
const users = ref([])

const form = reactive({
  id: undefined,
  name: '',
  type: 'agreement',
  status: 'active',
  nodes: [{ name: '一级审批', assigneeId: '' }]
})

const rules = {
  name: [{ required: true, message: '请输入流程名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择业务类型', trigger: 'change' }]
}

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const [workflowRes, userRes] = await Promise.all([
      workflowApi.list({ projectId: projectStore.currentProject.id }),
      userApi.list()
    ])
    list.value = workflowRes.data
    users.value = userRes.data
  } catch (error) {
    ElMessage.error(error.message || '加载失败')
  } finally {
    loading.value = false
  }
}

const openDialog = (row) => {
  isEdit.value = Boolean(row)
  Object.assign(form, row
    ? { id: row.id, name: row.name, type: row.type, status: row.status, nodes: row.nodes.map(node => ({ ...node })) }
    : { id: undefined, name: '', type: 'agreement', status: 'active', nodes: [{ name: '一级审批', assigneeId: '' }] })
  dialogVisible.value = true
}

const addNode = () => {
  form.nodes.push({ name: `第 ${form.nodes.length + 1} 级审批`, assigneeId: '' })
}

const removeNode = (index) => {
  form.nodes.splice(index, 1)
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    if (form.nodes.some(node => !node.name || !node.assigneeId)) {
      ElMessage.warning('请完善审批节点和审批人')
      return
    }
    submitting.value = true
    const data = {
      name: form.name,
      type: form.type,
      status: form.status,
      nodes: form.nodes,
      projectId: projectStore.currentProject.id
    }
    if (isEdit.value) {
      await workflowApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await workflowApi.create(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (error) {
    if (error.message) ElMessage.error(error.message)
  } finally {
    submitting.value = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除流程"${row.name}"吗？`, '提示', { type: 'warning' })
    await workflowApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

const userName = (id) => users.value.find(user => user.id === id)?.name || '未配置'
const typeText = (type) => ({ agreement: '协议审批' }[type] || type)

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
.node-tag { margin-right: 6px; margin-bottom: 6px; }
.node-row { display: flex; gap: 10px; margin-bottom: 10px; }
.node-name { width: 220px; }
.node-user { flex: 1; }
</style>
