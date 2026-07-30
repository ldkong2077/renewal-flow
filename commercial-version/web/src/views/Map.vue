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
            <el-button size="small" type="primary" @click="openAddDialog">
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

    <!-- 添加/编辑标注对话框 -->
    <el-dialog v-model="showAddDialog" :title="editingAnnotationId ? '编辑标注' : '添加标注'" width="500px">
      <el-form :model="markerForm" label-width="100px">
        <el-form-item label="标注名称">
          <el-input v-model="markerForm.label" placeholder="简短标签，例如：1号楼" />
        </el-form-item>
        <el-form-item label="关联物业">
          <el-select v-model="markerForm.propertyId" placeholder="可选" clearable style="width: 100%">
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
          <el-input v-model="markerForm.coordinates" placeholder="经度,纬度（例：116.404,39.915）">
            <template #append>
              <el-button @click="startPickLocation">拾取</el-button>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="颜色">
          <el-color-picker v-model="markerForm.color" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="markerForm.note" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button v-if="editingAnnotationId" type="danger" @click="deleteMarker">删除</el-button>
        <el-button @click="showAddDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveMarker">保存</el-button>
      </template>
    </el-dialog>

    <!-- 已有标注列表 -->
    <el-card style="margin-top: 15px">
      <template #header>
        <div class="card-header">
          <span>标注列表 ({{ annotations.length }})</span>
          <el-button size="small" @click="loadAnnotations" :loading="loadingAnnotations">刷新</el-button>
        </div>
      </template>
      <el-table v-if="annotations.length" :data="annotations" size="small" @row-click="openEditDialog">
        <el-table-column prop="label" label="名称" min-width="120">
          <template #default="{ row }">
            <span class="anno-label-dot" :style="{ background: row.color || typeColor(row.type) }"></span>
            {{ row.label || '(未命名)' }}
          </template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">{{ typeText(row.type) }}</template>
        </el-table-column>
        <el-table-column label="坐标" width="180">
          <template #default="{ row }">{{ row.lng.toFixed(6) }}, {{ row.lat.toFixed(6) }}</template>
        </el-table-column>
        <el-table-column prop="description" label="备注" min-width="120" show-overflow-tooltip />
        <el-table-column label="操作" width="80" align="center">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click.stop="openEditDialog(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-else description="暂无标注" :image-size="60" />
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Plus, MapLocation } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { property as propertyApi, annotation as annotationApi } from '../services/api.js'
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

// 标注列表与表单
const annotations = ref([])
const loadingAnnotations = ref(false)
const saving = ref(false)
const editingAnnotationId = ref('')

const markerForm = reactive({
  label: '',
  propertyId: '',
  markerType: 'property',
  coordinates: '',
  color: '',
  note: ''
})

// 类型 → 默认颜色
const typeColors = {
  property: '#409EFF',
  negotiation: '#E6A23C',
  special: '#F56C6C'
}
const typeColor = (t) => typeColors[t] || '#909399'
const typeText = (t) => ({
  property: '物业位置', negotiation: '谈判地点', special: '特殊标记'
}[t] || t)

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

// 加载标注数据
const loadAnnotations = async () => {
  if (!projectStore.currentProject) return
  loadingAnnotations.value = true
  try {
    const res = await annotationApi.list({ projectId: projectStore.currentProject.id })
    annotations.value = res.data || []
    renderMap()
  } catch (err) {
    ElMessage.error(err.message || '加载标注失败')
  } finally {
    loadingAnnotations.value = false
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
    const angle = (i / Math.max(properties.value.length, 1)) * Math.PI * 2 - Math.PI / 2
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

  // 绘制标注（按经纬度归一化映射到画布）
  if (annotations.value.length > 0) {
    const lats = annotations.value.map(a => a.lat).filter(v => typeof v === 'number')
    const lngs = annotations.value.map(a => a.lng).filter(v => typeof v === 'number')
    const latMin = Math.min(...lats), latMax = Math.max(...lats)
    const lngMin = Math.min(...lngs), lngMax = Math.max(...lngs)
    const latRange = latMax - latMin || 1
    const lngRange = lngMax - lngMin || 1
    const areaW = canvas.width * 0.8
    const areaH = canvas.height * 0.8

    annotations.value.forEach((anno) => {
      const nx = (anno.lng - lngMin) / lngRange
      const ny = (anno.lat - latMin) / latRange
      const x = centerX - areaW / 2 + nx * areaW
      const y = centerY + areaH / 2 - ny * areaH  // lat 向上为正

      // 三角形区分标注与物业
      const color = anno.color || typeColor(anno.type)
      ctx.beginPath()
      ctx.moveTo(x, y - 8)
      ctx.lineTo(x - 7, y + 6)
      ctx.lineTo(x + 7, y + 6)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.strokeStyle = mapStyle.value === 'dark' ? '#fff' : '#333'
      ctx.lineWidth = 1
      ctx.stroke()

      // 标签
      ctx.fillStyle = mapStyle.value === 'dark' ? '#fff' : '#333'
      ctx.font = '10px Arial'
      ctx.textAlign = 'center'
      ctx.fillText(anno.label || typeText(anno.type), x, y - 12)
    })
  }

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
  loadAnnotations()
}

// 点击地图选择位置（简化版：使用浏览器地理定位 + 手动输入）
const startPickLocation = () => {
  if (!navigator.geolocation) {
    ElMessage.warning('浏览器不支持定位，请手动输入经度,纬度')
    return
  }
  ElMessage.info('正在获取当前位置...')
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      markerForm.coordinates = `${pos.coords.longitude.toFixed(6)},${pos.coords.latitude.toFixed(6)}`
      ElMessage.success('已填入当前坐标，可手动修正')
    },
    () => {
      ElMessage.warning('定位失败，请手动输入经度,纬度（例：116.404,39.915）')
    },
    { enableHighAccuracy: true, timeout: 8000 }
  )
}

