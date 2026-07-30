// 用户状态管理
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { auth as authApi, tenant as tenantApi } from '../services/api.js'

export const useUserStore = defineStore('user', () => {
  // 状态
  const token = ref(localStorage.getItem('token') || '')
  const userInfo = ref(null)
  const tenantInfo = ref(null)
  const permissions = ref([])
  const loading = ref(false)

  // 计算属性
  const isLoggedIn = computed(() => !!token.value)
  const userName = computed(() => userInfo.value?.name || '')
  const tenantName = computed(() => tenantInfo.value?.name || '')
  const tenantPlan = computed(() => tenantInfo.value?.plan || 'basic')
  const mustChangePassword = computed(() => Boolean(userInfo.value?.mustChangePassword))

  // 方法
  const login = async (email, password) => {
    loading.value = true
    try {
      const res = await authApi.login({ email, password })
      token.value = res.data.token
      userInfo.value = res.data.user
      tenantInfo.value = res.data.tenant
      permissions.value = res.data.permissions || []

      localStorage.setItem('token', res.data.token)
      localStorage.setItem('user', JSON.stringify(res.data.user))
      localStorage.setItem('tenant', JSON.stringify(res.data.tenant))

      return true
    } finally {
      loading.value = false
    }
  }

  const register = async (data) => {
    loading.value = true
    try {
      const res = await authApi.register(data)
      token.value = res.data.token
      userInfo.value = res.data.user
      tenantInfo.value = res.data.tenant

      localStorage.setItem('token', res.data.token)
      localStorage.setItem('user', JSON.stringify(res.data.user))
      localStorage.setItem('tenant', JSON.stringify(res.data.tenant))

      return true
    } finally {
      loading.value = false
    }
  }

  const logout = async () => {
    try {
      await authApi.logout()
    } finally {
      clearAuth()
    }
  }

  const clearAuth = () => {
    token.value = ''
    userInfo.value = null
    tenantInfo.value = null
    permissions.value = []

    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('tenant')
  }

  const fetchCurrentUser = async () => {
    if (!token.value) return

    try {
      const res = await authApi.getCurrentUser()
      userInfo.value = res.data.user
      tenantInfo.value = res.data.tenant
      permissions.value = res.data.permissions || []
      localStorage.setItem('user', JSON.stringify(res.data.user))
      localStorage.setItem('tenant', JSON.stringify(res.data.tenant))
    } catch {
      clearAuth()
    }
  }

  const changePassword = async (data) => {
    await authApi.changePassword(data)
    if (userInfo.value) {
      userInfo.value = { ...userInfo.value, mustChangePassword: false }
      localStorage.setItem('user', JSON.stringify(userInfo.value))
    }
  }

  const hasPermission = (code) => {
    if (permissions.value.includes('*')) return true
    return permissions.value.includes(code)
  }

  const refreshTenant = async () => {
    if (!tenantInfo.value?.id) return
    const res = await tenantApi.get(tenantInfo.value.id)
    tenantInfo.value = { ...tenantInfo.value, ...res.data }
    localStorage.setItem('tenant', JSON.stringify(tenantInfo.value))
  }

  const updateTenantInfo = async (data) => {
    if (!tenantInfo.value?.id) throw new Error('租户信息缺失')
    const res = await tenantApi.update(tenantInfo.value.id, data)
    tenantInfo.value = { ...tenantInfo.value, ...res.data }
    localStorage.setItem('tenant', JSON.stringify(tenantInfo.value))
    return res.data
  }

  // 初始化 - 从 localStorage 恢复
  const init = () => {
    const savedUser = localStorage.getItem('user')
    const savedTenant = localStorage.getItem('tenant')

    if (savedUser) userInfo.value = JSON.parse(savedUser)
    if (savedTenant) tenantInfo.value = JSON.parse(savedTenant)
  }

  init()

  return {
    // 状态
    token,
    userInfo,
    tenantInfo,
    permissions,
    loading,

    // 计算属性
    isLoggedIn,
    userName,
    tenantName,
    tenantPlan,
    mustChangePassword,

    // 方法
    login,
    register,
    logout,
    fetchCurrentUser,
    changePassword,
    hasPermission,
    refreshTenant,
    updateTenantInfo,
    clearAuth
  }
})
