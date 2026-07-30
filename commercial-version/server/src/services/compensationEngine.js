// 补偿计算引擎
// 根据物业属性 + 项目有效补偿标准，生成协议补偿明细
import { Prisma } from '@prisma/client'

const { Decimal } = Prisma

/**
 * 根据 computeMode 计算数量
 * @param {string} computeMode - by_area | by_unit | fixed
 * @param {object} property - Prisma Property 实体
 * @returns {Decimal} quantity
 */
const resolveQuantity = (computeMode, property) => {
  switch (computeMode) {
    case 'by_area':
      // 按建筑面积计算：优先取 property.area（Property 表实际字段为 area）
      return new Decimal(property.area || 0)
    case 'by_unit':
      // 按户数：默认 1 户
      return new Decimal(1)
    case 'fixed':
      return new Decimal(1)
    default:
      return new Decimal(0)
  }
}

/**
 * 匹配当前有效的补偿标准
 * 匹配规则：项目相同 + item 相同 + effectiveTo 为空或未来 + propertyType/structureType/usageType 匹配（NULL 视为通配）
 */
const findEffectiveStandards = async (projectId, property, tx) => {
  const now = new Date()
  const standards = await tx.compensationStandard.findMany({
    where: {
      projectId,
      effectiveFrom: { lte: now },
      OR: [
        { effectiveTo: null },
        { effectiveTo: { gt: now } }
      ]
    },
    include: { item: true },
    orderBy: [{ item: { sortOrder: 'asc' } }, { createdAt: 'desc' }]
  })

  // 属性匹配过滤
  return standards.filter(std => {
    if (std.propertyType && property.type && std.propertyType !== property.type) return false
    if (std.structureType && property.structureType && std.structureType !== property.structureType) return false
    if (std.usageType && property.usageType && std.usageType !== property.usageType) return false
    return std.item.isActive
  })
}

/**
 * 根据物业和项目有效标准生成协议明细
 * @param {string} propertyId
 * @param {string} projectId
 * @param {import('@prisma/client').PrismaClient | Prisma.TransactionClient} tx
 * @returns {Promise<{ lineItems: Array, totalAmount: Decimal }>}
 */
export const generateLineItems = async (propertyId, projectId, tx) => {
  const property = await tx.property.findUnique({ where: { id: propertyId } })
  if (!property) {
    throw new Error('物业不存在')
  }

  const standards = await findEffectiveStandards(projectId, property, tx)

  // 相同 itemId 只取第一条（已按 sortOrder + createdAt 排序）
  const seen = new Set()
  const items = []
  let order = 0
  for (const std of standards) {
    if (seen.has(std.itemId)) continue
    seen.add(std.itemId)

    const quantity = resolveQuantity(std.item.computeMode, property)
    const unitPrice = new Decimal(std.unitPrice)
    const amount = quantity.mul(unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)

    items.push({
      itemId: std.itemId,
      name: std.item.name,
      quantity,
      unitPrice,
      amount,
      remark: null,
      sortOrder: order++
    })
  }

  return {
    lineItems: items,
    totalAmount: calculateTotal(items)
  }
}

/**
 * 对明细行金额求和（Decimal 精度）
 */
export const calculateTotal = (lineItems) => {
  return lineItems.reduce(
    (sum, item) => sum.plus(new Decimal(item.amount || 0)),
    new Decimal(0)
  )
}

/**
 * 校验一条明细行是否合法（供路由参数校验）
 */
export const validateLineItem = (row) => {
  if (!row.name || typeof row.name !== 'string') return '明细名称不能为空'
  const qty = new Decimal(row.quantity || 0)
  const price = new Decimal(row.unitPrice || 0)
  const amt = new Decimal(row.amount || 0)
  if (qty.isNegative()) return '数量不能为负'
  if (price.isNegative()) return '单价不能为负'
  const expected = qty.mul(price).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  if (!expected.equals(amt.toDecimalPlaces(2, Decimal.ROUND_HALF_UP))) {
    return `明细"${row.name}"金额与数量×单价不一致（预期 ${expected.toFixed(2)}，实际 ${amt.toFixed(2)}）`
  }
  return null
}
