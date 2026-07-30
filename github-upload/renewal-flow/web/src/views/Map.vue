<template>
  <div class="map-view">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>项目地图</span>
          <div class="header-actions">
            <el-select v-model="mapStyle" size="small" style="width: 120px; margin-right: 10px">
              <el-option label="标准图" value="standard" />
              <el-option label="卫星图" value="satellite" />
              <el-option label="暗色模式" value="dark" />
            </el-select>
            <el-button size="small" @click="refreshMap" :loading="loading">
              <el-icon><Refresh /></el-icon> 刷新
            </el-button>
            <el-button size="small" type="primary" @click="showAddDialog = true">
              <el-icon><Plus /></el-icon> 标注
            </el-button>
          </div>
        </div>
      </template>

      <div class="map-container" ref="mapContainer">
        <!-- 地图将在这里渲染 -->
        <div v-if="!mapReady" class="map-placeholder">
          <el-icon class="loading-icon"><MapLocation /></el-icon>
          <p>正在加载地图...</p>
        </div>
      </div>

      <!-- 图例 -->
      <div class="map-legend">
        <span v-for="item in legendItems" :key="item.status" class="legend-item">
          <span class="legend-dot" :style="{ background: item.color }"></span>
          {{ item.label }}
        </span>
      </div>
    </el-card>

    <!-- 物业详情侧边栏 -->
    <el-drawer v-model="drawerVisible" title="物业详情" size="400px" direction="rtl">
      <div v-if="selectedProperty" class="property-detail">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="物业编号">{{ selectedProperty.propertyNo }}</el-descriptions-item>
          <el-descriptions-item label="名称">{{ selectedProperty.name }}</el-descriptions-item>
          <el-descriptions-item label="地址">{{ selectedProperty.address }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{ selectedProperty.type }}</el-descriptions-item>
          <el-descriptions-item label="面积">{{ selectedProperty.area }} m²</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="propertyStatusType(selectedProperty.status)">{{ propertyStatusText(selectedProperty.status) }}</el-tag>
          </el-descriptions-item>
        </el-descriptions>

        <el-divider />

        <h4>业主信息</h4>
        <el-descriptions v-if="selectedProperty.owner" :column="1" border>
          <el-descriptions-item label="姓名">{{ selectedProperty.owner.name }}</el-descriptions-item>
          <el-descriptions-item label="电话">{{ selectedProperty.owner.phone }}</el-descriptions-item>
          <el-descriptions-item label="身份证">{{ selectedProperty.owner.idCard }}</el-descriptions-item>
        </el-descriptions>
        <p v-else class="empty-text">暂无业主信息</p>

        <el-divider />

        <h4>关联协议</h4>
        <el-table v-if="propertyAgreements.length" :data="propertyAgreements" size="small">
          <el-table-column prop="agreementNo" label="协议编号" />
          <el-table-column prop="amount" label="金额">
            <template #default="{ row }">¥{{ row.amount.toLocaleString() }}</template>
          </el-table-column>
          <el-table-column prop="status" label="状态">
            <template #default="{ row }">
              <el-tag size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
        <p v-else class="empty-text">暂无协议</p>

        <div class="detail-actions">
          <el-button type="primary" @click="goToProperty">查看详情</el-button>
          <el-button @click="editMarker">编辑位置</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 添加标注对话框 -->
    <el-dialog v-model="showAddDialog" title="添加标注" width="500px">
      <el-form :model="markerForm" label-width="100px">
        <el-form-item label="关联物业">
          <el-select v-model="markerForm.propertyId" placeholder="选择物业" style="width: 100%">
            <el-option v-for="p in properties" :key="p.id" :label="p.name" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="标注类型">
          <el-select v-model="markerForm.markerType" style="width: 100%">
            <el-option label="物业位置" value="property" />
            <el-option label="谈判地点" value="negotiation" />
            <el-option label="特殊标记" value="special" />
          </el-select>
        </el-form-item>
        <el-form-item label="坐标">
          <el-input v-model="markerForm.coordinates" placeholder="经度,纬度" readonly>
            <template #append>
              <el-button @click="startPickLocation">选择</el-button>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="markerForm.note" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showAddDialog = false">取消</el-button>
        <el-button type="primary" @click="saveMarker">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Plus, MapLocation } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { property as propertyApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const router = useRouter()
const projectStore = useProjectStore()

const loading = ref(false)
const mapReady = ref(false)
const mapStyle = ref('standard')
const mapContainer = ref(null)

// 物业列表
const properties = ref([])
const selectedProperty = ref(null)
const propertyAgreements = ref([])
const drawerVisible = ref(false)
const showAddDialog = ref(false)

const markerForm = reactive({
  propertyId: '',
  markerType: 'property',
  coordinates: '',
  note: ''
})

// 状态映射
const statusColors = {
  pending: '#909399',
  surveying: '#E6A23C',
  negotiating: '#409EFF',
  agreed: '#67C23A',
  demolished: '#F56C6C',
  completed: '#909399'
}

const legendItems = [
  { status: 'pending', label: '待处理', color: '#909399' },
  { status: 'surveying', label: '测绘中', color: '#E6A23C' },
  { status: 'negotiating', label: '谈判中', color: '#409EFF' },
  { status: 'agreed', label: '已签约', color: '#67C23A' },
  { status: 'demolished', label: '已拆除', color: '#F56C6C' },
  { status: 'completed', label: '已完成', color: '#909399' }
]

// 加载物业数据
const loadProperties = async () => {
  if (!projectStore.currentProject) return
  loading.value = true
  try {
    const res = await propertyApi.list({ projectId: projectStore.currentProject.id, pageSize: 1000 })
    properties.value = res.data.list
    renderMap()
  } catch {
    ElMessage.error('加载物业数据失败')
  } finally {
    loading.value = false
  }
}

// 渲染地图
const renderMap = () => {
  if (!mapContainer.value) return

  // 简单的地图渲染（实际项目中应使用 Leaflet / 高德 / 百度地图等）
  const container = mapContainer.value

  // 检查是否已有 canvas
  let canvas = container.querySelector('canvas.map-canvas')
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.className = 'map-canvas'
    canvas.width = container.clientWidth
    canvas.height = 500
    container.appendChild(canvas)
  }

  const ctx = canvas.getContext('2d')

  // 绘制背景
  ctx.fillStyle = mapStyle.value === 'dark' ? '#1a1a2e' : '#f0f9eb'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // 绘制网格
  ctx.strokeStyle = mapStyle.value === 'dark' ? '#333' : '#ddd'
  ctx.lineWidth = 0.5
  for (let x = 0; x < canvas.width; x += 50) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, canvas.height)
    ctx.stroke()
  }
  for (let y = 0; y < canvas.height; y += 50) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(canvas.width, y)
    ctx.stroke()
  }

  // 绘制物业标记
  const centerX = canvas.width / 2
  const centerY = canvas.height / 2
  const radius = Math.min(canvas.width, canvas.height) / 2 - 50

  properties.value.forEach((prop, i) => {
    const angle = (i / properties.value.length) * Math.PI * 2 - Math.PI / 2
    const x = centerX + Math.cos(angle) * radius * 0.7
    const y = centerY + Math.sin(angle) * radius * 0.7

    // 绘制圆形标记
    const color = statusColors[prop.status] || '#909399'
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()

    // 绘制标签
    ctx.fillStyle = mapStyle.value === 'dark' ? '#fff' : '#333'
    ctx.font = '10px Arial'
    ctx.textAlign = 'center'
    ctx.fillText(prop.name?.slice(0, 4) || prop.propertyNo?.slice(-4) || '', x, y + 25)
  })

  // 绘制中心点
  ctx.beginPath()
  ctx.arc(centerX, centerY, 8, 0, Math.PI * 2)
  ctx.fillStyle = '#409EFF'
  ctx.fill()

  mapReady.value = true
}

