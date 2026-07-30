<template>
  <div class="payments">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>放款管理</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新增放款
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-select v-model="filterStatus" placeholder="状态筛选" clearable style="width: 120px">
          <el-option label="待放款" value="pending" />
          <el-option label="已放款" value="paid" />
          <el-option label="已拒绝" value="rejected" />
        </el-select>
      </div>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="voucherNo" label="凭证号" width="150" />
        <el-table-column prop="agreementNo" label="协议编号" width="160" />
        <el-table-column prop="ownerName" label="业主姓名" width="100" />
        <el-table-column prop="amount" label="放款金额(元)" width="140" align="right">
          <template #default="{ row }">¥{{ row.amount.toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="method" label="付款方式" width="100" />
        <el-table-column prop="applyDate" label="申请日期" width="120" />
        <el-table-column prop="payDate" label="放款日期" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending'" link type="success" @click="handleConfirm(row)">确认放款</el-button>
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

    <el-dialog v-model="dialogVisible" title="新增放款" width="600px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="关联协议" prop="agreementId">
          <el-select v-model="form.agreementId" style="width: 100%">
            <el-option v-for="a in agreements" :key="a.id" :label="`${a.agreementNo} - ${a.ownerName}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="放款金额">
              <el-input-number v-model="form.amount" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="付款方式">
              <el-select v-model="form.method" style="width: 100%">
                <el-option label="银行转账" value="银行转账" />
                <el-option label="现金" value="现金" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="申请日期">
              <el-date-picker v-model="form.applyDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="放款日期">
              <el-date-picker v-model="form.payDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="收款账户">
          <el-input v-model="form.accountNo" placeholder="银行账号" />
        </el-form-item>
        <el-form-item label="开户行">
          <el-input v-model="form.bankName" placeholder="如：中国工商银行深圳分行" />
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
import { payment as paymentApi, agreement as agreementApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const filterStatus = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const agreements = ref([])

const dialogVisible = ref(false)
const submitting = ref(false)

const form = reactive({
  agreementId: '', amount: 0, method: '银行转账', applyDate: '', payDate: '', accountNo: '', bankName: '', accountName: '', remark: ''
})

const filteredData = computed(() => {
  let result = list.value
  if (filterStatus.value) result = result.filter(p => p.status === filterStatus.value)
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
    const [paymentRes, agreementRes] = await Promise.all([
      paymentApi.list({ projectId: projectStore.currentProject.id }),
      agreementApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 })
    ])
    list.value = paymentRes.data.list
    total.value = paymentRes.data.pagination?.total || list.value.length
    agreements.value = agreementRes.data.list
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const openDialog = () => {
  Object.assign(form, { agreementId: '', amount: 0, method: '银行转账', applyDate: '', payDate: '', accountNo: '', bankName: '', accountName: '', remark: '' })
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    await paymentApi.create({ ...form, projectId: projectStore.currentProject.id })
    ElMessage.success('创建成功')
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const handleConfirm = async (row) => {
  try {
    await ElMessageBox.confirm('确定确认放款吗？', '提示', { type: 'warning' })
    await paymentApi.confirm(row.id, { payDate: new Date().toISOString().slice(0, 10) })
    ElMessage.success('放款确认成功')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定删除吗？', '提示', { type: 'warning' })
    await paymentApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

const statusText = (status) => ({ pending: '待放款', paid: '已放款', rejected: '已拒绝' }[status] || status)
const statusType = (status) => ({ pending: 'warning', paid: 'success', rejected: 'danger' }[status] || 'info')

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>