// 重置表单
const resetMarkerForm = () => {
  editingAnnotationId.value = ''
  markerForm.label = ''
  markerForm.propertyId = ''
  markerForm.markerType = 'property'
  markerForm.coordinates = ''
  markerForm.color = ''
  markerForm.note = ''
}

// 打开新增对话框
const openAddDialog = () => {
  resetMarkerForm()
  showAddDialog.value = true
}

// 打开编辑对话框
const openEditDialog = (row) => {
  if (!row) return
  editingAnnotationId.value = row.id
  markerForm.label = row.label || ''
  markerForm.propertyId = row.propertyId || ''
  markerForm.markerType = row.type || 'property'
  markerForm.coordinates = `${row.lng},${row.lat}`
  markerForm.color = row.color || ''
  markerForm.note = row.description || ''
  showAddDialog.value = true
}

// 解析坐标字符串 → { lat, lng }
const parseCoordinates = (str) => {
  if (!str) return null
  const parts = str.split(',').map(s => parseFloat(s.trim()))
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null
  // 约定 "经度,纬度" 即 lng,lat
  return { lng: parts[0], lat: parts[1] }
}

// 保存标注（创建或更新）
const saveMarker = async () => {
  if (!projectStore.currentProject) {
    ElMessage.warning('请先选择项目')
    return
  }
  const coords = parseCoordinates(markerForm.coordinates)
  if (!coords) {
    ElMessage.warning('坐标格式不正确，应为：经度,纬度（例：116.404,39.915）')
    return
  }

  const payload = {
    type: markerForm.markerType,
    lat: coords.lat,
    lng: coords.lng,
    label: markerForm.label || null,
    description: markerForm.note || null,
    color: markerForm.color || null,
    propertyId: markerForm.propertyId || null,
    projectId: projectStore.currentProject.id
  }

  saving.value = true
  try {
    if (editingAnnotationId.value) {
      await annotationApi.update(editingAnnotationId.value, payload)
      ElMessage.success('标注已更新')
    } else {
      await annotationApi.create(payload)
      ElMessage.success('标注已保存')
    }
    showAddDialog.value = false
    await loadAnnotations()
  } catch (err) {
    ElMessage.error(err.message || '保存标注失败')
  } finally {
    saving.value = false
  }
}

// 删除标注
const deleteMarker = async () => {
  if (!editingAnnotationId.value) return
  try {
    await ElMessageBox.confirm('确定删除该标注吗？此操作不可恢复。', '确认删除', {
      type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消'
    })
  } catch {
    return  // 用户取消
  }
  try {
    await annotationApi.delete(editingAnnotationId.value)
    ElMessage.success('标注已删除')
    showAddDialog.value = false
    await loadAnnotations()
  } catch (err) {
    ElMessage.error(err.message || '删除标注失败')
  }
}

// 编辑标记位置（drawer 中的按钮，复用编辑对话框）
const editMarker = () => {
  // 如果当前选中的物业有关联标注，则打开第一个；否则提示
  const linked = annotations.value.find(a => a.propertyId === selectedProperty.value?.id)
  if (linked) {
    openEditDialog(linked)
  } else {
    ElMessage.info('该物业暂无关联标注，请点击"标注"按钮新增')
  }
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
watch(() => projectStore.currentProject, () => {
  loadProperties()
  loadAnnotations()
}, { immediate: true })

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

.anno-label-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 6px;
  vertical-align: middle;
}
</style>