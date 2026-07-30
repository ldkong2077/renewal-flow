import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/utils/jwt.js'

const prisma = new PrismaClient()

const required = (name) => {
  const value = process.env[name]
  if (!value) {
    throw new Error(`缺少环境变量 ${name}`)
  }
  return value
}

const main = async () => {
  const tenantName = required('ADMIN_TENANT_NAME')
  const email = required('ADMIN_EMAIL')
  const name = required('ADMIN_NAME')
  const password = required('ADMIN_PASSWORD')
  const tenantCode = process.env.ADMIN_TENANT_CODE || `tenant_${Date.now()}`

  if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('ADMIN_PASSWORD 至少8位，且必须包含大写字母、小写字母和数字')
  }

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    throw new Error(`管理员邮箱已存在: ${email}`)
  }

  const result = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: tenantName,
        code: tenantCode,
        plan: process.env.ADMIN_TENANT_PLAN || 'pro',
        status: 'active'
      }
    })

    const user = await tx.user.create({
      data: {
        email,
        password: await hashPassword(password),
        name,
        role: 'admin',
        status: 'active',
        mustChangePassword: process.env.ADMIN_MUST_CHANGE_PASSWORD !== 'false',
        tenantId: tenant.id
      }
    })

    const adminRole = await tx.role.create({
      data: {
        name: '管理员',
        code: 'admin',
        description: '系统管理员，拥有全部权限',
        isSystem: true,
        tenantId: tenant.id,
        permissions: {
          create: [
            { code: '*', name: '全部权限', module: 'system' }
          ]
        }
      }
    })

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: adminRole.id
      }
    })

    return { tenant, user }
  })

  console.log('✅ 正式管理员创建成功')
  console.log(`   租户: ${result.tenant.name} (${result.tenant.code})`)
  console.log(`   管理员: ${result.user.email}`)
  console.log(`   首次登录强制改密: ${result.user.mustChangePassword ? '是' : '否'}`)
}

main()
  .catch((error) => {
    console.error('❌ 创建管理员失败:', error.message)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
