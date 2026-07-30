import { createRouter, createWebHistory } from 'vue-router'
import api from '../services/api'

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
        meta: { title: '操作日志' }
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

  next()
})

export default router