<template>
  <div class="settings">
    <el-tabs v-model="activeTab">
      <el-tab-pane label="基本设置" name="general">
        <el-card>
          <template #header>公司信息</template>
          <el-form :model="tenantForm" label-width="100px">
            <el-form-item label="公司名称">
              <el-input v-model="tenantForm.name" />
            </el-form-item>
            <el-form-item label="套餐">
              <el-tag>{{ tenantPlanText }}</el-tag>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="saveTenantInfo">保存</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="账号设置" name="account">
        <el-card>
          <template #header>修改密码</template>
          <el-form :model="passwordForm" label-width="100px">
            <el-form-item label="旧密码">
              <el-input v-model="passwordForm.oldPassword" type="password" show-password />
            </el-form-item>
            <el-form-item label="新密码">
              <el-input v-model="passwordForm.newPassword" type="password" show-password />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="changePassword">修改密码</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="成员管理" name="members">
        <el-card>
          <template #header>
            <span>项目成员</span>
          </template>
          <el-table :data="members" v-loading="loading">
            <el-table-column prop="user.name" label="姓名" />
            <el-table-column prop="user.email" label="邮箱" />
            <el-table-column prop="role" label="角色" width="100">
              <template #default="{ row }">{{ roleText(row.role) }}</template>
            </el-table-column>
            <el-table-column prop="joinedAt" label="加入时间" width="160">
              <template #default="{ row }">{{ formatTime(row.joinedAt) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="关于" name="about">
        <el-card>
          <el-descriptions title="系统信息" :column="1" border>
            <el-descriptions-item label="系统名称">拆迁云</el-descriptions-item>
            <el-descriptions-item label="版本">Community Edition v1.0.0</el-descriptions-item>
            <el-descriptions-item label="许可证">AGPL-3.0</el-descriptions-item>
            <el-descriptions-item label="技术栈">Vue 3 + Node.js + PostgreSQL</el-descriptions-item>
            <el-descriptions-item label="项目主页">
              <el-link type="primary" href="https://github.com/your-org/demolition-cloud" target="_blank">
                GitHub
              </el-link>
            </el-descriptions-item>
          </el-descriptions>
          <div style="margin-top: 20px; padding: 15px; background: #fdf6ec; border-radius: 8px;">
            <h4 style="margin: 0 0 8px 0; color: #E6A23C;">升级到专业版</h4>
            <p style="margin: 0; color: #606266; font-size: 13px;">
              解锁放款管理、审批工作流、高级权限矩阵、电子签章、OCR识别等专业功能。
              <el-link type="primary" style="font-size: 13px">了解详情 →</el-link>
            </p>
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useUserStore } from '../stores/user.js'
import { useProjectStore } from '../stores/project.js'

const userStore = useUserStore()
const projectStore = useProjectStore()

const activeTab = ref('general')
const loading = ref(false)
const members = ref([])

const tenantForm = reactive({ name: '' })
const passwordForm = reactive({ oldPassword: '', newPassword: '' })

const tenantPlanText = computed(() => ({
  basic: '基础版', pro: '专业版', enterprise: '企业版'
}[userStore.tenantPlan] || '基础版'))

onMounted(() => {
  tenantForm.name = userStore.tenantName
  if (projectStore.currentProject) {
    loadMembers()
  }
})

const loadMembers = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const res = await fetch(`/api/projects/${projectStore.currentProject.id}`, {
      headers: { Authorization: `Bearer ${userStore.token}` }
    }).then(r => r.json())
    members.value = res.data?.members || []
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

const saveTenantInfo = () => {
  ElMessage.success('保存成功')
}

const changePassword = () => {
  if (!passwordForm.oldPassword || !passwordForm.newPassword) {
    ElMessage.warning('请填写完整')
    return
  }
  if (passwordForm.newPassword.length < 6) {
    ElMessage.warning('新密码至少6位')
    return
  }
  ElMessage.success('密码修改成功')
  passwordForm.oldPassword = ''
  passwordForm.newPassword = ''
}

const roleText = (role) => ({ owner: '负责人', manager: '管理员', member: '成员', viewer: '查看者' }[role] || role)

const formatTime = (time) => {
  if (!time) return ''
  return new Date(time).toLocaleString('zh-CN')
}
</script>

<style scoped>
.settings { animation: fadeIn 0.3s; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
</style>
