<template>
  <div class="properties">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>物业管理</span>
          <div class="header-actions">
            <el-button type="primary" @click="openDialog()">
              <el-icon><Plus /></el-icon> 新增物业
            </el-button>
            <el-button @click="showImportDialog = true">
              <el-icon><Upload /></el-icon> 导入Excel
            </el-button>
          </div>
        </div>
      </template>

      <div class="search-bar">
        <el-input v-model="search" placeholder="搜索物业名称/地址" clearable style="width: 200px" />
        <el-select v-model="filterStatus" placeholder="状态筛选" clearable style="width: 120px">
          <el-option label="未签约" value="unsigned" />
          <el-option label="谈判中" value="negotiating" />
          <el-option label="已签约" value="signed" />
          <el-option label="已拆迁" value="demolished" />
        </el-select>
        <el-select v-model="filterUsage" placeholder="用途筛选" clearable style="width: 120px">
          <el-option label="住宅" value="住宅" />
          <el-option label="商业" value="商业" />
          <el-option label="工业" value="工业" />
        </el-select>
      </div>

      <el-table :data="pagedData" v-loading="loading" @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="50" />
        <el-table-column prop="name" label="物业名称" min-width="150" />
        <el-table-column prop="address" label="地址" min-width="200" show-overflow-tooltip />
        <el-table-column prop="area" label="建筑面积(㎡)" width="120" align="right">
          <template #default="{ row }">{{ row.area?.toFixed(2) }}</template>
        </el-table-column>
        <el-table-column prop="structureType" label="结构类型" width="100" />
        <el-table-column prop="usageType" label="用途" width="80" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
        />
      </div>
    </el-card>

    <!-- 新增/编辑对话框 -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑物业' : '新增物业'" width="600px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="物业名称" prop="name">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="地址" prop="address">
          <el-input v-model="form.address" />
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="建筑面积(㎡)" prop="area">
              <el-input-number v-model="form.area" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="占地面积(㎡)">
              <el-input-number v-model="form.landArea" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="楼层">
              <el-input-number v-model="form.floors" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结构类型">
              <el-select v-model="form.structureType" style="width: 100%">
                <el-option label="砖混" value="砖混" />
                <el-option label="框架" value="框架" />
                <el-option label="钢结构" value="钢结构" />
                <el-option label="砖木" value="砖木" />
                <el-option label="简易" value="简易" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="用途">
              <el-select v-model="form.usageType" style="width: 100%">
                <el-option label="住宅" value="住宅" />
                <el-option label="商业" value="商业" />
                <el-option label="工业" value="工业" />
                <el-option label="办公" value="办公" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%">
                <el-option label="未签约" value="unsigned" />
                <el-option label="谈判中" value="negotiating" />
                <el-option label="已签约" value="signed" />
                <el-option label="已拆迁" value="demolished" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>

    <!-- 导入对话框 -->
    <el-dialog v-model="showImportDialog" title="导入物业数据" width="500px">
      <el-alert title="请按照模板格式准备Excel文件" type="info" :closable="false" style="margin-bottom: 15px" />
      <el-button @click="downloadTemplate" style="margin-bottom: 15px">下载导入模板</el-button>
      <el-upload drag :auto-upload="false" :on-change="handleFileChange" :limit="1" accept=".xlsx,.xls">
        <el-icon :size="40"><UploadFilled /></el-icon>
        <div>将Excel文件拖到此处，或点击上传</div>
      </el-upload>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Upload, UploadFilled } from '@element-plus/icons-vue'
import { property as propertyApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const search = ref('')
const filterStatus = ref('')
const filterUsage = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const selectedIds = ref([])

const dialogVisible = ref(false)
const showImportDialog = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const form = reactive({
  name: '', address: '', area: 0, landArea: 0, floors: 0,
  structureType: '', usageType: '', status: 'unsigned', remark: ''
})

const rules = {
  name: [{ required: true, message: '请输入物业名称', trigger: 'blur' }],
  address: [{ required: true, message: '请输入地址', trigger: 'blur' }]
}

const filteredData = computed(() => {
  let result = list.value
  if (search.value) {
    const s = search.value.toLowerCase()
    result = result.filter(p =>
      p.name.toLowerCase().includes(s) || (p.address || '').toLowerCase().includes(s)
    )
  }
  if (filterStatus.value) result = result.filter(p => p.status === filterStatus.value)
  if (filterUsage.value) result = result.filter(p => p.usageType === filterUsage.value)
  return result
})

const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredData.value.slice(start, start + pageSize.value)
})

watch(filteredData, (val) => {
  total.value = val.length
})

const loadData = async () => {
  if (!projectStore.currentProject) return

  loading.value = true
  try {
    const res = await propertyApi.list({
      projectId: projectStore.currentProject.id,
      page: 1,
      pageSize: 1000
    })
    list.value = res.data.list
    total.value = res.data.pagination.total
  } catch {
    ElMessage.error('加载数据失败')
  } finally {
    loading.value = false
  }
}

const openDialog = (row) => {
  if (row) {
    isEdit.value = true
    Object.assign(form, row)
  } else {
    isEdit.value = false
    Object.assign(form, {
      id: undefined, name: '', address: '', area: 0, landArea: 0, floors: 0,
      structureType: '', usageType: '', status: 'unsigned', remark: ''
    })
  }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true

    const data = { ...form, projectId: projectStore.currentProject.id }

    if (isEdit.value) {
      await propertyApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await propertyApi.create(data)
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
    await propertyApi.delete(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (error) {
    if (error.message) ElMessage.error(error.message)
  }
}

const handleSelectionChange = (rows) => {
  selectedIds.value = rows.map(r => r.id)
}

const handleFileChange = async (file) => {
  try {
    const formData = new FormData()
    formData.append('file', file.raw)
    formData.append('projectId', projectStore.currentProject.id)

    const res = await propertyApi.parseExcel(formData)
    const properties = res.data.properties

    await propertyApi.bulkImport(properties)
    ElMessage.success(`成功导入 ${properties.length} 条数据`)
    showImportDialog.value = false
    await loadData()
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '导入失败')
  }
}

const downloadTemplate = () => {
  propertyApi.downloadTemplate(projectStore.currentProject.id)
}

const statusText = (status) => {
  const map = { unsigned: '未签约', negotiating: '谈判中', signed: '已签约', demolished: '已拆迁' }
  return map[status] || status
}

const statusType = (status) => {
  const map = { unsigned: 'info', negotiating: 'warning', signed: 'success', demolished: '' }
  return map[status] || 'info'
}

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.search-bar {
  display: flex;
  gap: 10px;
  margin-bottom: 15px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 15px;
}
</style>