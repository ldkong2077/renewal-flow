// API 客户端 - 封装所有后端请求
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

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
  exportPackage: async (projectItem) => {
    const token = localStorage.getItem('token')
    const resp = await fetch(`${API_BASE_URL}/api/projects/${projectItem.id}/export`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!resp.ok) throw new Error('导出失败')
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${projectItem.name || projectItem.code || '项目'}-项目交付包.xlsx`
    a.click()
    URL.revokeObjectURL(url)
  },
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
  sensitive: (id) => api.get(`/owners/${id}/sensitive`),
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
  delete: (id) => api.delete(`/agreements/${id}`),
  generateLineItems: (id) => api.post(`/agreements/${id}/generate-line-items`)
}

// 审批工作流相关 (Pro Edition)
export const workflow = {
  list: (params) => api.get('/workflows', { params }),
  create: (data) => api.post('/workflows', data),
  update: (id, data) => api.put(`/workflows/${id}`, data),
  delete: (id) => api.delete(`/workflows/${id}`),
  start: (id, data) => api.post(`/workflows/${id}/instances`, data),
  instances: (params) => api.get('/workflows/instances', { params }),
  myTasks: (params) => api.get('/workflows/tasks/my', { params }),
  action: (id, data) => api.put(`/workflows/tasks/${id}/action`, data)
}

// 放款相关 (Pro Edition)
// 以下 API 仅在专业版中可用，社区版后端不提供对应路由
export const payment = {
  list: (params) => api.get('/payments', { params }),
  summary: (params) => api.get('/payments/summary', { params }),
  get: (id) => api.get(`/payments/${id}`),
  create: (data) => api.post('/payments', data),
  verify: (id, data) => api.put(`/payments/${id}/verify`, data),
  confirm: (id, data) => api.put(`/payments/${id}/confirm`, data),
  cancel: (id, data) => api.put(`/payments/${id}/cancel`, data),
  reverse: (id, data) => api.post(`/payments/${id}/reverse`, data),
  delete: (id) => api.delete(`/payments/${id}`)
}

// 补偿标准相关 (Pro Edition)
export const compensation = {
  listItems: () => api.get('/compensation/items'),
  createItem: (data) => api.post('/compensation/items', data),
  updateItem: (id, data) => api.put(`/compensation/items/${id}`, data),
  deleteItem: (id) => api.delete(`/compensation/items/${id}`),
  listStandards: (params) => api.get('/compensation/standards', { params }),
  createStandard: (data) => api.post('/compensation/standards', data),
  updateStandard: (id, data) => api.put(`/compensation/standards/${id}`, data),
  deleteStandard: (id, params) => api.delete(`/compensation/standards/${id}`, { params })
}

// 租户相关
export const tenant = {
  get: (id) => api.get(`/tenants/${id}`),
  update: (id, data) => api.put(`/tenants/${id}`, data),
  updatePlan: (id, data) => api.put(`/tenants/${id}/plan`, data),
  projects: (id) => api.get(`/tenants/${id}/projects`),
  users: (id) => api.get(`/tenants/${id}/users`)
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
  list: (params) => api.get('/logs', { params }),
  exportLogs: async (params, projectItem) => {
    const token = localStorage.getItem('token')
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''))
    const resp = await fetch(`${API_BASE_URL}/api/logs/export?${query.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!resp.ok) throw new Error('导出失败')
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${projectItem?.name || projectItem?.code || '项目'}-操作日志.xlsx`
    a.click()
    URL.revokeObjectURL(url)
  }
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

// 地图标注相关
export const annotation = {
  list: (params) => api.get('/annotations', { params }),
  create: (data) => api.post('/annotations', data),
  update: (id, data) => api.put(`/annotations/${id}`, data),
  delete: (id) => api.delete(`/annotations/${id}`)
}

export default api
