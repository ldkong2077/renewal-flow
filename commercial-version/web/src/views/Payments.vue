<template>
  <div class="payments">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>放款管理</span>
          <el-button type="primary" @click="openDialog()" v-role="['owner', 'manager', 'finance']">
            <el-icon><Plus /></el-icon> 新增放款
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-select v-model="filterStatus" placeholder="状态筛选" clearable style="width: 130px">
          <el-option label="待复核" value="pending" />
          <el-option label="待放款" value="verifying" />
          <el-option label="已放款" value="paid" />
          <el-option label="已撤销" value="cancelled" />
          <el-option label="已驳回" value="rejected" />
        </el-select>
      </div>

      <div class="summary-grid">
        <div class="summary-tile">
          <span class="summary-label">协议总额</span>
          <strong>{{ formatCurrency(summary.totalAgreementAmount) }}</strong>
          <small>{{ summary.signedAgreementCount }} 份已签协议</small>
        </div>
        <div class="summary-tile">
          <span class="summary-label">占用中</span>
          <strong>{{ formatCurrency(summary.pendingAmount) }}</strong>
          <small>待复核/待放款</small>
        </div>
        <div class="summary-tile">
          <span class="summary-label">已放款净额</span>
          <strong>{{ formatCurrency(summary.netPaidAmount) }}</strong>
          <small>已放{{ formatCurrency(summary.paidAmount) }} - 冲正{{ formatCurrency(summary.reversedAmount) }}</small>
        </div>
        <div class="summary-tile">
          <span class="summary-label">剩余可申请</span>
          <strong>{{ formatCurrency(summary.remainingAvailableAmount) }}</strong>
          <small>不含已撤销 {{ formatCurrency(summary.cancelledAmount) }}</small>
        </div>
      </div>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="voucherNo" label="凭证号" width="150" />
        <el-table-column prop="agreementNo" label="协议编号" width="160" />
        <el-table-column prop="ownerName" label="业主姓名" width="100" />
        <el-table-column label="放款金额(元)" width="140" align="right">
          <template #default="{ row }">¥{{ formatMoney(row.amount) }}</template>
        </el-table-column>
        <el-table-column prop="method" label="付款方式" width="100" />
        <el-table-column prop="applyDate" label="申请日期" width="120">
          <template #default="{ row }">{{ row.applyDate ? formatDate(row.applyDate) : '' }}</template>
        </el-table-column>
        <el-table-column prop="payDate" label="放款日期" width="120">
          <template #default="{ row }">{{ row.payDate ? formatDate(row.payDate) : '' }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending'" v-role="['owner', 'finance']" link type="primary" @click="handleVerify(row, true)">通过复核</el-button>
            <el-button v-if="row.status === 'pending'" v-role="['owner', 'finance']" link type="danger" @click="handleVerify(row, false)">驳回</el-button>
            <el-button v-if="row.status === 'verifying' || row.status === 'pending'" v-role="['owner', 'finance']" link type="success" @click="handleConfirm(row)">确认放款</el-button>
            <el-button v-if="row.status === 'paid'" v-role="['owner', 'manager']" link type="warning" @click="openReverseDialog(row)">冲正</el-button>
            <el-button v-if="['pending','verifying','rejected'].includes(row.status)" v-role="['owner', 'manager']" link type="warning" @click="handleCancel(row)">撤销</el-button>
            <el-button v-if="row.status === 'paid'" link @click="openVoucherDialog(row)">凭证</el-button>
            <el-button v-if="row.status !== 'paid'" v-role="['owner', 'manager']" link type="danger" @click="handleDelete(row)">删除</el-button>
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

    <!-- 新增放款 -->
    <el-dialog v-model="dialogVisible" title="新增放款" width="600px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="关联协议" prop="agreementId">
          <el-select v-model="form.agreementId" style="width: 100%" filterable>
            <el-option v-for="a in agreements" :key="a.id" :label="`${a.agreementNo} - ${a.ownerName}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="放款金额" prop="amount">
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
        </el-row>
        <el-form-item label="收款账户">
          <el-input v-model="form.accountNo" placeholder="银行账号" />
        </el-form-item>
        <el-form-item label="开户行">
          <el-input v-model="form.bankName" placeholder="如：中国工商银行深圳分行" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>

    <!-- 冲正 -->
    <el-dialog v-model="reverseDialogVisible" title="冲正放款" width="500px">
      <el-alert type="warning" :closable="false" show-icon class="lock-alert">
        冲正将生成独立的负金额流水，原放款记录状态保留。用于账务错款、退款场景。
      </el-alert>
      <el-form :model="reverseForm" label-width="100px">
        <el-form-item label="原放款金额">
          <span class="money">¥{{ formatMoney(currentPayment?.amount) }}</span>
        </el-form-item>
        <el-form-item label="已冲正金额">
          <span class="money">¥{{ formatMoney(totalReversed) }}</span>
        </el-form-item>
        <el-form-item label="可冲正金额">
          <span class="money-total">¥{{ formatMoney(maxReversible) }}</span>
        </el-form-item>
        <el-form-item label="本次冲正" required>
          <el-input-number v-model="reverseForm.amount" :min="0.01" :max="maxReversible" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="冲正原因" required>
          <el-input v-model="reverseForm.reason" type="textarea" :rows="3" placeholder="请详细说明冲正原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reverseDialogVisible = false">取消</el-button>
        <el-button type="danger" @click="handleReverse" :loading="submitting">确认冲正</el-button>
      </template>
    </el-dialog>

    <!-- 凭证 -->
    <el-dialog v-model="voucherDialogVisible" title="放款凭证" width="640px">
      <div v-loading="voucherLoading">
        <el-upload
          class="voucher-upload"
          :action="uploadUrl"
          :headers="uploadHeaders"
          :data="uploadData"
          :on-success="handleUploadSuccess"
          :on-error="handleUploadError"
          :before-upload="beforeUpload"
          :show-file-list="false"
          multiple
        >
          <el-button type="primary">上传凭证（PDF/图片）</el-button>
          <template #tip>
            <div class="upload-tip">支持 PDF、JPG、PNG，单文件不超过 50MB</div>
          </template>
        </el-upload>

        <el-table :data="attachments" size="small" style="margin-top: 15px">
          <el-table-column prop="originalName" label="文件名" min-width="180" show-overflow-tooltip />
          <el-table-column label="大小" width="100">
            <template #default="{ row }">{{ formatSize(row.size) }}</template>
          </el-table-column>
          <el-table-column label="上传时间" width="160">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="140" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="downloadAttachment(row)">下载</el-button>
              <el-button link type="danger" @click="deleteAttachment(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-divider v-if="currentPayment?.reversals?.length" content-position="left">冲正记录</el-divider>
        <el-table v-if="currentPayment?.reversals?.length" :data="currentPayment.reversals" size="small">
          <el-table-column label="金额" width="140">
            <template #default="{ row }">
              <span class="money-total">-¥{{ formatMoney(row.amount) }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="200" show-overflow-tooltip />
          <el-table-column label="时间" width="160">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <el-button @click="voucherDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { payment as paymentApi, agreement as agreementApi, attachment as attachmentApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'
import { useUserStore } from '../stores/user.js'

const projectStore = useProjectStore()
const userStore = useUserStore()

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

const loading = ref(false)
const filterStatus = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const agreements = ref([])
const summary = ref({
  totalAgreementAmount: 0,
  signedAgreementCount: 0,
  pendingAmount: 0,
  paidAmount: 0,
  netPaidAmount: 0,
  reversedAmount: 0,
  cancelledAmount: 0,
  occupiedAmount: 0,
  remainingAvailableAmount: 0,
  paymentCounts: {}
})

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const form = reactive({
  agreementId: '', amount: 0, method: '银行转账', applyDate: '', accountNo: '', bankName: '', accountName: '', remark: ''
})
const rules = {
  agreementId: [{ required: true, message: '请选择协议', trigger: 'change' }],
  amount: [{ required: true, message: '请输入金额', trigger: 'blur' }]
}

const currentPayment = ref(null)

// 冲正弹窗
const reverseDialogVisible = ref(false)
const reverseForm = reactive({ amount: 0, reason: '' })
const totalReversed = computed(() => {
  if (!currentPayment.value?.reversals) return 0
  return currentPayment.value.reversals.reduce((s, r) => s + Number(r.amount), 0)
})
const maxReversible = computed(() => {
  const original = Number(currentPayment.value?.amount || 0)
  return Math.max(0, original - totalReversed.value)
})

// 凭证
const voucherDialogVisible = ref(false)
const voucherLoading = ref(false)
const attachments = ref([])
const uploadUrl = computed(() => `${API_BASE_URL}/api/attachments/upload`)
const uploadHeaders = computed(() => ({ Authorization: `Bearer ${userStore.token}` }))
const uploadData = computed(() => ({
  projectId: projectStore.currentProject?.id,
  entityType: 'payment',
  entityId: currentPayment.value?.id
}))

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
    const [paymentRes, agreementRes, summaryRes] = await Promise.all([
      paymentApi.list({ projectId: projectStore.currentProject.id }),
      agreementApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000, status: 'signed' }),
      paymentApi.summary({ projectId: projectStore.currentProject.id })
    ])
    list.value = paymentRes.data.list
    total.value = paymentRes.data.pagination?.total || list.value.length
    agreements.value = agreementRes.data.list
    summary.value = summaryRes.data
  } catch (e) { ElMessage.error(e.message || '加载失败') }
  finally { loading.value = false }
}

