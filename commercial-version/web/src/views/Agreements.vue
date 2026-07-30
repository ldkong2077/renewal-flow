<template>
  <div class="agreements">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>协议管理</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新增协议
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-input v-model="search" placeholder="搜索协议编号/业主姓名" clearable style="width: 200px" />
        <el-select v-model="filterStatus" placeholder="状态筛选" clearable style="width: 120px">
          <el-option label="草稿" value="draft" />
          <el-option label="待审批" value="pending" />
          <el-option label="已审批" value="approved" />
          <el-option label="已签订" value="signed" />
          <el-option label="已作废" value="cancelled" />
        </el-select>
      </div>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="agreementNo" label="协议编号" width="160" />
        <el-table-column prop="ownerName" label="业主姓名" width="100" />
        <el-table-column prop="propertyName" label="物业名称" min-width="150" show-overflow-tooltip />
        <el-table-column prop="buildingArea" label="补偿面积(㎡)" width="120" align="right">
          <template #default="{ row }">{{ row.buildingArea?.toFixed(2) }}</template>
        </el-table-column>
        <el-table-column label="补偿总额(元)" width="140" align="right">
          <template #default="{ row }">¥{{ formatMoney(row.totalAmount) }}</template>
        </el-table-column>
        <el-table-column prop="signDate" label="签订日期" width="120">
          <template #default="{ row }">{{ row.signDate ? formatDate(row.signDate) : '' }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canStartApproval(row)" link type="warning" @click="handleStartApproval(row)">发起审批</el-button>
            <el-button v-if="instanceMap[row.id]" link type="info" @click="openApprovalDrawer(row)">进度</el-button>
            <el-button link type="primary" @click="openDialog(row)">
              {{ isLocked(row) ? '查看' : '编辑' }}
            </el-button>
            <el-button v-if="['draft', 'approved'].includes(row.status)" link type="success" @click="handleSign(row)">签署</el-button>
            <el-button link type="danger" :disabled="row.status === 'signed'" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next"
        />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="820px" :close-on-click-modal="false">
      <el-alert v-if="lockedInDialog" type="warning" show-icon :closable="false" class="lock-alert">
        协议当前状态为"{{ statusText(form.status) }}"，除签订地点和备注外的字段不可修改。
      </el-alert>
      <el-form :model="form" :rules="rules" ref="formRef" label-width="120px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="业主" prop="ownerId">
              <el-select v-model="form.ownerId" style="width: 100%" placeholder="请选择" @change="handleOwnerChange" :disabled="lockedInDialog">
                <el-option v-for="o in owners" :key="o.id" :label="o.name" :value="o.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="物业" prop="propertyId">
              <el-select v-model="form.propertyId" style="width: 100%" placeholder="请选择" :disabled="lockedInDialog">
                <el-option
                  v-for="p in properties"
                  :key="p.id"
                  :label="`${p.name} - ${p.address || ''}`"
                  :value="p.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%" :disabled="lockedInDialog">
                <el-option label="草稿" value="draft" />
                <el-option label="待审批" value="pending" />
                <el-option label="已审批" value="approved" />
                <el-option label="已签订" value="signed" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补偿面积(㎡)">
              <el-input-number v-model="form.buildingArea" :min="0" :precision="2" style="width: 100%" :disabled="lockedInDialog" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">补偿明细</el-divider>

        <div class="line-items-toolbar" v-if="!lockedInDialog">
          <el-button size="small" type="primary" :loading="generatingLineItems" @click="handleGenerateLineItems" :disabled="!form.id">按标准生成明细</el-button>
          <el-button size="small" @click="addLineItem">手动新增行</el-button>
          <el-tooltip content="必须先保存协议再按标准生成" placement="top" v-if="!form.id">
            <el-icon style="margin-left: 6px; color: #909399"><QuestionFilled /></el-icon>
          </el-tooltip>
        </div>

        <el-table :data="form.lineItems" size="small" border class="line-items-table">
          <el-table-column label="补偿项" min-width="150">
            <template #default="{ row, $index }">
              <el-input v-model="row.name" :disabled="lockedInDialog" @change="() => recalcLine($index)" />
            </template>
          </el-table-column>
          <el-table-column label="数量" width="130">
            <template #default="{ row, $index }">
              <el-input-number v-model="row.quantity" :min="0" :precision="4" style="width: 100%" :disabled="lockedInDialog" @change="() => recalcLine($index)" />
            </template>
          </el-table-column>
          <el-table-column label="单价(元)" width="140">
            <template #default="{ row, $index }">
              <el-input-number v-model="row.unitPrice" :min="0" :precision="2" style="width: 100%" :disabled="lockedInDialog" @change="() => recalcLine($index)" />
            </template>
          </el-table-column>
          <el-table-column label="金额(元)" width="140">
            <template #default="{ row }">
              <span class="money">¥{{ formatMoney(row.amount) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" fixed="right">
            <template #default="{ $index }">
              <el-button v-if="!lockedInDialog" link type="danger" @click="removeLineItem($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="line-items-total">
          <span>补偿总额：</span>
          <span class="money-total">¥{{ formatMoney(computedTotal) }}</span>
          <span v-if="form.lineItems.length === 0" class="hint">（未使用明细，请直接填写下方总额或点击"按标准生成明细"）</span>
        </div>

        <el-row :gutter="20" style="margin-top: 12px">
          <el-col :span="12">
            <el-form-item label="补偿总额(元)">
              <el-input-number v-model="form.totalAmount" :min="0" :precision="2" style="width: 100%" :disabled="lockedInDialog || form.lineItems.length > 0" />
              <div class="hint-text" v-if="form.lineItems.length > 0">已由明细自动计算，无法手动修改</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签订日期">
              <el-date-picker v-model="form.signDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" :disabled="lockedInDialog" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="签订地点">
          <el-input v-model="form.signLocation" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ lockedInDialog ? '关闭' : '取消' }}</el-button>
        <el-button v-if="!lockedInDialog" type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="approvalDrawerVisible" title="审批进度" size="520px">
      <el-descriptions v-if="currentInstance" :column="1" border>
        <el-descriptions-item label="流程名称">{{ currentInstance.workflow?.name }}</el-descriptions-item>
        <el-descriptions-item label="当前状态">{{ workflowStatusText(currentInstance.status) }}</el-descriptions-item>
        <el-descriptions-item label="提交时间">{{ formatTime(currentInstance.createdAt) }}</el-descriptions-item>
      </el-descriptions>

      <el-timeline v-if="currentInstance" class="approval-timeline">
        <el-timeline-item
          v-for="task in currentInstance.tasks"
          :key="task.id"
          :type="workflowTaskType(task.status)"
          :timestamp="task.actedAt ? formatTime(task.actedAt) : formatTime(task.createdAt)"
        >
          <div class="task-title">{{ task.nodeName }}：{{ workflowStatusText(task.status) }}</div>
          <div v-if="task.comment" class="task-comment">{{ task.comment }}</div>
        </el-timeline-item>
      </el-timeline>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, QuestionFilled } from '@element-plus/icons-vue'
