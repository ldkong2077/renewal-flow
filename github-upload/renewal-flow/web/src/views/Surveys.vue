<template>
  <div class="surveys">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>测绘记录</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新增测绘
          </el-button>
        </div>
      </template>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="surveyNo" label="测绘编号" width="150" />
        <el-table-column prop="surveyType" label="测绘类型" width="100" />
        <el-table-column prop="property" label="物业" width="150">
          <template #default="{ row }">{{ row.property?.name }}</template>
        </el-table-column>
        <el-table-column prop="surveyDate" label="测绘日期" width="120" />
        <el-table-column prop="surveyor" label="测绘人员" width="100" />
        <el-table-column prop="result" label="结果" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 20, 50]" :total="total" layout="total, sizes, prev, pager, next" />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑测绘' : '新增测绘'" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="测绘编号">
          <el-input v-model="form.surveyNo" />
        </el-form-item>
        <el-form-item label="测绘类型">
          <el-select v-model="form.surveyType" style="width: 100%">
            <el-option label="初测" value="初测" />
            <el-option label="复测" value="复测" />
            <el-option label="竣工测量" value="竣工测量" />
          </el-select>
        </el-form-item>
        <el-form-item label="测绘日期">
          <el-date-picker v-model="form.surveyDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="测绘人员">
          <el-input v-model="form.surveyor" />
        </el-form-item>
        <el-form-item label="测绘结果">
          <el-input v-model="form.result" type="textarea" :rows="3" />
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
import { survey as surveyApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)

const form = reactive({ surveyNo: '', surveyType: '初测', surveyDate: '', surveyor: '', result: '' })

const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return list.value.slice(start, start + pageSize.value)
})

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const res = await surveyApi.list({ projectId: projectStore.currentProject.id })
    list.value = res.data.list
    total.value = res.data.pagination?.total || list.value.length
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const openDialog = (row) => {
  if (row) { isEdit.value = true; Object.assign(form, row) }
  else { isEdit.value = false; Object.assign(form, { id: undefined, surveyNo: '', surveyType: '初测', surveyDate: '', surveyor: '', result: '' }) }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    submitting.value = true
    const data = { ...form, projectId: projectStore.currentProject.id }
    if (isEdit.value) await surveyApi.update(form.id, data)
    else await surveyApi.create(data)
    ElMessage.success('操作成功')
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const handleDelete = async (_row) => {
  try {
    await ElMessageBox.confirm('确定删除吗？', '提示', { type: 'warning' })
    ElMessage.success('删除成功')
    await loadData()
  } catch {
    // 用户取消操作
  }
}

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>