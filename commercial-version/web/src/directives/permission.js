// v-permission 指令：根据用户权限控制元素可见性
// 用法：v-permission="'payment:confirm'" 或 v-permission="['payment:confirm', 'payment:verify']"
import { useUserStore } from '../stores/user.js'

export const vPermission = {
  mounted(el, binding) {
    const userStore = useUserStore()
    const required = Array.isArray(binding.value) ? binding.value : [binding.value]

    if (!required.length) return

    const hasPermission = required.some(perm => userStore.hasPermission(perm))

    if (!hasPermission) {
      el.parentNode?.removeChild(el)
    }
  }
}

// v-role 指令：根据项目角色控制元素可见性
// 用法：v-role="'manager'" 或 v-role="['owner', 'manager', 'finance']"
import { useProjectStore } from '../stores/project.js'

export const vRole = {
  mounted(el, binding) {
    const projectStore = useProjectStore()
    const required = Array.isArray(binding.value) ? binding.value : [binding.value]

    if (!required.length) return

    const currentRole = projectStore.currentProjectRole
    // 未选项目时隐藏角色控制元素，而非移除（保留占位，避免布局跳动）
    if (!currentRole) {
      el.style.display = 'none'
      el._vRoleHidden = true
      return
    }
    if (!required.includes(currentRole)) {
      el.parentNode?.removeChild(el)
    }
  },
  updated(el, binding) {
    // 当项目角色变化时重新评估（如切换项目后）
    if (el._vRoleHidden) {
      const projectStore = useProjectStore()
      const required = Array.isArray(binding.value) ? binding.value : [binding.value]
      if (projectStore.currentProjectRole && required.includes(projectStore.currentProjectRole)) {
        el.style.display = ''
        delete el._vRoleHidden
      }
    }
  }
}