const openDialog = () => {
  Object.assign(form, { agreementId: '', amount: 0, method: '银行转账', applyDate: '', accountNo: '', bankName: '', accountName: '', remark: '' })
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true
    await paymentApi.create({ ...form, projectId: projectStore.currentProject.id })
    ElMessage.success('创建成功')
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const handleVerify = async (row, approve) => {
  try {
    let comment = ''
    if (!approve) {
      const { value } = await ElMessageBox.prompt('请输入驳回意见', '复核驳回', {
        confirmButtonText: '确认驳回',
        cancelButtonText: '取消',
        inputPattern: /.+/,
        inputErrorMessage: '意见不能为空',
        type: 'warning'
      })
      comment = value
    } else {
      await ElMessageBox.confirm(`确认通过复核？通过后可由财务确认放款`, '通过复核', { type: 'info' })
    }
    await paymentApi.verify(row.id, { approve, comment })
    ElMessage.success(approve ? '复核通过' : '已驳回')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const handleConfirm = async (row) => {
  try {
    await ElMessageBox.confirm(`确定确认放款 ${row.voucherNo}？金额 ¥${formatMoney(row.amount)}`, '确认放款', { type: 'warning' })
    await paymentApi.confirm(row.id, { payDate: new Date().toISOString().slice(0, 10) })
    ElMessage.success('放款确认成功')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const handleCancel = async (row) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入撤销原因', '撤销放款', {
      confirmButtonText: '确认撤销',
      cancelButtonText: '取消',
      inputPattern: /.+/,
      inputErrorMessage: '撤销原因不能为空',
      type: 'warning'
    })
    await paymentApi.cancel(row.id, { reason: value })
    ElMessage.success('放款撤销成功')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const openReverseDialog = async (row) => {
  await loadPaymentDetail(row.id)
  reverseForm.amount = 0
  reverseForm.reason = ''
  reverseDialogVisible.value = true
}

const handleReverse = async () => {
  if (!reverseForm.amount || reverseForm.amount <= 0) { ElMessage.warning('请输入冲正金额'); return }
  if (!reverseForm.reason) { ElMessage.warning('请填写冲正原因'); return }
  submitting.value = true
  try {
    await paymentApi.reverse(currentPayment.value.id, { amount: reverseForm.amount, reason: reverseForm.reason })
    ElMessage.success('冲正成功')
    reverseDialogVisible.value = false
    await loadData()
  } catch (e) {
    if (e.message) ElMessage.error(e.message)
  } finally { submitting.value = false }
}

const openVoucherDialog = async (row) => {
  currentPayment.value = row
  voucherLoading.value = true
  voucherDialogVisible.value = true
  await loadPaymentDetail(row.id)
  voucherLoading.value = false
}

const loadPaymentDetail = async (id) => {
  try {
    const res = await paymentApi.get(id)
    currentPayment.value = res.data
    attachments.value = res.data.attachments || []
  } catch (e) { ElMessage.error(e.message || '加载失败') }
}

const beforeUpload = (file) => {
  const maxSize = 50 * 1024 * 1024
  if (file.size > maxSize) {
    ElMessage.error('文件大小不能超过 50MB')
    return false
  }
}

const handleUploadSuccess = () => {
  ElMessage.success('凭证上传成功')
  loadPaymentDetail(currentPayment.value.id)
}

const handleUploadError = (err) => {
  const msg = err?.message || '上传失败'
  ElMessage.error(msg)
}

const downloadAttachment = (row) => {
  const url = `${API_BASE_URL}/api/attachments/${row.id}/download`
  const token = userStore.token
  fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    .then(r => r.blob())
    .then(blob => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = row.originalName
      a.click()
      URL.revokeObjectURL(a.href)
    })
}

const deleteAttachment = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除凭证"${row.originalName}"？`, '提示', { type: 'warning' })
    await attachmentApi.delete(row.id)
    ElMessage.success('已删除')
    await loadPaymentDetail(currentPayment.value.id)
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定删除此放款记录？', '提示', { type: 'warning' })
    await paymentApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (e) {
    if (e === 'cancel') return
    if (e.message) ElMessage.error(e.message)
  }
}

const statusText = (status) => ({ pending: '待复核', verifying: '待放款', paid: '已放款', cancelled: '已撤销', rejected: '已驳回' }[status] || status)
const statusType = (status) => ({ pending: 'warning', verifying: 'primary', paid: 'success', cancelled: 'info', rejected: 'danger' }[status] || 'info')
const formatCurrency = (value) => `¥${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const formatMoney = (v) => v == null ? '0.00' : Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const formatDate = (t) => t ? new Date(t).toLocaleDateString('zh-CN') : ''
const formatTime = (t) => t ? new Date(t).toLocaleString('zh-CN') : ''
const formatSize = (bytes) => {
  if (!bytes) return '-'
  const k = 1024, sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 15px;
}
.summary-tile {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px 14px;
  min-width: 0;
  background: var(--el-fill-color-blank);
}
.summary-label,
.summary-tile small {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.4;
}
.summary-tile strong {
  display: block;
  margin: 5px 0;
  color: var(--el-text-color-primary);
  font-size: 18px;
  line-height: 1.2;
  word-break: break-all;
}
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
.lock-alert { margin-bottom: 16px; }
.money { color: #e6a23c; font-weight: 600; }
.money-total { color: #f56c6c; font-weight: 700; font-size: 16px; }
.voucher-upload { text-align: left; }
.upload-tip { color: #909399; font-size: 12px; margin-top: 6px; }
@media (max-width: 900px) {
  .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 520px) {
  .summary-grid { grid-template-columns: 1fr; }
}
</style>