import { agreement as agreementApi, owner as ownerApi, property as propertyApi, workflow as workflowApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const LOCKED_STATUSES = ['signed', 'cancelled']
const isLocked = (row) => LOCKED_STATUSES.includes(row.status)

const loading = ref(false)
const search = ref('')
const filterStatus = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const owners = ref([])
const properties = ref([])
const workflows = ref([])
const instances = ref([])
const approvalDrawerVisible = ref(false)
const currentInstance = ref(null)

const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const generatingLineItems = ref(false)
const formRef = ref(null)

const form = reactive({
  id: undefined,
  ownerId: '', propertyId: '', buildingArea: 0, unitPrice: 0, totalAmount: 0,
  status: 'draft', signDate: '', signLocation: '',
  lineItems: []
})

const lockedInDialog = computed(() => isEdit.value && LOCKED_STATUSES.includes(form.status))
const dialogTitle = computed(() => {
  if (!isEdit.value) return '新增协议'
  return lockedInDialog.value ? '查看协议（已锁定）' : '编辑协议'
})

const computedTotal = computed(() => {
  if (form.lineItems.length === 0) return Number(form.totalAmount || 0)
  return form.lineItems.reduce((sum, i) => sum + Number(i.amount || 0), 0)
})

// 若明细存在，实时同步到 form.totalAmount 用于提交
watch(computedTotal, (v) => {
  if (form.lineItems.length > 0) form.totalAmount = Number(v.toFixed(2))
})

const rules = {
  ownerId: [{ required: true, message: '请选择业主', trigger: 'change' }],
  propertyId: [{ required: true, message: '请选择物业', trigger: 'change' }]
}

const filteredData = computed(() => {
  let result = list.value
  if (search.value) {
    const s = search.value.toLowerCase()
    result = result.filter(a =>
      (a.agreementNo || '').toLowerCase().includes(s) ||
      (a.ownerName || '').toLowerCase().includes(s)
    )
  }
  if (filterStatus.value) result = result.filter(a => a.status === filterStatus.value)
  return result
})

const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredData.value.slice(start, start + pageSize.value)
})

