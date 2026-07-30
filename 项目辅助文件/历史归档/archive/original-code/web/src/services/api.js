// API 客户端 - 封装所有后端请求
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

// 创建 axios 实例
const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// 请求拦截器 - 自动添加 Token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 响应拦截器 - 统一错误处理
api.interceptors.response.use(
  (response) => {
    const res = response.data
    if (res.code !== 0) {
      // 业务错误
      console.error('API Error:', res.message)
      return Promise.reject(new Error(res.message || '请求失败'))
    }
    return res
  },
  (error) => {
    // HTTP 错误
    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        // 未登录或 Token 过期
        localStorage.removeItem('token')
        window.location.href = '/login'
      }
      return Promise.reject(new Error(data.message || `请求失败 (${status})`))
    }
    return Promise.reject(error)
  }
)

// 认证相关
export const auth = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  logout: () => api.post('/auth/logout'),
  getCurrentUser: () => api.get('/auth/me'),
  changePassword: (data) => api.put('/auth/password', data)
}

// 项目相关
export const project = {
  list: (params) => api.get('/projects', { params }),
  get: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects', data),
  update: (id, data) => api.put(`/projects/${id}`, data),
  delete: (id) => api.delete(`/projects/${id}`),
  stats: (id) => api.get(`/projects/${id}/stats`),
  addMember: (id, data) => api.post(`/projects/${id}/members`, data),
  removeMember: (id, userId) => api.delete(`/projects/${id}/members/${userId}`)
}

// 物业相关
export const property = {
  list: (params) => api.get('/properties', { params }),
  get: (id) => api.get(`/properties/${id}`),
  create: (data) => api.post('/properties', data),
  update: (id, data) => api.put(`/properties/${id}`, data),
  delete: (id) => api.delete(`/properties/${id}`),
  bulkImport: (properties) => api.post('/properties/bulk', { properties }),
  parseExcel: (formData) => api.post('/properties/parse-excel', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  downloadTemplate: async (projectId) => {
    const token = localStorage.getItem('token')
    const resp = await fetch(`${API_BASE_URL}/api/properties/template/download?projectId=${projectId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!resp.ok) throw new Error('下载失败')
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '物业导入模板.xlsx'
    a.click()
    URL.revokeObjectURL(url)
  }
}

// 业主相关
export const owner = {
  list: (params) => api.get('/owners', { params }),
  get: (id) => api.get(`/owners/${id}`),
  create: (data) => api.post('/owners', data),
  update: (id, data) => api.put(`/owners/${id}`, data),
  delete: (id) => api.delete(`/owners/${id}`)
}

// 协议相关
export const agreement = {
  list: (params) => api.get('/agreements', { params }),
  get: (id) => api.get(`/agreements/${id}`),
  create: (data) => api.post('/agreements', data),
  update: (id, data) => api.put(`/agreements/${id}`, data),
  sign: (id, data) => api.put(`/agreements/${id}/sign`, data),
  delete: (id) => api.delete(`/agreements/${id}`)
}

// 放款相关 (Pro Edition)
// 以下 API 仅在专业版中可用，社区版后端不提供对应路由
export const payment = {
  list: (params) => api.get('/payments', { params }),
  create: (data) => api.post('/payments', data),
  confirm: (id, data) => api.put(`/payments/${id}/confirm`, data),
  delete: (id) => api.delete(`/payments/${id}`)
}

// 测绘相关
export const survey = {
  list: (params) => api.get('/surveys', { params }),
  create: (data) => api.post('/surveys', data),
  update: (id, data) => api.put(`/surveys/${id}`, data)
}

// 谈判相关
export const negotiation = {
  list: (params) => api.get('/negotiations', { params }),
  create: (data) => api.post('/negotiations', data)
}

// 通知相关
export const notification = {
  list: (params) => api.get('/notifications', { params }),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  delete: (id) => api.delete(`/notifications/${id}`)
}

// 日志相关
export const log = {
  list: (params) => api.get('/logs', { params })
}

// 用户相关
export const user = {
  list: () => api.get('/users')
}

// 附件相关
export const attachment = {
  list: (params) => api.get('/attachments', { params }),
  upload: (data) => api.post('/attachments/upload', data, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  uploadMultiple: (data) => api.post('/attachments/upload-multiple', data, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  get: (id) => api.get(`/attachments/${id}`),
  delete: (id) => api.delete(`/attachments/${id}`),
  batchDelete: (ids) => api.post('/attachments/batch-delete', { ids })
}

export default api