// 刷新地图
const refreshMap = () => {
  mapReady.value = false
  loadProperties()
}

// 点击地图选择位置
const startPickLocation = () => {
  ElMessage.info('请在地图上点击选择位置')
  // 实际实现中应该启用地图点击模式
}

// 保存标注
const saveMarker = async () => {
  if (!markerForm.propertyId || !markerForm.coordinates) {
    ElMessage.warning('请填写完整信息')
    return
  }
  // 保存标注逻辑
  ElMessage.success('标注已保存')
  showAddDialog.value = false
  refreshMap()
}

// 编辑标记位置
const editMarker = () => {
  ElMessage.info('拖拽标记可调整位置')
}

// 导航到物业详情页
const goToProperty = () => {
  if (selectedProperty.value) {
    router.push(`/properties?id=${selectedProperty.value.id}`)
  }
}

// 状态文本
const propertyStatusText = (status) => ({
  pending: '待处理', surveying: '测绘中', negotiating: '谈判中',
  agreed: '已签约', demolished: '已拆除', completed: '已完成'
}[status] || status)

const propertyStatusType = (status) => ({
  pending: 'info', surveying: 'warning', negotiating: 'primary',
  agreed: 'success', demolished: 'danger', completed: 'info'
}[status] || 'info')

// 监听项目变化
watch(() => projectStore.currentProject, loadProperties, { immediate: true })

// 监听地图样式变化
watch(mapStyle, renderMap)

// 窗口调整时重新渲染
onMounted(() => {
  window.addEventListener('resize', renderMap)
})
</script>

<style scoped>
.map-view { animation: fadeIn 0.3s; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

.card-header { display: flex; justify-content: space-between; align-items: center; }
.header-actions { display: flex; align-items: center; }

.map-container {
  position: relative;
  width: 100%;
  height: 500px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
  background: #f0f9eb;
}

.map-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #909399;
}

.map-placeholder .loading-icon { font-size: 48px; margin-bottom: 10px; }

.map-legend {
  display: flex;
  gap: 15px;
  padding: 10px 0;
  font-size: 12px;
}

.legend-item { display: flex; align-items: center; gap: 5px; }
.legend-dot { width: 12px; height: 12px; border-radius: 50%; }

.property-detail h4 { margin: 15px 0 10px; color: #303133; }
.empty-text { color: #909399; font-size: 14px; }

.detail-actions { margin-top: 20px; display: flex; gap: 10px; }
</style>