<template>
  <div class="compensation">
    <el-tabs v-model="activeTab">
      <!-- Tab 1: 补偿项字典（租户级） -->
      <el-tab-pane label="补偿项字典" name="items">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>补偿项字典（租户共享，用于所有项目）</span>
              <el-button type="primary" @click="openItemDialog()">新增补偿项</el-button>
            </div>
          </template>
          <el-table :data="items" v-loading="itemLoading" stripe>
            <el-table-column prop="sortOrder" label="排序" width="70" />
            <el-table-column prop="name" label="名称" min-width="150" />
            <el-table-column prop="code" label="编码" width="140" />
            <el-table-column label="分类" width="120">
              <template #default="{ row }">{{ categoryText(row.category) }}</template>
            </el-table-column>
            <el-table-column prop="unit" label="计量单位" width="100" />
            <el-table-column label="计算方式" width="110">
              <template #default="{ row }">{{ computeText(row.computeMode) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="80">
              <template #default="{ row }">
                <el-tag :type="row.isActive ? 'success' : 'info'">{{ row.isActive ? '启用' : '停用' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="160" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openItemDialog(row)">编辑</el-button>
                <el-button link type="danger" @click="deleteItem(row)">删除/停用</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- Tab 2: 补偿标准（项目级，含单价和生效期） -->
      <el-tab-pane label="补偿标准（项目单价）" name="standards">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>当前项目：{{ projectStore.currentProject?.name || '未选择' }}</span>
              <el-button type="primary" :disabled="!projectId" @click="openStandardDialog()">新增补偿标准</el-button>
            </div>
          </template>
          <el-alert v-if="!projectId" title="请先在顶部选择项目" type="warning" :closable="false" show-icon />
          <el-table v-else :data="standards" v-loading="standardLoading" stripe>
            <el-table-column label="补偿项" min-width="150">
              <template #default="{ row }">{{ row.item?.name }}</template>
            </el-table-column>
            <el-table-column prop="propertyType" label="物业类型" width="110">
              <template #default="{ row }">{{ row.propertyType || '不限' }}</template>
            </el-table-column>
            <el-table-column prop="structureType" label="结构类型" width="110">
              <template #default="{ row }">{{ row.structureType || '不限' }}</template>
            </el-table-column>
            <el-table-column prop="usageType" label="用途" width="100">
              <template #default="{ row }">{{ row.usageType || '不限' }}</template>
            </el-table-column>
            <el-table-column label="单价" width="140">
              <template #default="{ row }">
                <span class="money">{{ formatMoney(row.unitPrice) }}</span>
                <span class="unit">{{ row.item?.unit }}</span>
              </template>
            </el-table-column>
            <el-table-column label="生效期" min-width="220">
              <template #default="{ row }">
                {{ formatDate(row.effectiveFrom) }} 至 {{ row.effectiveTo ? formatDate(row.effectiveTo) : '长期' }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="160" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openStandardDialog(row)">编辑</el-button>
                <el-button link type="danger" @click="deleteStandard(row)">停用</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 补偿项 弹窗 -->
    <el-dialog v-model="itemDialogVisible" :title="itemForm.id ? '编辑补偿项' : '新增补偿项'" width="500px">
      <el-form :model="itemForm" :rules="itemRules" ref="itemFormRef" label-width="100px">
        <el-form-item label="名称" prop="name">
          <el-input v-model="itemForm.name" placeholder="如：房屋主体补偿" maxlength="50" />
        </el-form-item>
        <el-form-item label="编码" prop="code">
          <el-input v-model="itemForm.code" placeholder="仅字母数字下划线短横线" :disabled="!!itemForm.id" />
        </el-form-item>
        <el-form-item label="分类" prop="category">
          <el-select v-model="itemForm.category" style="width: 100%">
            <el-option label="房屋主体" value="main" />
            <el-option label="装修" value="decoration" />
            <el-option label="搬迁" value="relocation" />
            <el-option label="临时安置" value="temp_housing" />
            <el-option label="奖励金" value="reward" />
            <el-option label="附着物" value="ancillary" />
          </el-select>
        </el-form-item>
        <el-form-item label="计量单位" prop="unit">
          <el-input v-model="itemForm.unit" placeholder="如：元/㎡、元/户、元" maxlength="20" />
        </el-form-item>
        <el-form-item label="计算方式" prop="computeMode">
          <el-radio-group v-model="itemForm.computeMode">
            <el-radio-button value="by_area">按面积</el-radio-button>
            <el-radio-button value="by_unit">按数量</el-radio-button>
            <el-radio-button value="fixed">固定金额</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="itemForm.sortOrder" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveItem">保存</el-button>
      </template>
    </el-dialog>

    <!-- 补偿标准 弹窗 -->
    <el-dialog v-model="standardDialogVisible" :title="standardForm.id ? '编辑补偿标准' : '新增补偿标准'" width="520px">
      <el-form :model="standardForm" :rules="standardRules" ref="standardFormRef" label-width="100px">
        <el-form-item label="补偿项" prop="itemId">
          <el-select v-model="standardForm.itemId" placeholder="请选择" style="width: 100%" filterable>
            <el-option v-for="item in items.filter(i => i.isActive)" :key="item.id" :label="`${item.name}（${item.unit}）`" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="物业类型">
          <el-input v-model="standardForm.propertyType" placeholder="不填表示不限" />
        </el-form-item>
        <el-form-item label="结构类型">
          <el-input v-model="standardForm.structureType" placeholder="不填表示不限" />
        </el-form-item>
        <el-form-item label="用途">
          <el-input v-model="standardForm.usageType" placeholder="不填表示不限" />
        </el-form-item>
        <el-form-item label="单价" prop="unitPrice">
          <el-input-number v-model="standardForm.unitPrice" :min="0" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="生效日期" prop="effectiveFrom">
          <el-date-picker v-model="standardForm.effectiveFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="失效日期">
          <el-date-picker v-model="standardForm.effectiveTo" type="date" value-format="YYYY-MM-DD" style="width: 100%" placeholder="不填表示长期有效" clearable />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="standardDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveStandard">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { compensation as compensationApi } from '../services/api.js'
import { useProjectStore } from '../stores/project.js'

const projectStore = useProjectStore()
const projectId = computed(() => projectStore.currentProject?.id)

const activeTab = ref('items')
const items = ref([])
const standards = ref([])
const itemLoading = ref(false)
const standardLoading = ref(false)
const saving = ref(false)

const itemDialogVisible = ref(false)
const itemFormRef = ref(null)
const itemForm = reactive({
  id: null,
  name: '',
  code: '',
  category: 'main',
  unit: '元/㎡',
  computeMode: 'by_area',
  sortOrder: 0
})
const itemRules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  code: [
    { required: true, message: '请输入编码', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_-]+$/, message: '编码只能包含字母数字下划线短横线', trigger: 'blur' }
  ],
  category: [{ required: true, message: '请选择分类' }],
  unit: [{ required: true, message: '请输入计量单位' }],
  computeMode: [{ required: true, message: '请选择计算方式' }]
}

const standardDialogVisible = ref(false)
const standardFormRef = ref(null)
const standardForm = reactive({
  id: null,
  itemId: '',
  propertyType: '',
  structureType: '',
  usageType: '',
  unitPrice: 0,
  effectiveFrom: '',
  effectiveTo: ''
})
const standardRules = {
  itemId: [{ required: true, message: '请选择补偿项' }],
  unitPrice: [{ required: true, message: '请输入单价' }],
  effectiveFrom: [{ required: true, message: '请选择生效日期' }]
}

const categoryText = (c) => ({ main: '房屋主体', decoration: '装修', relocation: '搬迁', temp_housing: '临时安置', reward: '奖励金', ancillary: '附着物' }[c] || c)
const computeText = (c) => ({ by_area: '按面积', by_unit: '按数量', fixed: '固定金额' }[c] || c)
const formatMoney = (v) => v == null ? '-' : new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2 }).format(Number(v))
const formatDate = (t) => t ? new Date(t).toLocaleDateString('zh-CN') : ''

