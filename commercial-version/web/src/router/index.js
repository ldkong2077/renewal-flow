import { createRouter, createWebHistory } from 'vue-router'
import api from '../services/api'
import { useProjectStore } from '../stores/project.js'

// 项目角色层级（与后端 commercialRules.js 保持一致）
const ROLE_LEVELS = { owner: 5, manager: 4, finance: 3, member: 2, viewer: 1 }

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/',
    component: () => import('../views/Layout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/dashboard'
      },
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '工作台' }
      },
      {
        path: 'projects',
        name: 'Projects',
        component: () => import('../views/Projects.vue'),
        meta: { title: '项目管理' }
      },
      {
        path: 'properties',
        name: 'Properties',
        component: () => import('../views/Properties.vue'),
        meta: { title: '物业管理' }
      },
      {
        path: 'owners',
        name: 'Owners',
        component: () => import('../views/Owners.vue'),
        meta: { title: '业主管理' }
      },
      {
        path: 'agreements',
        name: 'Agreements',
        component: () => import('../views/Agreements.vue'),
        meta: { title: '协议管理' }
      },
      {
        path: 'compensation',
        name: 'CompensationStandards',
        component: () => import('../views/CompensationStandards.vue'),
        meta: { title: '补偿标准', minRole: 'manager' }
      },
      {
        path: 'payments',
        name: 'Payments',
        component: () => import('../views/Payments.vue'),
        meta: { title: '放款管理', minRole: 'member' }
      },
      {
        path: 'workflows',
        name: 'Workflows',
        component: () => import('../views/Workflows.vue'),
        meta: { title: '审批流程', minRole: 'manager' }
      },
      {
        path: 'approvals',
        name: 'MyApprovals',
        component: () => import('../views/MyApprovals.vue'),
        meta: { title: '我的审批' }
      },
      {
        path: 'surveys',
        name: 'Surveys',
        component: () => import('../views/Surveys.vue'),
        meta: { title: '测绘管理' }
      },
      {
        path: 'negotiations',
        name: 'Negotiations',
        component: () => import('../views/Negotiations.vue'),
        meta: { title: '谈判记录' }
      },
      {
        path: 'logs',
        name: 'Logs',
        component: () => import('../views/Logs.vue'),
        meta: { title: '操作日志', minRole: 'manager' }
      },
      {
        path: 'map',
        name: 'Map',
        component: () => import('../views/Map.vue'),
        meta: { title: '项目地图' }
      },
      {
        path: 'settings',
        name: 'Settings',
        component: () => import('../views/Settings.vue'),
        meta: { title: '系统设置' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

let tokenVerified = false

router.beforeEach(async (to, from, next) => {
  const token = localStorage.getItem('token')

  if (to.meta.requiresAuth !== false && !token) {
    next('/login')
    return
  }

  if (to.meta.requiresAuth !== false && token && !tokenVerified) {
    try {
      await api.get('/auth/me')
      tokenVerified = true
    } catch {
      localStorage.removeItem('token')
      tokenVerified = false
      next('/login')
      return
    }
  }

  if (to.path === '/login' && token) {
    next('/')
    return
  }

  if (to.meta.requiresAuth !== false && token) {
    const savedUser = JSON.parse(localStorage.getItem('user') || '{}')
    if (savedUser.mustChangePassword && to.path !== '/settings') {
      next('/settings?tab=account&forcePassword=1')
      return
    }

    // 角色级路由守卫：检查 minRole 要求
    if (to.meta.minRole) {
      const projectStore = useProjectStore()
      const projectRole = projectStore.currentProjectRole || localStorage.getItem('currentProjectRole')
      const userLevel = ROLE_LEVELS[projectRole] || 0
      const requiredLevel = ROLE_LEVELS[to.meta.minRole] || 0
      if (userLevel < requiredLevel) {
        next('/dashboard')
        return
      }
    }
  }

  next()
})

export default router