const instanceMap = computed(() => Object.fromEntries(instances.value.map(item => [item.dataId, item])))

watch(filteredData, (val) => { total.value = val.length })

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const [agreementRes, ownerRes, propertyRes, workflowRes, instanceRes] = await Promise.all([
      agreementApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 }),
      ownerApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 }),
      propertyApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 }),
      workflowApi.list({ projectId: projectStore.currentProject.id, type: 'agreement' }),
      workflowApi.instances({ projectId: projectStore.currentProject.id, dataType: 'agreement' })
    ])
    list.value = agreementRes.data.list
    total.value = agreementRes.data.pagination.total
    owners.value = ownerRes.data.list
    properties.value = propertyRes.data.list
    workflows.value = workflowRes.data
    instances.value = instanceRes.data
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const handleOwnerChange = (ownerId) => {
  const owner = owners.value.find(o => o.id === ownerId)
  if (owner?.propertyId && !form.propertyId) {
    form.propertyId = owner.propertyId
  }
}

const openDialog = async (row) => {
  if (row) {
    isEdit.value = true
    // 拉最新详情以获取明细
    try {
      const res = await agreementApi.get(row.id)
      const full = res.data
      Object.assign(form, {
        id: full.id,
        ownerId: full.ownerId,
        propertyId: full.propertyId,
        buildingArea: Number(full.buildingArea || 0),
        unitPrice: Number(full.unitPrice || 0),
        totalAmount: Number(full.totalAmount || 0),
        status: full.status,
        signDate: full.signDate ? full.signDate.slice(0, 10) : '',
        signLocation: full.signLocation || '',
        lineItems: (full.lineItems || []).map(li => ({
          id: li.id,
          itemId: li.itemId,
          name: li.name,
          quantity: Number(li.quantity),
          unitPrice: Number(li.unitPrice),
          amount: Number(li.amount),
          remark: li.remark || null,
          sortOrder: li.sortOrder
        }))
      })
    } catch (e) {
      ElMessage.error(e.message || '加载协议详情失败')
      return
    }
  } else {
    isEdit.value = false
    Object.assign(form, {
      id: undefined, ownerId: '', propertyId: '', buildingArea: 0, unitPrice: 0, totalAmount: 0,
      status: 'draft', signDate: '', signLocation: '', lineItems: []
    })
  }
  dialogVisible.value = true
}

const recalcLine = (index) => {
  const row = form.lineItems[index]
  const amt = Number((Number(row.quantity || 0) * Number(row.unitPrice || 0)).toFixed(2))
  row.amount = amt
}

const addLineItem = () => {
  form.lineItems.push({ itemId: null, name: '自定义明细', quantity: 1, unitPrice: 0, amount: 0, remark: null, sortOrder: form.lineItems.length })
}

const removeLineItem = (index) => {
  form.lineItems.splice(index, 1)
}

