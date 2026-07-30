<template>
  <div class="projects">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>项目管理</span>
          <el-button type="primary" @click="openDialog()">
            <el-icon><Plus /></el-icon> 新建项目
          </el-button>
        </div>
      </template>

      <div class="search-bar">
        <el-input v-model="search" placeholder="搜索项目名称" clearable style="width: 200px" />
        <el-select v-model="filterStatus" placeholder="状态筛选" clearable style="width: 120px">
          <el-option label="规划中" value="planning" />
          <el-option label="进行中" value="ongoing" />
          <el-option label="已完成" value="completed" />
        </el-select>
      </div>

      <el-table :data="filteredProjects" v-loading="projectStore.loading" @row-click="goToProject">
        <el-table-column prop="name" label="项目名称" min-width="150">
          <template #default="{ row }">
            <el-link type="primary" :underline="false">{{ row.name }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="code" label="项目编码" width="120" />
        <el-table-column prop="type" label="类型" width="100" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="owner" label="负责人" width="100">
          <template #default="{ row }">{{ row.owner?.name }}</template>
        </el-table-column>
        <el-table-column prop="propertyCount" label="物业数" width="80" align="center" />
        <el-table-column prop="agreementCount" label="协议数" width="80" align="center" />
        <el-table-column prop="memberCount" label="成员数" width="80" align="center" />
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <el-button link type="success" @click.stop="handleExport(row)">
              <el-icon><Download /></el-icon> 导出
            </el-button>
            <el-button link type="primary" @click.stop="openDialog(row)">编辑</el-button>
            <el-button link type="danger" @click.stop="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 创建/编辑对话框 -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑项目' : '新建项目'" width="500px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="项目名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入项目名称" />
        </el-form-item>
        <el-form-item label="项目编码" prop="code">
          <el-input v-model="form.code" placeholder="请输入项目编码" />
        </el-form-item>
        <el-form-item label="项目类型" prop="type">
          <el-select v-model="form.type" style="width: 100%">
            <el-option label="城市更新" value="城市更新" />
            <el-option label="土地整备" value="土地整备" />
            <el-option label="利益统筹" value="利益统筹" />
          </el-select>
        </el-form-item>
        <el-form-item label="项目区域">
          <el-input v-model="form.area" placeholder="如：深圳市南山区" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="规划中" value="planning" />
            <el-option label="进行中" value="ongoing" />
            <el-option label="已完成" value="completed" />
          </el-select>
        </el-form-item>
        <el-form-item label="项目描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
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
import { ref, computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download, Plus } from '@element-plus/icons-vue'
import { useProjectStore } from '../stores/project.js'
import { project as projectApi } from '../services/api.js'

const router = useRouter()
const projectStore = useProjectStore()

const search = ref('')
const filterStatus = ref('')
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref(null)

const form = reactive({
  name: '',
  code: '',
  type: '城市更新',
  status: 'planning',
  area: '',
  description: ''
})

const rules = {
  name: [{ required: true, message: '请输入项目名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入项目编码', trigger: 'blur' }],
  type: [{ required: true, message: '请选择项目类型', trigger: 'change' }]
}

const filteredProjects = computed(() => {
  let result = projectStore.projects
  if (search.value) {
    result = result.filter(p => p.name.includes(search.value) || p.code.includes(search.value))
  }
  if (filterStatus.value) {
    result = result.filter(p => p.status === filterStatus.value)
  }
  return result
})

const openDialog = (row) => {
  if (row) {
    isEdit.value = true
    Object.assign(form, {
      id: row.id,
      name: row.name,
      code: row.code,
      type: row.type,
      status: row.status,
      area: row.area || '',
      description: row.description || ''
    })
  } else {
    isEdit.value = false
    Object.assign(form, {
      id: undefined,
      name: '',
      code: '',
      type: '城市更新',
      status: 'planning',
      area: '',
      description: ''
    })
  }
  dialogVisible.value = true
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    submitting.value = true

    if (isEdit.value) {
      await projectStore.updateProject(form.id, form)
      ElMessage.success('更新成功')
    } else {
      await projectStore.createProject(form)
      ElMessage.success('创建成功')
    }

    dialogVisible.value = false
    await projectStore.fetchProjects()
  } catch (error) {
    if (error.message) {
      ElMessage.error(error.message)
    }
  } finally {
    submitting.value = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除项目"${row.name}"吗？`, '提示', { type: 'warning' })
    await projectStore.deleteProject(row.id)
    ElMessage.success('删除成功')
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败')
    }
  }
}

const handleExport = async (row) => {
  try {
    await projectApi.exportPackage(row)
    ElMessage.success('交付包已开始下载')
  } catch (error) {
    ElMessage.error(error.message || '导出失败')
  }
}

const goToProject = (row) => {
  projectStore.setCurrentProject(row)
  router.push('/properties')
}

const statusText = (status) => {
  const map = {
    planning: '规划中',
    ongoing: '进行中',
    completed: '已完成',
    archived: '已归档'
  }
  return map[status] || status
}

const statusType = (status) => {
  const map = {
    planning: 'info',
    ongoing: 'warning',
    completed: 'success',
    archived: 'info'
  }
  return map[status] || 'info'
}
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.search-bar {
  display: flex;
  gap: 10px;
  margin-bottom: 15px;
}
</style>
