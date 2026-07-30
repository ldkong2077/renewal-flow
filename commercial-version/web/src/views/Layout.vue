<template>
  <div class="layout">
    <!-- 顶部导航 -->
    <div class="header">
      <div class="header-left">
        <el-icon class="collapse-btn" @click="collapsed = !collapsed">
          <Fold v-if="!collapsed" />
          <Expand v-else />
        </el-icon>
        <span class="app-title">拆迁管理云端版</span>
        <el-select
          v-model="currentProjectId"
          placeholder="选择项目"
          style="width: 200px; margin-left: 20px"
          @change="onProjectChange"
        >
          <el-option
            v-for="p in projectStore.projects"
            :key="p.id"
            :label="p.name"
            :value="p.id"
          />
        </el-select>
      </div>

      <div class="header-right">
        <el-badge :value="unreadCount" :hidden="unreadCount === 0">
          <el-icon class="header-icon" @click="showNotifications = true">
            <Bell />
          </el-icon>
        </el-badge>

        <el-dropdown @command="handleUserCommand">
          <span class="user-info">
            <el-avatar :size="32" :src="userStore.userInfo?.avatar">
              {{ userStore.userName?.charAt(0) }}
            </el-avatar>
            <span class="user-name">{{ userStore.userName }}</span>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">个人设置</el-dropdown-item>
              <el-dropdown-item command="password">修改密码</el-dropdown-item>
              <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <!-- 侧边栏 -->
    <div class="sidebar" :class="{ collapsed }">
      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        router
        background-color="#001529"
        text-color="#fff"
      >
        <el-menu-item index="/dashboard">
          <el-icon><DataAnalysis /></el-icon>
          <template #title>工作台</template>
        </el-menu-item>

        <el-menu-item index="/projects">
          <el-icon><FolderOpened /></el-icon>
          <template #title>项目管理</template>
        </el-menu-item>

        <el-sub-menu index="data">
          <template #title>
            <el-icon><Document /></el-icon>
            <span>数据管理</span>
          </template>
          <el-menu-item index="/properties">物业管理</el-menu-item>
          <el-menu-item index="/owners">业主管理</el-menu-item>
          <el-menu-item index="/agreements">协议管理</el-menu-item>
          <el-menu-item index="/compensation">补偿标准</el-menu-item>
          <el-menu-item index="/payments">放款管理</el-menu-item>
        </el-sub-menu>

        <el-sub-menu index="workflow">
          <template #title>
            <el-icon><Operation /></el-icon>
            <span>审批中心</span>
          </template>
          <el-menu-item index="/workflows">审批流程</el-menu-item>
          <el-menu-item index="/approvals">我的审批</el-menu-item>
        </el-sub-menu>

        <el-sub-menu index="work">
          <template #title>
            <el-icon><Edit /></el-icon>
            <span>工作记录</span>
          </template>
          <el-menu-item index="/surveys">测绘记录</el-menu-item>
          <el-menu-item index="/negotiations">谈判记录</el-menu-item>
        </el-sub-menu>

        <el-menu-item index="/logs">
          <el-icon><Clock /></el-icon>
          <template #title>操作日志</template>
        </el-menu-item>

        <el-menu-item index="/map">
          <el-icon><MapLocation /></el-icon>
          <template #title>项目地图</template>
        </el-menu-item>

        <el-menu-item index="/settings">
          <el-icon><Setting /></el-icon>
          <template #title>系统设置</template>
        </el-menu-item>
      </el-menu>
    </div>

    <!-- 主内容区 -->
    <div class="main" :class="{ collapsed }">
      <router-view />
    </div>

    <!-- 通知面板 -->
    <el-drawer v-model="showNotifications" title="通知" size="400px" direction="rtl">
      <div class="notification-list">
        <div v-if="notifications.length === 0" class="empty-notification">
          暂无通知
        </div>
        <div
          v-for="n in notifications"
          :key="n.id"
          class="notification-item"
          :class="{ unread: !n.isRead }"
          @click="markNotificationRead(n)"
        >
          <div class="notification-title">{{ n.title }}</div>
          <div class="notification-content">{{ n.content }}</div>
          <div class="notification-time">{{ formatTime(n.createdAt) }}</div>
        </div>
      </div>
      <template #footer>
        <el-button link type="primary" @click="markAllRead">全部已读</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { Fold, Expand, Bell, DataAnalysis, FolderOpened, Document, Edit, Clock, Setting, MapLocation, Operation } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user.js'
