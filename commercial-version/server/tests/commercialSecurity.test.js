import { describe, expect, it } from '@jest/globals'
import fs from 'fs'
import path from 'path'

const readSource = (relativePath) => fs.readFileSync(
  path.join(process.cwd(), relativePath),
  'utf8'
)

describe('商用版安全收口检查', () => {
  it('不应直接暴露 uploads 静态目录，附件下载必须走鉴权接口', () => {
    const indexSource = readSource('src/index.js')
    expect(indexSource).not.toContain("express.static('uploads')")
    expect(indexSource).toContain('/api/attachments')
  })

  it('放款写操作应要求特定角色白名单', () => {
    const paymentSource = readSource('src/routes/payment.js')
    expect(paymentSource).toContain("router.post('/', requireProjectAccess({ allowedRoles: ROLES_APPLY })")
    expect(paymentSource).toContain("router.put('/:id/verify', requireResourceAccess('payment', { allowedRoles: ROLES_VERIFY })")
    expect(paymentSource).toContain("router.put('/:id/confirm', requireResourceAccess('payment', { allowedRoles: ROLES_CONFIRM })")
    expect(paymentSource).toContain("router.put('/:id/cancel', requireResourceAccess('payment', { allowedRoles: ROLES_CANCEL })")
    expect(paymentSource).toContain("router.delete('/:id', requireResourceAccess('payment', { allowedRoles: ROLES_DELETE })")
  })

  it('放款敏感字段应加密落库而非明文', () => {
    const paymentSource = readSource('src/routes/payment.js')
    const cryptoSource = readSource('src/utils/crypto.js')
    expect(paymentSource).toContain('encryptSensitiveFields')
    expect(paymentSource).toContain('decryptAndMaskSensitiveFields')
    expect(cryptoSource).toContain("'phone'")
    expect(cryptoSource).toContain("'bankName'")
  })

  it('放款汇总应走项目访问权限并展示剩余可申请金额', () => {
    const paymentSource = readSource('src/routes/payment.js')
    expect(paymentSource).toContain("router.get('/summary', requireProjectAccess()")
    expect(paymentSource).toContain("where: { projectId, status: 'signed' }")
    expect(paymentSource).toContain('occupiedAmount')
    expect(paymentSource).toContain('remainingAvailable')
  })

  it('已放款记录应通过冲正留痕处理，不应硬删除', () => {
    const paymentSource = readSource('src/routes/payment.js')
    const schemaSource = readSource('prisma/schema.prisma')
    // schema 中定义 PaymentReversal 模型，路由中通过 prisma.paymentReversal 访问
    expect(schemaSource).toContain('model PaymentReversal')
    expect(paymentSource).toContain('paymentReversal')
    expect(paymentSource).toContain('cancelledAt')
    expect(paymentSource).toContain('cancelledBy')
    expect(paymentSource).toContain('cancelReason')
    expect(paymentSource).toContain('已放款记录无法删除，请使用冲正并保留审计记录')
    expect(paymentSource).toContain('deletedAt')
  })

  it('项目交付包导出应走项目权限并默认脱敏敏感字段', () => {
    const projectSource = readSource('src/routes/project.js')
    const authSource = readSource('src/middleware/auth.js')
    expect(authSource).toContain('req.params.projectId || req.params.id')
    expect(projectSource).toContain("router.get('/:id/export', requireProjectAccess()")
    expect(projectSource).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    expect(projectSource).toContain('maskValue(item.idNumber)')
    expect(projectSource).toContain('maskValue(item.accountNo')
    expect(projectSource).toContain("logOperation('project', 'export'")
  })

  it('操作日志导出应要求项目 manager 或 owner 并写入审计日志', () => {
    const logSource = readSource('src/routes/log.js')
    expect(logSource).toContain("router.get('/export', requireProjectAccess({ requireRole: 'manager' })")
    expect(logSource).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    expect(logSource).toContain("logOperation('log', 'export'")
    expect(logSource).toContain('pageSize: 10000')
  })

  it('注册入口应支持关闭公开注册和邀请码校验', () => {
    const authSource = readSource('src/routes/auth.js')
    const composeSource = readSource('../docker-compose.pro.yml')
    expect(authSource).toContain('ALLOW_PUBLIC_REGISTER')
    expect(authSource).toContain('REGISTER_INVITE_CODE')
    expect(authSource).toContain('当前系统已关闭公开注册')
    expect(authSource).toContain('邀请码无效')
    expect(composeSource).toContain('ALLOW_PUBLIC_REGISTER')
    expect(composeSource).toContain('REGISTER_INVITE_CODE')
  })

  it('默认账号应支持首次登录强制改密和正式管理员初始化', () => {
    const schemaSource = readSource('prisma/schema.prisma')
    const authSource = readSource('src/routes/auth.js')
    const seedSource = readSource('prisma/seed.js')
    const packageSource = readSource('package.json')
    expect(schemaSource).toContain('mustChangePassword Boolean @default(false)')
    expect(authSource).toContain('mustChangePassword: user.mustChangePassword')
    expect(authSource).toContain('mustChangePassword: false')
    expect(seedSource).toContain('mustChangePassword: true')
    expect(packageSource).toContain('"admin:create": "node scripts/create-admin.js"')
  })

  it('业主敏感信息应默认脱敏，查看完整信息必须授权并审计', () => {
    const ownerSource = readSource('src/routes/owner.js')
    const cryptoSource = readSource('src/utils/crypto.js')
    expect(cryptoSource).toContain('maskSensitiveFields')
    expect(ownerSource).toContain('decryptAndMaskSensitiveFields')
    expect(ownerSource).toContain("router.get('/:id/sensitive', requireResourceAccess('owner', { requireRole: 'manager' })")
    expect(ownerSource).toContain("logOperation('owner', 'reveal_sensitive'")
  })

  it('工作流配置与启动应要求项目 manager 或 owner', () => {
    const workflowSource = readSource('src/routes/workflow.js')
    expect(workflowSource).toContain("router.post('/', requireProjectAccess({ requireRole: 'manager' })")
    expect(workflowSource).toContain("router.put('/:id', requireResourceAccess('workflow', { requireRole: 'manager' })")
    expect(workflowSource).toContain("router.delete('/:id', requireResourceAccess('workflow', { requireRole: 'manager' })")
    expect(workflowSource).toContain("router.post('/:id/instances', requireResourceAccess('workflow', { requireRole: 'manager' })")
  })
})
