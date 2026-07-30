<template>
  <div class="dashboard">
    <!-- 统计卡片 -->
    <el-row :gutter="20" class="stat-cards">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-icon" style="background: #409EFF">
            <el-icon :size="28"><OfficeBuilding /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.propertyCount }}</div>
            <div class="stat-label">物业总数</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-icon" style="background: #67C23A">
            <el-icon :size="28"><User /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.ownerCount }}</div>
            <div class="stat-label">业主总数</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-icon" style="background: #E6A23C">
            <el-icon :size="28"><Document /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.signedCount }}</div>
            <div class="stat-label">已签协议</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-icon" style="background: #F56C6C">
            <el-icon :size="28"><Money /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">¥{{ formatAmount(stats.totalCompensation) }}</div>
            <div class="stat-label">补偿总额</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 图表 -->
    <el-row :gutter="20" class="chart-row">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>物业状态分布</span>
          </template>
          <div ref="statusChartRef" style="height: 300px"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>签约进度</span>
          </template>
          <div ref="progressChartRef" style="height: 300px"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="chart-row">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>建筑类型分布</span>
          </template>
          <div ref="typeChartRef" style="height: 300px"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>最近项目</span>
          </template>
          <el-table :data="recentProjects" style="width: 100%" max-height="300">
            <el-table-column prop="name" label="项目名称" />
            <el-table-column prop="type" label="类型" width="100" />
            <el-table-column prop="status" label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="statusType(row.status)" size="small">
                  {{ statusText(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { OfficeBuilding, User, Document, Money } from '@element-plus/icons-vue'
import { BarChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useProjectStore } from '../stores/project.js'
import { project as projectApi } from '../services/api.js'

echarts.use([BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

const projectStore = useProjectStore()

const stats = ref({
  propertyCount: 0,
  ownerCount: 0,
  signedCount: 0,
  totalCompensation: 0,
  propertyStatusCount: {},
  structureTypeCount: {}
})

const recentProjects = ref([])
const statusChartRef = ref(null)
const progressChartRef = ref(null)
const typeChartRef = ref(null)

let statusChart = null
let progressChart = null
let typeChart = null
let chartObserver = null

const loadStats = async () => {
  if (!projectStore.currentProject) return

  try {
    const res = await projectApi.stats(projectStore.currentProject.id)
    stats.value = res.data
    renderCharts()
  } catch (error) {
    console.error('获取统计数据失败:', error)
  }
}

const fetchRecentProjects = async () => {
  try {
    const res = await projectApi.list({ pageSize: 5 })
    recentProjects.value = res.data.list
  } catch (error) {
    console.error('获取项目列表失败:', error)
  }
}

const renderCharts = () => {
  // 物业状态饼图
  if (statusChartRef.value) {
    if (!statusChart) {
      statusChart = echarts.init(statusChartRef.value)
    }
    const statusData = Object.entries(stats.value.propertyStatusCount || {}).map(([name, value]) => ({
      name: statusText(name),
      value
    }))
    statusChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: '5%' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        data: statusData,
        label: { formatter: '{b}: {c} ({d}%)' }
      }]
    })
  }

  // 签约进度柱状图
  if (progressChartRef.value) {
    if (!progressChart) {
      progressChart = echarts.init(progressChartRef.value)
    }
    progressChart.setOption({
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: ['已签约', '未签约'] },
      yAxis: { type: 'value' },
      series: [{
        type: 'bar',
        data: [
          { value: stats.value.signedCount, itemStyle: { color: '#67C23A' } },
          { value: stats.value.propertyCount - stats.value.signedCount, itemStyle: { color: '#E6A23C' } }
        ],
        barWidth: '40%'
      }]
    })
  }

  // 建筑类型饼图
  if (typeChartRef.value) {
    if (!typeChart) {
      typeChart = echarts.init(typeChartRef.value)
    }
    const typeData = Object.entries(stats.value.structureTypeCount || {}).map(([name, value]) => ({
      name,
      value
    }))
    typeChart.setOption({
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: '60%',
        data: typeData,
        label: { formatter: '{b}: {c} ({d}%)' }
      }]
    })
  }
}

const handleResize = () => {
  statusChart?.resize()
  progressChart?.resize()
  typeChart?.resize()
}

const formatAmount = (amount) => {
  if (!amount) return '0'
  if (amount >= 10000) {
    return (amount / 10000).toFixed(1) + '万'
  }
  return amount.toLocaleString()
}

const statusText = (status) => {
  const map = {
    unsigned: '未签约',
    negotiating: '谈判中',
    signed: '已签约',
    demolished: '已拆迁',
    planning: '规划中',
    ongoing: '进行中',
    completed: '已完成',
    archived: '已归档'
  }
  return map[status] || status
}

const statusType = (status) => {
  const map = {
    unsigned: 'info',
    negotiating: 'warning',
    signed: 'success',
    demolished: '',
    planning: 'info',
    ongoing: 'warning',
    completed: 'success',
    archived: 'info'
  }
  return map[status] || 'info'
}

watch(() => projectStore.currentProject, loadStats)

onMounted(() => {
  fetchRecentProjects()
  loadStats()

  chartObserver = new ResizeObserver(handleResize)
  if (statusChartRef.value) chartObserver.observe(statusChartRef.value)
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  statusChart?.dispose()
  progressChart?.dispose()
  typeChart?.dispose()
  window.removeEventListener('resize', handleResize)
  chartObserver?.disconnect()
})
</script>

<style scoped>
.dashboard {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.stat-cards {
  margin-bottom: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 10px 0;
}

.stat-card :deep(.el-card__body) {
  display: flex;
  align-items: center;
  gap: 20px;
  width: 100%;
}

.stat-icon {
  width: 60px;
  height: 60px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}

.stat-info {
  flex: 1;
}

.stat-value {
  font-size: 28px;
  font-weight: bold;
  color: #303133;
}

.stat-label {
  font-size: 14px;
  color: #909399;
  margin-top: 4px;
}

.chart-row {
  margin-bottom: 20px;
}
</style>
