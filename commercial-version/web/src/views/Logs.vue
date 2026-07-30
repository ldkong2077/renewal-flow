<template>
  <div class="logs">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>操作日志</span>
          <el-button type="primary" :loading="exporting" @click="handleExport">
            <el-icon><Download /></el-icon> 导出日志
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-select v-model="filterModule" placeholder="模块筛选" clearable style="width: 120px">
          <el-option label="物业" value="property" />
          <el-option label="业主" value="owner" />
          <el-option label="协议" value="agreement" />
          <el-option label="项目" value="project" />
          <el-option label="放款" value="payment" />
        </el-select>
        <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" style="width: 240px" />
      </div>

      <el-table :data="pagedData" v-loading="loading" max-height="600">
        <el-table-column prop="createdAt" label="时间" width="160">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column prop="user" label="操作人" width="100">
          <template #default="{ row }">{{ row.user?.name }}</template>
        </el-table-column>
        <el-table-column prop="module" label="模块" width="100" />
        <el-table-column prop="action" label="操作" width="100" />
        <el-table-column prop="detail" label="详情" show-overflow-tooltip />
      </el-table>

      <div class="pagination">
        <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[20, 50, 100]" :total="total" layout="total, sizes, prev, pager, next" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import { log as logApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const exporting = ref(false)
const filterModule = ref('')
const dateRange = ref([])
const currentPage = ref(1)
const pageSize = ref(50)
const total = ref(0)
const list = ref([])

const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return list.value.slice(start, start + pageSize.value)
})

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const params = buildQueryParams()
    const res = await logApi.list(params)
    list.value = res.data.list
    total.value = res.data.pagination?.total || list.value.length
  } catch (e) {
    console.error('加载失败', e)
  } finally {
    loading.value = false
  }
}

const buildQueryParams = () => {
  const params = { projectId: projectStore.currentProject?.id }
  if (filterModule.value) params.module = filterModule.value
  if (dateRange.value?.length === 2) {
    params.startDate = dateRange.value[0]
    params.endDate = dateRange.value[1]
  }
  return params
}

const handleExport = async () => {
  if (!projectStore.currentProject) return
  exporting.value = true
  try {
    await logApi.exportLogs(buildQueryParams(), projectStore.currentProject)
    ElMessage.success('导出成功')
  } catch (error) {
    ElMessage.error(error.message || '导出失败')
  } finally {
    exporting.value = false
  }
}

const formatTime = (time) => {
  if (!time) return ''
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

watch([filterModule, dateRange], () => { currentPage.value = 1; loadData() })
watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
.search-bar { display: flex; gap: 10px; margin-bottom: 15px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>
