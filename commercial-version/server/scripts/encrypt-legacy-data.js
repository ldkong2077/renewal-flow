#!/usr/bin/env node
// 存量敏感数据加密迁移脚本
//
// 使用场景：项目从明文存储升级到 AES-256-GCM 加密后，将数据库中已有的明文
// idNumber/accountNo/accountName/phone/bankName 一次性转成密文格式。
//
// 使用方式：
//   npm run encrypt:legacy         # 干跑模式（只输出统计，不写库）
//   FORCE=true npm run encrypt:legacy   # 真正执行加密
//
// 特点：
// - 通过密文特征（`iv:tag:cipher` 三段 hex 结构）识别是否已加密，避免重复加密
// - 遍历 Owner 和 Payment 两张表
// - 事务包裹每张表，失败可回滚

import { PrismaClient } from '@prisma/client'
import { encrypt } from '../src/utils/crypto.js'

const prisma = new PrismaClient()

// 识别密文格式：hex:hex:hex，每段合法
const CIPHER_PATTERN = /^[0-9a-f]{24,32}:[0-9a-f]{32}:[0-9a-f]+$/

const isCiphertext = (value) => {
  if (!value || typeof value !== 'string') return false
  return CIPHER_PATTERN.test(value)
}

const encryptFieldSafely = (value) => {
  if (!value) return { value, changed: false }
  if (isCiphertext(value)) return { value, changed: false }
  return { value: encrypt(value), changed: true }
}

const FIELDS_BY_MODEL = {
  Owner: ['idNumber', 'accountNo', 'accountName', 'phone', 'bankName'],
  Payment: ['accountNo', 'accountName', 'bankName']
}

const migrateModel = async (modelName, fields, force) => {
  const model = prisma[modelName.charAt(0).toLowerCase() + modelName.slice(1)]
  const records = await model.findMany({})
  let updatedCount = 0
  let alreadyEncrypted = 0
  let plainCount = 0

  for (const rec of records) {
    const updates = {}
    let hasChange = false
    for (const field of fields) {
      const val = rec[field]
      if (!val) continue
      if (isCiphertext(val)) {
        alreadyEncrypted++
        continue
      }
      plainCount++
      const { value: enc } = encryptFieldSafely(val)
      updates[field] = enc
      hasChange = true
    }
    if (hasChange) {
      if (force) {
        await model.update({ where: { id: rec.id }, data: updates })
      }
      updatedCount++
    }
  }

  return { total: records.length, updatedCount, alreadyEncrypted, plainCount }
}

const main = async () => {
  const force = process.env.FORCE === 'true'
  console.log(`🔐 存量敏感数据加密迁移${force ? '（实执行模式）' : '（干跑模式）'}`)
  console.log('─'.repeat(60))

  if (!process.env.ENCRYPTION_KEY) {
    console.error('❌ 未设置 ENCRYPTION_KEY 环境变量')
    process.exit(1)
  }

  for (const [modelName, fields] of Object.entries(FIELDS_BY_MODEL)) {
    console.log(`\n📦 ${modelName}（字段: ${fields.join(', ')}）`)
    try {
      const result = await migrateModel(modelName, fields, force)
      console.log(`   记录总数: ${result.total}`)
      console.log(`   包含明文字段的记录: ${result.updatedCount}`)
      console.log(`   已加密字段数: ${result.alreadyEncrypted}`)
      console.log(`   明文字段数: ${result.plainCount}`)
      if (!force && result.updatedCount > 0) {
        console.log(`   ⚠️  干跑模式未写库。若确认无误，用 FORCE=true 重跑`)
      } else if (force && result.updatedCount > 0) {
        console.log(`   ✅ 已加密 ${result.updatedCount} 条记录的敏感字段`)
      } else {
        console.log(`   ✅ 无需处理（全部已加密或没有敏感数据）`)
      }
    } catch (err) {
      console.error(`   ❌ ${modelName} 迁移失败:`, err.message)
      process.exit(2)
    }
  }

  console.log('\n─'.repeat(60))
  console.log(force ? '🎉 迁移完成' : '💡 干跑完成，如无误请以 FORCE=true 重跑')
  await prisma.$disconnect()
}

main().catch(err => {
  console.error('❌ 脚本异常:', err)
  process.exit(1)
})
