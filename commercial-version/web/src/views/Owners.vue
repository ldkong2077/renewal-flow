<template>
  <div class="owners">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>业主管理</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新增业主
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-input v-model="search" placeholder="搜索姓名/证件号/电话" clearable style="width: 200px" />
      </div>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="name" label="姓名" width="100" />
        <el-table-column prop="idType" label="证件类型" width="100" />
        <el-table-column prop="idNumber" label="证件号码" width="180" show-overflow-tooltip />
        <el-table-column prop="phone" label="联系电话" width="130" />
        <el-table-column prop="property" label="关联物业" min-width="150">
          <template #default="{ row }">{{ row.property?.name || '-' }}</template>
        </el-table-column>
        <el-table-column prop="bankName" label="收款银行" width="150" show-overflow-tooltip />
        <el-table-column prop="accountNo" label="银行账号" width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <el-button link type="warning" @click="handleReveal(row)">查看完整</el-button>
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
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

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑业主' : '新增业主'" width="700px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="姓名" prop="name">
              <el-input v-model="form.name" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证件类型">
              <el-select v-model="form.idType" style="width: 100%">
                <el-option label="身份证" value="身份证" />
                <el-option label="护照" value="护照" />
                <el-option label="营业执照" value="营业执照" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="证件号码">
              <el-input v-model="form.idNumber" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="联系电话" prop="phone">
              <el-input v-model="form.phone" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="地址">
          <el-input v-model="form.address" />
        </el-form-item>
        <el-divider content-position="left">收款信息</el-divider>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="收款银行">
              <el-input v-model="form.bankName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行账号">
              <el-input v-model="form.accountNo" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="账户名称">
          <el-input v-model="form.accountName" />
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

    <el-dialog v-model="sensitiveVisible" title="完整敏感信息" width="520px">
      <el-descriptions v-if="sensitiveOwner" :column="1" border>
        <el-descriptions-item label="业主姓名">{{ sensitiveOwner.name }}</el-descriptions-item>
        <el-descriptions-item label="证件号码">{{ sensitiveOwner.idNumber || '-' }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ sensitiveOwner.phone || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收款银行">{{ sensitiveOwner.bankName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="银行账号">{{ sensitiveOwner.accountNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="账户名称">{{ sensitiveOwner.accountName || '-' }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="sensitiveVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { owner as ownerApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const search = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const sensitiveVisible = ref(false)
const sensitiveOwner = ref(null)

const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const form = reactive({
  name: '', idType: '身份证', idNumber: '', phone: '', address: '',
  bankName: '', accountNo: '', accountName: '', remark: ''
})

const rules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  phone: [{ pattern: /^1[3-9]\d{9}$/, message: '请输入有效手机号', trigger: 'blur' }]
}

const filteredData = computed(() => {
  let result = list.value
  if (search.value) {
    const s = search.value.toLowerCase()
    result = result.filter(o =>
      o.name.toLowerCase().includes(s) ||
      (o.idNumber || '').toLowerCase().includes(s) ||
      (o.phone || '').includes(s)
    )
  }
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
    const res = await ownerApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 })
    list.value = res.data.list
    total.value = res.data.pagination.total
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const openDialog = (row) => {
  if (row) {
    isEdit.value = true
    Object.assign(form, { ...row, idNumber: '', phone: '', accountNo: '', accountName: '' })
    ElMessage.info('敏感字段默认脱敏，编辑时如需变更请重新填写')
  } else {
    isEdit.value = false
    Object.assign(form, { id: undefined, name: '', idType: '身份证', idNumber: '', phone: '', address: '', bankName: '', accountNo: '', accountName: '', remark: '' })
  }
  dialogVisible.value = true
}

const handleReveal = async (row) => {
  try {
    await ElMessageBox.confirm('查看完整证件号、手机号和银行账号会写入审计日志，确定继续吗？', '敏感信息查看', { type: 'warning' })
    const res = await ownerApi.sensitive(row.id)
    sensitiveOwner.value = res.data
    sensitiveVisible.value = true
  } catch (error) {
    if (error.message) ElMessage.error(error.message)
  }
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true
    const data = { ...form, projectId: projectStore.currentProject.id }
    if (isEdit.value) {
      const sensitiveKeys = ['idNumber', 'phone', 'accountNo', 'accountName']
      sensitiveKeys.forEach((key) => {
        if (!data[key]) delete data[key]
      })
    }
    if (isEdit.value) {
      await ownerApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await ownerApi.create(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const handleDelete = async (row) => {
  try {
    await ownerApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
}

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>
