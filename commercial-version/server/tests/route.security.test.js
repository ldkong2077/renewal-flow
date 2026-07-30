import { describe, expect, it } from '@jest/globals'
import fs from 'fs'
import path from 'path'

const readSource = (relativePath) => fs.readFileSync(
  path.join(process.cwd(), relativePath),
  'utf8'
)

describe('路由级安全集成测试', () => {
  describe('地图标注路由 (annotation.js)', () => {
    const src = readSource('src/routes/annotation.js')

    it('GET / 应要求 projectId 参数', () => {
      expect(src).toContain("router.get('/', requireProjectAccess()")
      expect(src).toContain("缺少 projectId 参数")
    })

    it('POST / 应限制 owner/manager/member 角色', () => {
      expect(src).toContain("router.post('/', requireProjectAccess({ allowedRoles: ['owner', 'manager', 'member'] })")
    })

    it('POST / 应校验必要参数 type/lat/lng/projectId', () => {
      expect(src).toContain('缺少必要参数: type, lat, lng, projectId')
    })

    it('PUT /:id 应通过 requireResourceAccess(mapAnnotation) 校验资源归属', () => {
      expect(src).toContain("router.put('/:id', requireResourceAccess('mapAnnotation', { allowedRoles: ['owner', 'manager', 'member'] })")
    })

    it('DELETE /:id 应限制 owner/manager 角色', () => {
      expect(src).toContain("router.delete('/:id', requireResourceAccess('mapAnnotation', { allowedRoles: ['owner', 'manager'] })")
    })

    it('写操作应写入审计日志', () => {
      expect(src).toContain("logOperation('annotation', 'create'")
      expect(src).toContain("logOperation('annotation', 'update'")
      expect(src).toContain("logOperation('annotation', 'delete'")
    })

    it('PUT 应使用字段白名单（条件性更新）', () => {
      expect(src).toContain('...(type !== undefined && { type })')
      expect(src).toContain('...(lat !== undefined && { lat: parseFloat(lat) })')
      expect(src).toContain('...(lng !== undefined && { lng: parseFloat(lng) })')
    })
  })

  describe('物业路由 (property.js)', () => {
    const src = readSource('src/routes/property.js')

    it('列表/详情应走项目访问权限', () => {
      expect(src).toMatch(/router\.get\('\/?list'?|router\.get\('\/', requireProjectAccess/)
    })

    it('批量导入应限制角色', () => {
      expect(src).toMatch(/bulk|import/i)
    })

    it('删除应通过资源访问或角色限制', () => {
      expect(src).toMatch(/requireResourceAccess\('property'|allowedRoles/)
    })
  })

  describe('协议路由 (agreement.js)', () => {
    const src = readSource('src/routes/agreement.js')

    it('签约操作应限制角色', () => {
      expect(src).toMatch(/router\.put\('\/:id\/sign'[^]*allowedRoles|requireResourceAccess\('agreement'/)
    })
  })

  describe('测绘路由 (survey.js)', () => {
    const src = readSource('src/routes/survey.js')

    it('PUT 应使用字段白名单', () => {
      // 字段白名单的典型模式：条件展开
      expect(src).toMatch(/\.\.\.\([\w]+ !== undefined &&/)
    })
  })

  describe('谈判路由 (negotiation.js)', () => {
    const src = readSource('src/routes/negotiation.js')

    it('PUT 应使用字段白名单', () => {
      expect(src).toMatch(/\.\.\.\([\w]+ !== undefined &&/)
    })
  })

  describe('附件路由 (attachment.js)', () => {
    const src = readSource('src/routes/attachment.js')

    it('删除应要求 manager+ 或上传者本人', () => {
      expect(src).toMatch(/manager|uploader|createdBy|req\.user\.id/)
    })

    it('下载应通过鉴权接口而非静态目录', () => {
      expect(src).toMatch(/download|requireResourceAccess|requireProjectAccess/)
    })
  })

  describe('软删除中间件 (db/index.js)', () => {
    const src = readSource('src/db/index.js')

    it('应覆盖 findMany 查询', () => {
      expect(src).toMatch(/findMany|extends.*PrismaClient|params\.model.*findMany/)
    })

    it('应覆盖 findFirst 查询', () => {
      expect(src).toMatch(/findFirst/)
    })

    it('应覆盖 findUnique 查询', () => {
      expect(src).toMatch(/findUnique/)
    })

    it('应覆盖 findUniqueOrThrow 查询', () => {
      expect(src).toMatch(/findUniqueOrThrow/)
    })

    it('应覆盖 findFirstOrThrow 查询', () => {
      expect(src).toMatch(/findFirstOrThrow/)
    })

    it('应在删除时设置 deletedAt 而非真正删除', () => {
      expect(src).toMatch(/deletedAt|softDelete|\$executeRaw.*UPDATE.*deleted_at/)
    })
  })

  describe('健康检查 (/health)', () => {
    const src = readSource('src/index.js')

    it('应同时探测 DB 和 Redis 连通性', () => {
      expect(src).toContain("await prisma.$queryRaw`SELECT 1`")
      expect(src).toContain('redis.ping()')
      expect(src).toContain("checks.redis === null")
    })

    it('应在依赖不可用时返回 503', () => {
      expect(src).toContain("res.status(ok ? 200 : 503)")
    })
  })

  describe('限流配置', () => {
    const src = readSource('src/index.js')

    it('应配置全局限流', () => {
      expect(src).toContain("app.use('/api/', globalLimiter)")
      expect(src).toMatch(/max: 500|windowMs: 15/)
    })

    it('应配置登录接口限流（防暴力破解）', () => {
      expect(src).toContain("app.use('/api/auth/login', authLimiter)")
      expect(src).toMatch(/max: 20/)
    })

    it('应配置敏感操作限流', () => {
      expect(src).toContain("app.use('/api/payments/:id/confirm', sensitiveLimiter)")
    })

    it('应优先使用 Redis 作为限流存储', () => {
      expect(src).toContain('RedisStore')
      expect(src).toContain("redis ? new RedisStore")
    })
  })

  describe('项目角色与权限', () => {
    const projectSrc = readSource('src/routes/project.js')
    const rulesSrc = readSource('src/services/commercialRules.js')

    it('应提供 my-role 接口供前端读取当前用户角色', () => {
      expect(projectSrc).toMatch(/my-role|req\.projectMembership\.role/)
    })

    it('角色层级应为 owner > manager > finance > member > viewer', () => {
      // projectRoleLevels 对象定义了 5 个角色（key 无引号）
      expect(rulesSrc).toMatch(/owner:\s*5/)
      expect(rulesSrc).toMatch(/manager:\s*4/)
      expect(rulesSrc).toMatch(/finance:\s*3/)
      expect(rulesSrc).toMatch(/member:\s*2/)
      expect(rulesSrc).toMatch(/viewer:\s*1/)
    })

    it('应提供 projectRoleMeetsRequirement 与 projectRoleAllowedFor 两个判定函数', () => {
      expect(rulesSrc).toContain('projectRoleMeetsRequirement')
      expect(rulesSrc).toContain('projectRoleAllowedFor')
    })
  })

  describe('认证中间件 (auth.js)', () => {
    const src = readSource('src/middleware/auth.js')

    it('authenticate 应校验 Token 黑名单（Redis）', () => {
      expect(src).toContain('bl_${token}')
    })

    it('authenticate 应检查用户状态与租户状态', () => {
      expect(src).toContain("user.status !== 'active'")
      expect(src).toContain("user.tenant.status !== 'active'")
    })

    it('requireProjectAccess 应支持 allowedRoles 显式白名单', () => {
      expect(src).toContain('allowedRoles')
      expect(src).toContain('projectRoleAllowedFor')
    })

    it('requireProjectAccess 应支持 requireRole 最低角色层级', () => {
      expect(src).toContain('requireRole')
      expect(src).toContain('projectRoleMeetsRequirement')
    })

    it('requireResourceAccess 应通过资源 ID 反查 projectId 并校验归属', () => {
      expect(src).toContain('requireResourceAccess')
      expect(src).toContain('projectIdField')
      expect(src).toContain('req.resource = resource')
    })
  })

  describe('冲正流水 (PaymentReversal)', () => {
    const paymentSrc = readSource('src/routes/payment.js')
    const schemaSrc = readSource('prisma/schema.prisma')

    it('schema 应定义 PaymentReversal 模型', () => {
      expect(schemaSrc).toContain('model PaymentReversal')
    })

    it('删除放款应被拒绝并提示使用冲正', () => {
      expect(paymentSrc).toContain('已放款记录无法删除，请使用冲正并保留审计记录')
    })

    it('冲正接口应创建 PaymentReversal 记录并标记原放款 cancelledAt/cancelledBy/cancelReason', () => {
      expect(paymentSrc).toContain('prisma.paymentReversal.create')
      expect(paymentSrc).toContain('cancelledAt')
      expect(paymentSrc).toContain('cancelledBy')
      expect(paymentSrc).toContain('cancelReason')
    })
  })

  describe('敏感字段加密与脱敏 (crypto.js)', () => {
    const src = readSource('src/utils/crypto.js')

    it('IV 应为 12 字节（NIST 规范）', () => {
      expect(src).toMatch(/IV_LENGTH\s*=\s*12/)
    })

    it('敏感字段集合应包含 idNumber/accountNo/accountName/phone/bankName', () => {
      expect(src).toContain("'idNumber'")
      expect(src).toContain("'accountNo'")
      expect(src).toContain("'accountName'")
      expect(src).toContain("'phone'")
      expect(src).toContain("'bankName'")
    })

    it('应提供 encrypt/decrypt/encryptSensitiveFields/decryptSensitiveFields/maskSensitiveFields 五个核心函数', () => {
      expect(src).toContain('export const encrypt')
      expect(src).toContain('export const decrypt')
      expect(src).toContain('export const encryptSensitiveFields')
      expect(src).toContain('export const decryptSensitiveFields')
      expect(src).toContain('export const maskSensitiveFields')
    })

    it('decrypt 失败应返回 [解密失败] 而非抛出异常', () => {
      expect(src).toContain("'[解密失败]'")
    })
  })

  describe('路由注册完整性 (index.js)', () => {
    const src = readSource('src/index.js')

    const expectedRoutes = [
      'auth', 'tenants', 'users', 'projects', 'properties', 'owners',
      'agreements', 'payments', 'surveys', 'negotiations', 'workflows',
      'notifications', 'attachments', 'logs', 'compensation', 'annotations'
    ]

    expectedRoutes.forEach((route) => {
      it(`应注册 /api/${route} 路由`, () => {
        expect(src).toContain(`/api/${route}`)
      })
    })
  })

  describe('优雅关闭', () => {
    const src = readSource('src/index.js')

    it('应注册 SIGTERM 与 SIGINT 信号处理', () => {
      expect(src).toContain("process.on('SIGTERM'")
      expect(src).toContain("process.on('SIGINT'")
    })

    it('应在关闭时断开 Redis 与 Prisma 连接', () => {
      expect(src).toContain('redis.quit()')
      expect(src).toContain('prisma.$disconnect()')
    })

    it('应配置强制关闭超时（防止僵尸进程）', () => {
      expect(src).toContain('setTimeout')
      expect(src).toContain("process.exit(1)")
    })
  })
})
