<template>
  <div class="negotiations">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>谈判记录</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新增记录
          </el-button>
        </div>
      </template>

      <el-table :data="pagedData" v-loading="loading">
        <el-table-column prop="date" label="谈判日期" width="120" />
        <el-table-column prop="owner" label="业主" width="100">
          <template #default="{ row }">{{ row.owner?.name }}</template>
        </el-table-column>
        <el-table-column prop="content" label="谈判内容" show-overflow-tooltip />
        <el-table-column prop="result" label="结果" width="100">
          <template #default="{ row }">
            <el-tag :type="resultType(row.result)" size="small">{{ row.result }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="nextStep" label="下一步" show-overflow-tooltip />
        <el-table-column prop="nextDate" label="下次跟进" width="120" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 20, 50]" :total="total" layout="total, sizes, prev, pager, next" />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑记录' : '新增记录'" width="600px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="业主">
          <el-select v-model="form.ownerId" style="width: 100%">
            <el-option v-for="o in owners" :key="o.id" :label="o.name" :value="o.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="谈判日期">
          <el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="谈判内容">
          <el-input v-model="form.content" type="textarea" :rows="4" />
        </el-form-item>
        <el-form-item label="结果">
          <el-select v-model="form.result" style="width: 100%">
            <el-option label="达成一致" value="达成一致" />
            <el-option label="继续协商" value="继续协商" />
            <el-option label="未达成" value="未达成" />
          </el-select>
        </el-form-item>
        <el-form-item label="下一步">
          <el-input v-model="form.nextStep" />
        </el-form-item>
        <el-form-item label="下次跟进日期">
          <el-date-picker v-model="form.nextDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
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
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { negotiation as negotiationApi, owner as ownerApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()

const loading = ref(false)
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const owners = ref([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)

const form = reactive({ ownerId: '', date: '', content: '', result: '继续协商', nextStep: '', nextDate: '' })

const pagedData = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return list.value.slice(start, start + pageSize.value)
})

const loadData = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const [negRes, ownerRes] = await Promise.all([
      negotiationApi.list({ projectId: projectStore.currentProject.id }),
      ownerApi.list({ projectId: projectStore.currentProject.id })
    ])
    list.value = negRes.data.list
    total.value = negRes.data.pagination?.total || list.value.length
    owners.value = ownerRes.data.list
  } catch { ElMessage.error('加载失败') }
  finally { loading.value = false }
}

const openDialog = (row) => {
  if (row) { isEdit.value = true; Object.assign(form, row) }
  else { isEdit.value = false; Object.assign(form, { id: undefined, ownerId: '', date: '', content: '', result: '继续协商', nextStep: '', nextDate: '' }) }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    submitting.value = true
    await negotiationApi.create({ ...form, projectId: projectStore.currentProject.id })
    ElMessage.success('创建成功')
    dialogVisible.value = false
    await loadData()
  } catch (error) { if (error.message) ElMessage.error(error.message) }
  finally { submitting.value = false }
}

const resultType = (result) => ({ '达成一致': 'success', '继续协商': 'warning', '未达成': 'danger' }[result] || 'info')

watch(() => projectStore.currentProject, loadData, { immediate: true })
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; }
.pagination { display: flex; justify-content: flex-end; margin-top: 15px; }
</style>