import { useProjectStore } from '../stores/project.js'
import { notification as notificationApi } from '../services/api.js'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()
const projectStore = useProjectStore()

const collapsed = ref(false)
const currentProjectId = ref('')
const showNotifications = ref(false)
const notifications = ref([])
const unreadCount = ref(0)

const activeMenu = computed(() => route.path)

watch(() => projectStore.currentProject, (project) => {
  if (project) {
    currentProjectId.value = project.id
  }
}, { immediate: true })

onMounted(async () => {
  await projectStore.fetchProjects()
  if (projectStore.projects.length > 0 && !projectStore.currentProject) {
    projectStore.setCurrentProject(projectStore.projects[0])
  }
  await fetchNotifications()
})

const onProjectChange = (projectId) => {
  const project = projectStore.projects.find(p => p.id === projectId)
  if (project) {
    projectStore.setCurrentProject(project)
  }
}

const fetchNotifications = async () => {
  try {
    const res = await notificationApi.list({ pageSize: 20 })
    notifications.value = res.data.list
    unreadCount.value = res.data.unreadCount
  } catch (error) {
    console.error('获取通知失败:', error)
  }
}

const markNotificationRead = async (n) => {
  if (!n.isRead) {
    await notificationApi.markRead(n.id)
    n.isRead = true
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  }
}

const markAllRead = async () => {
  await notificationApi.markAllRead()
  notifications.value.forEach(n => n.isRead = true)
  unreadCount.value = 0
}

const handleUserCommand = async (command) => {
  switch (command) {
    case 'logout':
      try {
        await ElMessageBox.confirm('确定要退出登录吗？', '提示')
        await userStore.logout()
        router.push('/login')
      } catch {
        // 用户取消操作
      }
      break
    case 'profile':
      router.push('/settings?tab=account')
      break
    case 'password':
      router.push('/settings?tab=password')
      break
  }
}

const formatTime = (time) => {
  if (!time) return ''
  const d = new Date(time)
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`
}
</script>

<style scoped>
.layout {
  height: 100vh;
  display: flex;
  flex-direction: column;
}

.header {
  height: 60px;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
}

.header-left {
  display: flex;
  align-items: center;
}

.collapse-btn {
  font-size: 20px;
  cursor: pointer;
  margin-right: 15px;
}

.app-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 20px;
}

.header-icon {
  font-size: 20px;
  cursor: pointer;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.user-name {
  font-size: 14px;
}

.sidebar {
  width: 200px;
  background: #001529;
  position: fixed;
  top: 60px;
  bottom: 0;
  left: 0;
  overflow-y: auto;
  transition: width 0.3s;
}

.sidebar.collapsed {
  width: 64px;
}

.sidebar:not(.collapsed) .el-menu--collapse {
  width: 64px;
}

.main {
  margin-top: 60px;
  margin-left: 200px;
  padding: 20px;
  min-height: calc(100vh - 60px);
  background: #f5f7fa;
  transition: margin-left 0.3s;
}

.main.collapsed {
  margin-left: 64px;
}

.notification-list {
  max-height: 70vh;
  overflow-y: auto;
}

.empty-notification {
  text-align: center;
  color: #909399;
  padding: 40px;
}

.notification-item {
  padding: 15px;
  border-bottom: 1px solid #f0f0f0;
  cursor: pointer;
}

.notification-item:hover {
  background: #f5f7fa;
}

.notification-item.unread {
  background: #ecf5ff;
}

.notification-title {
  font-weight: 500;
  margin-bottom: 5px;
}

.notification-content {
  font-size: 13px;
  color: #606266;
  margin-bottom: 5px;
}

.notification-time {
  font-size: 12px;
  color: #909399;
}
</style>
