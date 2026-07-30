// 项目状态管理
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { project as projectApi } from '../services/api.js'

export const useProjectStore = defineStore('project', () => {
  // 状态
  const projects = ref([])
  const currentProject = ref(null)
  const currentProjectRole = ref(null)
  const projectStats = ref(null)
  const loading = ref(false)
  const pagination = ref({ page: 1, pageSize: 20, total: 0 })

  // 计算属性
  const projectOptions = computed(() =>
    projects.value.map(p => ({ label: p.name, value: p.id }))
  )

  // 方法
  const fetchProjects = async (params = {}) => {
    loading.value = true
    try {
      const res = await projectApi.list(params)
      projects.value = res.data.list
      pagination.value = res.data.pagination
    } finally {
      loading.value = false
    }
  }

  const setCurrentProject = async (project) => {
    currentProject.value = project
    if (project) {
      localStorage.setItem('currentProjectId', project.id)
      localStorage.setItem('currentProjectName', project.name)
      // 获取当前用户在该项目的角色
      try {
        const res = await projectApi.get(project.id + '/my-role')
        currentProjectRole.value = res.data.role
        localStorage.setItem('currentProjectRole', res.data.role)
      } catch {
        currentProjectRole.value = null
        localStorage.removeItem('currentProjectRole')
      }
    } else {
      currentProjectRole.value = null
      localStorage.removeItem('currentProjectRole')
    }
  }

  const fetchProjectStats = async (projectId) => {
    try {
      const res = await projectApi.stats(projectId)
      projectStats.value = res.data
    } catch {
      projectStats.value = null
    }
  }

  const createProject = async (data) => {
    const res = await projectApi.create(data)
    await fetchProjects()
    return res.data
  }

  const updateProject = async (id, data) => {
    const res = await projectApi.update(id, data)
    const index = projects.value.findIndex(p => p.id === id)
    if (index !== -1) {
      projects.value[index] = { ...projects.value[index], ...res.data }
    }
    return res.data
  }

  const deleteProject = async (id) => {
    await projectApi.delete(id)
    projects.value = projects.value.filter(p => p.id !== id)
    if (currentProject.value?.id === id) {
      currentProject.value = null
    }
  }

  // 初始化 - 恢复当前项目
  const init = () => {
    const savedProjectId = localStorage.getItem('currentProjectId')
    const savedProjectName = localStorage.getItem('currentProjectName')
    const savedRole = localStorage.getItem('currentProjectRole')

    if (savedProjectId && savedProjectName) {
      currentProject.value = {
        id: savedProjectId,
        name: savedProjectName
      }
    }
    if (savedRole) {
      currentProjectRole.value = savedRole
    }
  }

  init()

  return {
    // 状态
    projects,
    currentProject,
    currentProjectRole,
    projectStats,
    loading,
    pagination,

    // 计算属性
    projectOptions,

    // 方法
    fetchProjects,
    setCurrentProject,
    fetchProjectStats,
    createProject,
    updateProject,
    deleteProject
  }
})