const handleGenerateLineItems = async () => {
  if (!form.id) {
    ElMessage.warning('请先保存协议再使用"按标准生成"')
    return
  }
  generatingLineItems.value = true
  try {
    const res = await agreementApi.generateLineItems(form.id)
    if (!res.data.lineItems || res.data.lineItems.length === 0) {
      ElMessage.warning('未匹配到有效补偿标准，请先在补偿标准页配置')
      return
    }
    form.lineItems = res.data.lineItems.map((li, idx) => ({
      itemId: li.itemId,
      name: li.name,
      quantity: Number(li.quantity),
      unitPrice: Number(li.unitPrice),
      amount: Number(li.amount),
      remark: li.remark || null,
      sortOrder: idx
    }))
    ElMessage.success(`已生成 ${form.lineItems.length} 项补偿明细`)
  } catch (e) {
    ElMessage.error(e.message || '生成失败')
  } finally {
    generatingLineItems.value = false
  }
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true
    const data = {
      projectId: projectStore.currentProject.id,
      ownerId: form.ownerId,
      propertyId: form.propertyId,
      buildingArea: form.buildingArea,
      unitPrice: form.unitPrice,
      totalAmount: form.totalAmount,
      status: form.status,
      signDate: form.signDate || null,
      signLocation: form.signLocation || null,
      lineItems: form.lineItems.length > 0 ? form.lineItems.map((li, idx) => ({
        itemId: li.itemId || null,
        name: li.name,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        amount: li.amount,
        remark: li.remark || null,
        sortOrder: idx
      })) : undefined
    }
    if (isEdit.value) {
      await agreementApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await agreementApi.create(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const handleSign = async (row) => {
  try {
    await ElMessageBox.confirm('确定签署此协议吗？签署后核心字段将不可修改。', '提示', { type: 'warning' })
    await agreementApi.sign(row.id, { signDate: new Date().toISOString().slice(0, 10) })
    ElMessage.success('签署成功')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const canStartApproval = (row) => ['draft', 'approved'].includes(row.status) && !instanceMap.value[row.id]

const handleStartApproval = async (row) => {
  const activeWorkflows = workflows.value.filter(item => item.status === 'active')
  if (activeWorkflows.length === 0) {
    ElMessage.warning('请先在审批流程中配置并启用协议审批流程')
    return
  }
  try {
    const workflow = activeWorkflows[0]
    await ElMessageBox.confirm(`确定使用"${workflow.name}"发起审批吗？`, '发起审批', { type: 'warning' })
    await workflowApi.start(workflow.id, { dataType: 'agreement', dataId: row.id })
    ElMessage.success('审批已发起')
    await loadData()
  } catch (error) {
    if (error.message) ElMessage.error(error.message)
  }
}

const openApprovalDrawer = (row) => {
  currentInstance.value = instanceMap.value[row.id]
  approvalDrawerVisible.value = true
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定删除此协议吗？', '提示', { type: 'warning' })
    await agreementApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const statusText = (status) => {
  const map = { draft: '草稿', pending: '待审批', approved: '已审批', signed: '已签订', cancelled: '已作废' }
  return map[status] || status
}

const statusType = (status) => {
  const map = { draft: 'info', pending: 'warning', approved: 'success', signed: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

const workflowStatusText = (status) => ({ pending: '待审批', approved: '已通过', rejected: '已驳回' }[status] || status)
const workflowTaskType = (status) => ({ pending: 'warning', approved: 'success', rejected: 'danger' }[status] || 'info')
const formatTime = (time) => time ? new Date(time).toLocaleString() : ''
const formatDate = (t) => t ? new Date(t).toLocaleDateString('zh-CN') : ''
const formatMoney = (v) => v == null ? '0.00' : Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
.approval-timeline { margin-top: 20px; }
.task-title { font-weight: 600; color: #303133; }
.task-comment { margin-top: 6px; color: #606266; }
.lock-alert { margin-bottom: 16px; }
.line-items-toolbar { margin-bottom: 10px; }
.line-items-table { margin-bottom: 10px; }
.line-items-total { text-align: right; margin: 10px 0; font-size: 14px; }
.money { color: #e6a23c; font-weight: 600; }
.money-total { color: #f56c6c; font-weight: 700; font-size: 16px; margin-left: 6px; }
.hint { color: #909399; font-size: 12px; margin-left: 8px; }
.hint-text { color: #909399; font-size: 12px; margin-top: 4px; }
</style>
