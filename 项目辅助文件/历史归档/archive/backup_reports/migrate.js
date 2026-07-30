#!/usr/bin/env node
/**
 * 数据迁移脚本 - 从本地 IndexedDB 迁移到云端数据库
 * 使用方法: node migrate.js <json文件路径>
 *
 * json文件格式:
 * {
 *   "properties": [...],
 *   "owners": [...],
 *   "agreements": [...],
 *   "payments": [...],
 *   "surveys": [...],
 *   "negotiations": [...]
 * }
 */

import 'dotenv/config'
import prisma from '../server/src/db/index.js'

const args = process.argv.slice(2)
if (args.length === 0) {
  console.error('用法: node migrate.js <json文件路径> [projectId]')
  process.exit(1)
}

const filePath = args[0]
const targetProjectId = args[1] || null

async function migrate() {
  console.log('🚀 开始数据迁移...\n')

  // 读取源数据
  let sourceData
  try {
    const fs = await import('fs')
    const content = fs.readFileSync(filePath, 'utf-8')
    sourceData = JSON.parse(content)
    console.log(`✅ 成功读取文件: ${filePath}`)
    console.log(`   - 物业: ${sourceData.properties?.length || 0} 条`)
    console.log(`   - 业主: ${sourceData.owners?.length || 0} 条`)
    console.log(`   - 协议: ${sourceData.agreements?.length || 0} 条`)
    console.log(`   - 放款: ${sourceData.payments?.length || 0} 条`)
    console.log(`   - 测绘: ${sourceData.surveys?.length || 0} 条`)
    console.log(`   - 谈判: ${sourceData.negotiations?.length || 0} 条\n`)
  } catch (error) {
    console.error('❌ 读取文件失败:', error.message)
    process.exit(1)
  }

  let projectId = targetProjectId

  // 如果没有指定项目，创建一个新项目
  if (!projectId) {
    console.log('📁 未指定项目，正在创建新项目...')
    const project = await prisma.project.create({
      data: {
        name: sourceData.projectName || '迁移项目',
        description: '从本地数据迁移而来',
        status: 'active',
        tenantId: (await prisma.tenant.findFirst())?.id
      }
    })
    projectId = project.id
    console.log(`✅ 项目已创建: ${project.name} (ID: ${projectId})\n`)
  }

  let stats = { properties: 0, owners: 0, agreements: 0, payments: 0, surveys: 0, negotiations: 0 }

  // 迁移物业
  if (sourceData.properties?.length > 0) {
    console.log('🏠 迁移物业数据...')
    for (const prop of sourceData.properties) {
      try {
        await prisma.property.create({
          data: {
            propertyNo: prop.propertyNo || prop.id,
            name: prop.name,
            address: prop.address,
            type: prop.type,
            area: parseFloat(prop.area) || 0,
            status: prop.status || 'pending',
            ownerName: prop.ownerName,
            description: prop.description,
            data: prop.data,
            projectId
          }
        })
        stats.properties++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复物业: ${prop.name || prop.id}`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.properties} 条物业\n`)
  }

  // 迁移业主
  if (sourceData.owners?.length > 0) {
    console.log('👤 迁移业主数据...')
    const propertyMap = new Map()
    const properties = await prisma.property.findMany({ where: { projectId }, select: { id: true, name: true } })
    properties.forEach(p => propertyMap.set(p.name, p.id))

    for (const owner of sourceData.owners) {
      try {
        await prisma.owner.create({
          data: {
            name: owner.name,
            phone: owner.phone,
            idCard: owner.idCard,
            address: owner.address,
            bankName: owner.bankName,
            bankAccount: owner.bankAccount,
            propertyId: owner.propertyName ? propertyMap.get(owner.propertyName) : null,
            projectId
          }
        })
        stats.owners++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复业主: ${owner.name}`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.owners} 条业主\n`)
  }

  // 迁移协议
  if (sourceData.agreements?.length > 0) {
    console.log('📄 迁移协议数据...')
    const ownerMap = new Map()
    const owners = await prisma.owner.findMany({ where: { projectId }, select: { id: true, name: true } })
    owners.forEach(o => ownerMap.set(o.name, o.id))

    for (const agg of sourceData.agreements) {
      try {
        await prisma.agreement.create({
          data: {
            agreementNo: agg.agreementNo || agg.id,
            ownerName: agg.ownerName,
            ownerId: agg.ownerName ? ownerMap.get(agg.ownerName) : null,
            type: agg.type,
            amount: parseFloat(agg.amount) || 0,
            status: agg.status || 'draft',
            signingDate: agg.signingDate ? new Date(agg.signingDate) : null,
            projectId
          }
        })
        stats.agreements++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复协议: ${agg.agreementNo || agg.id}`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.agreements} 条协议\n`)
  }

  // 迁移放款
  if (sourceData.payments?.length > 0) {
    console.log('💰 迁移放款数据...')
    for (const pay of sourceData.payments) {
      try {
        await prisma.payment.create({
          data: {
            voucherNo: pay.voucherNo || pay.id,
            amount: parseFloat(pay.amount) || 0,
            method: pay.method,
            status: pay.status || 'pending',
            applyDate: pay.applyDate || new Date().toISOString().slice(0, 10),
            payDate: pay.payDate,
            remark: pay.remark,
            projectId
          }
        })
        stats.payments++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复放款: ${pay.voucherNo || pay.id}`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.payments} 条放款\n`)
  }

  // 迁移测绘
  if (sourceData.surveys?.length > 0) {
    console.log('📐 迁移测绘数据...')
    for (const survey of sourceData.surveys) {
      try {
        await prisma.survey.create({
          data: {
            surveyNo: survey.surveyNo || survey.id,
            surveyType: survey.surveyType || '初测',
            surveyDate: survey.surveyDate ? new Date(survey.surveyDate) : new Date(),
            surveyor: survey.surveyor,
            result: survey.result,
            data: survey.data,
            projectId
          }
        })
        stats.surveys++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复测绘: ${survey.surveyNo || survey.id}`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.surveys} 条测绘记录\n`)
  }

  // 迁移谈判
  if (sourceData.negotiations?.length > 0) {
    console.log('💬 迁移谈判数据...')
    const ownerMap = new Map()
    const owners = await prisma.owner.findMany({ where: { projectId }, select: { id: true, name: true } })
    owners.forEach(o => ownerMap.set(o.name, o.id))

    for (const neg of sourceData.negotiations) {
      try {
        await prisma.negotiation.create({
          data: {
            date: neg.date ? new Date(neg.date) : new Date(),
            content: neg.content,
            result: neg.result || '继续协商',
            nextStep: neg.nextStep,
            nextDate: neg.nextDate ? new Date(neg.nextDate) : null,
            ownerId: neg.ownerName ? ownerMap.get(neg.ownerName) : null,
            projectId
          }
        })
        stats.negotiations++
      } catch (error) {
        console.warn(`   ⚠️ 跳过重复谈判记录`)
      }
    }
    console.log(`   ✅ 已迁移 ${stats.negotiations} 条谈判记录\n`)
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('🎉 迁移完成！')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log(`   🏠 物业: ${stats.properties}`)
  console.log(`   👤 业主: ${stats.owners}`)
  console.log(`   📄 协议: ${stats.agreements}`)
  console.log(`   💰 放款: ${stats.payments}`)
  console.log(`   📐 测绘: ${stats.surveys}`)
  console.log(`   💬 谈判: ${stats.negotiations}`)
  console.log(`\n   📁 项目ID: ${projectId}`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
}

migrate()
  .catch(console.error)
  .finally(() => prisma.$disconnect())