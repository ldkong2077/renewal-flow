<template>
  <div class="settings">
    <el-tabs v-model="activeTab">
      <el-tab-pane label="基本设置" name="general">
        <el-card>
          <template #header>公司信息</template>
          <el-form :model="tenantForm" :rules="tenantRules" ref="tenantFormRef" label-width="100px">
            <el-form-item label="公司名称" prop="name">
              <el-input v-model="tenantForm.name" maxlength="100" show-word-limit />
            </el-form-item>
            <el-form-item label="联系邮箱" prop="contactEmail">
              <el-input v-model="tenantForm.contactEmail" placeholder="选填" maxlength="100" />
            </el-form-item>
            <el-form-item label="联系电话" prop="contactPhone">
              <el-input v-model="tenantForm.contactPhone" placeholder="选填" maxlength="20" />
            </el-form-item>
            <el-form-item label="套餐">
              <el-tag>{{ tenantPlanText }}</el-tag>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="savingTenant" @click="saveTenantInfo">保存</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="账号设置" name="account">
        <el-card>
          <template #header>修改密码</template>
          <el-alert
            v-if="userStore.mustChangePassword"
            title="当前账号需要先修改默认密码，完成后才能继续使用系统。"
            type="warning"
            show-icon
            :closable="false"
            class="password-alert"
          />
          <el-form :model="passwordForm" label-width="100px">
            <el-form-item label="旧密码">
              <el-input v-model="passwordForm.oldPassword" type="password" show-password />
            </el-form-item>
            <el-form-item label="新密码">
              <el-input v-model="passwordForm.newPassword" type="password" placeholder="至少8位，含大小写字母和数字" show-password />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="changingPassword" @click="changePassword">修改密码</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="成员管理" name="members">
        <el-card>
          <template #header>
            <span>项目成员</span>
            <span v-if="projectStore.currentProject" style="margin-left: 10px; color: #909399; font-size: 12px;">
              当前项目：{{ projectStore.currentProject.name }}
            </span>
          </template>
          <el-table v-if="projectStore.currentProject" :data="members" v-loading="loading">
            <el-table-column prop="user.name" label="姓名" />
            <el-table-column prop="user.email" label="邮箱" />
            <el-table-column prop="role" label="角色" width="100">
              <template #default="{ row }">{{ roleText(row.role) }}</template>
            </el-table-column>
            <el-table-column prop="joinedAt" label="加入时间" width="160">
              <template #default="{ row }">{{ formatTime(row.joinedAt) }}</template>
            </el-table-column>
          </el-table>
          <el-empty v-else description="请先在顶部选择项目，才能查看该项目成员" />
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="关于" name="about">
        <el-card>
          <el-descriptions title="系统信息" :column="1" border>
            <el-descriptions-item label="系统名称">拆迁管理云端版</el-descriptions-item>
            <el-descriptions-item label="版本">v1.0.0</el-descriptions-item>
            <el-descriptions-item label="技术栈">Vue 3 + Node.js + PostgreSQL</el-descriptions-item>
            <el-descriptions-item label="开发商">专有软件</el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '../stores/user.js'
import { useProjectStore } from '../stores/project.js'
import { project as projectApi } from '../services/api.js'

const userStore = useUserStore()
const projectStore = useProjectStore()
const route = useRoute()
const router = useRouter()

const activeTab = ref(route.query.tab || 'general')
const loading = ref(false)
const changingPassword = ref(false)
const savingTenant = ref(false)
const members = ref([])
const tenantFormRef = ref(null)

const tenantForm = reactive({ name: '', contactEmail: '', contactPhone: '' })
const passwordForm = reactive({ oldPassword: '', newPassword: '' })

const tenantRules = {
  name: [
    { required: true, message: '请输入公司名称', trigger: 'blur' },
    { max: 100, message: '公司名称不能超过100字', trigger: 'blur' }
  ],
  contactEmail: [
    { type: 'email', message: '请输入有效的邮箱', trigger: 'blur' }
  ],
  contactPhone: [
    { max: 20, message: '联系电话不能超过20字', trigger: 'blur' }
  ]
}

const tenantPlanText = computed(() => ({
  basic: '基础版', pro: '专业版', enterprise: '企业版'
}[userStore.tenantPlan] || '基础版'))

onMounted(async () => {
  // 拉取最新租户信息，回显 contactEmail/contactPhone
  try {
    await userStore.refreshTenant()
  } catch (e) {
    console.warn(e)
  }
  tenantForm.name = userStore.tenantInfo?.name || ''
  tenantForm.contactEmail = userStore.tenantInfo?.contactEmail || ''
  tenantForm.contactPhone = userStore.tenantInfo?.contactPhone || ''
  if (projectStore.currentProject) {
    loadMembers()
  }
})

const loadMembers = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const res = await projectApi.get(projectStore.currentProject.id)
    members.value = res.data?.members || []
  } catch (e) {
    ElMessage.error(e.message || '加载成员失败')
  } finally {
    loading.value = false
  }
}

const saveTenantInfo = async () => {
  try {
    await tenantFormRef.value.validate()
  } catch {
    return
  }
  savingTenant.value = true
  try {
    await userStore.updateTenantInfo({
      name: tenantForm.name,
      contactEmail: tenantForm.contactEmail || null,
      contactPhone: tenantForm.contactPhone || null
    })
    ElMessage.success('保存成功')
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    savingTenant.value = false
  }
}

const changePassword = async () => {
  if (!passwordForm.oldPassword || !passwordForm.newPassword) {
    ElMessage.warning('请填写完整')
    return
  }
  if (passwordForm.newPassword.length < 8 || !/[A-Z]/.test(passwordForm.newPassword) || !/[a-z]/.test(passwordForm.newPassword) || !/[0-9]/.test(passwordForm.newPassword)) {
    ElMessage.warning('新密码至少8位，且需包含大写字母、小写字母和数字')
    return
  }
  changingPassword.value = true
  try {
    await userStore.changePassword(passwordForm)
    ElMessage.success('密码修改成功')
    passwordForm.oldPassword = ''
    passwordForm.newPassword = ''
    if (route.query.forcePassword) {
      router.replace('/')
    }
  } catch (error) {
    ElMessage.error(error.message || '密码修改失败')
  } finally {
    changingPassword.value = false
  }
}

const roleText = (role) => ({ owner: '负责人', manager: '管理员', finance: '财务', member: '成员', viewer: '查看者' }[role] || role)

const formatTime = (time) => {
  if (!time) return ''
  return new Date(time).toLocaleString('zh-CN')
}
</script>

<style scoped>
.settings { animation: fadeIn 0.3s; }
.password-alert { margin-bottom: 16px; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
</style>