const loadItems = async () => {
  itemLoading.value = true
  try {
    const res = await compensationApi.listItems()
    items.value = res.data || []
  } catch (e) {
    ElMessage.error(e.message || '加载失败')
  } finally {
    itemLoading.value = false
  }
}

const loadStandards = async () => {
  if (!projectId.value) return
  standardLoading.value = true
  try {
    const res = await compensationApi.listStandards({ projectId: projectId.value })
    standards.value = res.data || []
  } catch (e) {
    ElMessage.error(e.message || '加载失败')
  } finally {
    standardLoading.value = false
  }
}

onMounted(() => {
  loadItems()
  loadStandards()
})

watch(projectId, (id) => { if (id) loadStandards() })

const openItemDialog = (row) => {
  if (row) {
    Object.assign(itemForm, row)
  } else {
    Object.assign(itemForm, { id: null, name: '', code: '', category: 'main', unit: '元/㎡', computeMode: 'by_area', sortOrder: 0 })
  }
  itemDialogVisible.value = true
}

const saveItem = async () => {
  await itemFormRef.value.validate()
  saving.value = true
  try {
    const payload = { name: itemForm.name, code: itemForm.code, category: itemForm.category, unit: itemForm.unit, computeMode: itemForm.computeMode, sortOrder: itemForm.sortOrder }
    if (itemForm.id) {
      await compensationApi.updateItem(itemForm.id, payload)
    } else {
      await compensationApi.createItem(payload)
    }
    ElMessage.success('保存成功')
    itemDialogVisible.value = false
    await loadItems()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally { saving.value = false }
}

const deleteItem = async (row) => {
  try {
    await ElMessageBox.confirm(`确认删除或停用补偿项"${row.name}"？被引用的项目将自动停用而不删除。`, '提示', { type: 'warning' })
    const res = await compensationApi.deleteItem(row.id)
    ElMessage.success(res.message || '操作成功')
    await loadItems()
  } catch (e) {
    if (e === 'cancel') return
    ElMessage.error(e.message || '操作失败')
  }
}

const openStandardDialog = (row) => {
  if (row) {
    Object.assign(standardForm, {
      id: row.id,
      itemId: row.itemId,
      propertyType: row.propertyType || '',
      structureType: row.structureType || '',
      usageType: row.usageType || '',
      unitPrice: Number(row.unitPrice),
      effectiveFrom: row.effectiveFrom ? row.effectiveFrom.slice(0, 10) : '',
      effectiveTo: row.effectiveTo ? row.effectiveTo.slice(0, 10) : ''
    })
  } else {
    Object.assign(standardForm, { id: null, itemId: '', propertyType: '', structureType: '', usageType: '', unitPrice: 0, effectiveFrom: new Date().toISOString().slice(0, 10), effectiveTo: '' })
  }
  standardDialogVisible.value = true
}

const saveStandard = async () => {
  await standardFormRef.value.validate()
  saving.value = true
  try {
    const payload = {
      itemId: standardForm.itemId,
      propertyType: standardForm.propertyType || null,
      structureType: standardForm.structureType || null,
      usageType: standardForm.usageType || null,
      unitPrice: standardForm.unitPrice,
      effectiveFrom: standardForm.effectiveFrom,
      effectiveTo: standardForm.effectiveTo || null,
      projectId: projectId.value
    }
    if (standardForm.id) {
      await compensationApi.updateStandard(standardForm.id, payload)
    } else {
      await compensationApi.createStandard(payload)
    }
    ElMessage.success('保存成功')
    standardDialogVisible.value = false
    await loadStandards()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally { saving.value = false }
}

const deleteStandard = async (row) => {
  try {
    await ElMessageBox.confirm(`确认停用该补偿标准？停用后新协议不再使用，历史协议明细不受影响。`, '提示', { type: 'warning' })
    await compensationApi.deleteStandard(row.id, { projectId: projectId.value })
    ElMessage.success('已停用')
    await loadStandards()
  } catch (e) {
    if (e === 'cancel') return
    ElMessage.error(e.message || '停用失败')
  }
}
</script>

<style scoped>
.compensation { animation: fadeIn 0.3s; }
.card-header { display: flex; justify-content: space-between; align-items: center; }
.money { color: #e6a23c; font-weight: 600; }
.unit { color: #909399; font-size: 12px; margin-left: 4px; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
</style>
