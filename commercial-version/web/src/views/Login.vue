<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <h2>拆迁管理云端版</h2>
        <p>城市更新项目管理平台</p>
      </div>

      <el-form :model="form" :rules="rules" ref="formRef" @submit.prevent="handleLogin">
        <el-form-item prop="email">
          <el-input
            v-model="form.email"
            placeholder="请输入邮箱"
            size="large"
            :prefix-icon="Message"
          />
        </el-form-item>

        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            size="large"
            :prefix-icon="Lock"
            show-password
            @keyup.enter="handleLogin"
          />
        </el-form-item>

        <el-form-item>
          <el-button
            type="primary"
            size="large"
            style="width: 100%"
            :loading="userStore.loading"
            @click="handleLogin"
          >
            登 录
          </el-button>
        </el-form-item>
      </el-form>

      <div class="login-footer" v-if="allowRegister">
        <el-link type="primary" @click="showRegister = true">没有账号？立即注册</el-link>
      </div>
    </div>

    <!-- 注册对话框 -->
    <el-dialog v-model="showRegister" title="注册账号" width="450px">
      <el-form :model="registerForm" :rules="registerRules" ref="registerFormRef" label-width="100px">
        <el-form-item label="公司名称" prop="tenantName">
          <el-input v-model="registerForm.tenantName" placeholder="请输入公司/组织名称" />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="registerForm.name" placeholder="请输入您的姓名" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="registerForm.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="registerForm.password" type="password" placeholder="至少8位，含大小写字母和数字" show-password />
        </el-form-item>
        <el-form-item label="邀请码">
          <el-input v-model="registerForm.inviteCode" placeholder="如已启用邀请码，请填写" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showRegister = false">取消</el-button>
        <el-button type="primary" :loading="userStore.loading" @click="handleRegister">注册</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Message, Lock } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user.js'

const router = useRouter()
const userStore = useUserStore()

const formRef = ref(null)
const registerFormRef = ref(null)
const showRegister = ref(false)
const allowRegister = ref(import.meta.env.VITE_ALLOW_PUBLIC_REGISTER !== 'false')

const form = reactive({
  email: '',
  password: ''
})

const registerForm = reactive({
  tenantName: '',
  name: '',
  email: '',
  password: '',
  inviteCode: ''
})

const rules = {
  email: [{ required: true, message: '请输入邮箱', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const registerRules = {
  tenantName: [{ required: true, message: '请输入公司名称', trigger: 'blur' }],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '请输入有效的邮箱', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 8, message: '密码至少8位', trigger: 'blur' },
    {
      pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/,
      message: '密码需包含大写字母、小写字母和数字',
      trigger: 'blur'
    }
  ]
}

const handleLogin = async () => {
  try {
    await formRef.value.validate()
    await userStore.login(form.email, form.password)
    ElMessage.success('登录成功')
    router.push(userStore.mustChangePassword ? '/settings?tab=account&forcePassword=1' : '/')
  } catch (error) {
    if (error.message) {
      ElMessage.error(error.message)
    }
  }
}

const handleRegister = async () => {
  try {
    await registerFormRef.value.validate()
    await userStore.register(registerForm)
    ElMessage.success('注册成功')
    showRegister.value = false
    router.push('/')
  } catch (error) {
    if (error.message) {
      ElMessage.error(error.message)
    }
  }
}
</script>

<style scoped>
.login-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.login-card {
  width: 400px;
  padding: 40px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.login-header {
  text-align: center;
  margin-bottom: 30px;
}

.login-header h2 {
  margin: 0 0 8px;
  color: #303133;
}

.login-header p {
  margin: 0;
  color: #909399;
  font-size: 14px;
}

.login-footer {
  text-align: center;
  margin-top: 20px;
}
</style>
