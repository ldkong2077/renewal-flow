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
        <el-table-column prop="totalAmount" label="补偿总额(元)" width="130" align="right">
          <template #default="{ row }">¥{{ (row.totalAmount || 0).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="signDate" label="签订日期" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button v-if="row.status === 'draft'" link type="success" @click="handleSign(row)">签署</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑协议' : '新增协议'" width="700px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="120px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="业主" prop="ownerId">
              <el-select v-model="form.ownerId" style="width: 100%" placeholder="请选择">
                <el-option v-for="o in owners" :key="o.id" :label="o.name" :value="o.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%">
                <el-option label="草稿" value="draft" />
                <el-option label="待审批" value="pending" />
                <el-option label="已审批" value="approved" />
                <el-option label="已签订" value="signed" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-divider content-position="left">补偿明细</el-divider>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="补偿面积(㎡)">
              <el-input-number v-model="form.buildingArea" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="补偿单价(元/㎡)">
              <el-input-number v-model="form.unitPrice" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="补偿总额(元)">
              <el-input-number v-model="form.totalAmount" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签订日期">
              <el-date-picker v-model="form.signDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="签订地点">
          <el-input v-model="form.signLocation" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { agreement as agreementApi, owner as ownerApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const search = ref('')
const filterStatus = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const owners = ref([])

const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const form = reactive({
  ownerId: '', propertyId: '', buildingArea: 0, unitPrice: 0, totalAmount: 0,
  status: 'draft', signDate: '', signLocation: ''
})

const rules = {
  ownerId: [{ required: true, message: '请选择业主', trigger: 'change' }]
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

watch(filteredData, (val) => { total.value = val.length })

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const [agreementRes, ownerRes] = await Promise.all([
      agreementApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 }),
      ownerApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 })
    ])
    list.value = agreementRes.data.list
    total.value = agreementRes.data.pagination.total
    owners.value = ownerRes.data.list
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const openDialog = (row) => {
  if (row) {
    isEdit.value = true
    Object.assign(form, row)
  } else {
    isEdit.value = false
    Object.assign(form, { id: undefined, ownerId: '', propertyId: '', buildingArea: 0, unitPrice: 0, totalAmount: 0, status: 'draft', signDate: '', signLocation: '' })
  }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true
    const data = { ...form, projectId: projectStore.currentProject.id }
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
    await ElMessageBox.confirm('确定签署此协议吗？', '提示', { type: 'warning' })
    await agreementApi.sign(row.id, { signDate: new Date().toISOString().slice(0, 10) })
    ElMessage.success('签署成功')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定删除此协议吗？', '提示', { type: 'warning' })
    await agreementApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch {
    // 用户取消操作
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

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>