import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const seed = async () => {
  console.log('🌱 开始初始化种子数据...')

  const password = await bcrypt.hash('Demo1234', 12)

  const tenant = await prisma.tenant.create({
    data: {
      name: '示例公司',
      code: 'demo_tenant',
      plan: 'basic',
      status: 'active'
    }
  })

  const user = await prisma.user.create({
    data: {
      email: 'admin@demo.com',
      password,
      name: '系统管理员',
      role: 'admin',
      status: 'active',
      mustChangePassword: true,
      tenantId: tenant.id
    }
  })

  const adminRole = await prisma.role.create({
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

  await prisma.userRole.create({
    data: {
      userId: user.id,
      roleId: adminRole.id
    }
  })

  const project = await prisma.project.create({
    data: {
      name: '南山区科技园城市更新项目',
      code: 'NS-2024-001',
      type: '城市更新',
      status: 'ongoing',
      area: '深圳市南山区科技园片区',
      description: '南山区科技园片区城市更新项目，涉及住宅、商业及办公物业的征收与补偿',
      startDate: new Date('2024-01-01'),
      tenantId: tenant.id,
      ownerId: user.id,
      members: {
        create: {
          userId: user.id,
          role: 'owner'
        }
      }
    }
  })

  const properties = await Promise.all([
    prisma.property.create({
      data: {
        propertyNo: 'NS-2024-001',
        name: 'A栋住宅楼',
        address: '南山区科技路100号',
        type: '住宅',
        area: 5200,
        landArea: 1800,
        floors: 6,
        structureType: '框架结构',
        usageType: '居住',
        lat: 22.5431,
        lng: 113.9510,
        status: 'negotiating',
        projectId: project.id
      }
    }),
    prisma.property.create({
      data: {
        propertyNo: 'NS-2024-002',
        name: 'B栋商业裙楼',
        address: '南山区科技路101号',
        type: '商业',
        area: 3200,
        landArea: 1200,
        floors: 3,
        structureType: '框架结构',
        usageType: '商业',
        lat: 22.5435,
        lng: 113.9515,
        status: 'signed',
        projectId: project.id
      }
    }),
    prisma.property.create({
      data: {
        propertyNo: 'NS-2024-003',
        name: 'C栋办公楼',
        address: '南山区科技路102号',
        type: '办公',
        area: 4800,
        landArea: 1500,
        floors: 12,
        structureType: '框架剪力墙',
        usageType: '办公',
        lat: 22.5440,
        lng: 113.9505,
        status: 'pending',
        projectId: project.id
      }
    }),
    prisma.property.create({
      data: {
        propertyNo: 'NS-2024-004',
        name: 'D栋工业厂房',
        address: '南山区科技路103号',
        type: '工业',
        area: 8000,
        landArea: 3500,
        floors: 2,
        structureType: '钢结构',
        usageType: '工业',
        lat: 22.5445,
        lng: 113.9520,
        status: 'demolished',
        projectId: project.id
      }
    })
  ])

  const owners = await Promise.all([
    prisma.owner.create({
      data: {
        name: '张伟',
        idType: '身份证',
        idNumber: 'DEMO_ID_001',
        phone: 'DEMO_PHONE_001',
        address: '南山区科技路100号A栋101',
        projectId: project.id,
        propertyId: properties[0].id
      }
    }),
    prisma.owner.create({
      data: {
        name: '李明',
        idType: '身份证',
        idNumber: 'DEMO_ID_002',
        phone: 'DEMO_PHONE_002',
        address: '南山区科技路100号A栋102',
        projectId: project.id,
        propertyId: properties[0].id
      }
    }),
    prisma.owner.create({
      data: {
        name: '王芳',
        idType: '身份证',
        idNumber: 'DEMO_ID_003',
        phone: 'DEMO_PHONE_003',
        address: '南山区科技路101号B栋201',
        projectId: project.id,
        propertyId: properties[1].id
      }
    }),
    prisma.owner.create({
      data: {
        name: '深圳XX科技有限公司',
        idType: '统一社会信用代码',
        idNumber: 'DEMO_USCC_001',
        phone: 'DEMO_PHONE_004',
        address: '南山区科技路102号C栋',
        projectId: project.id,
        propertyId: properties[2].id
      }
    })
  ])

  await Promise.all([
    prisma.agreement.create({
      data: {
        agreementNo: 'XY-2024-001',
        status: 'signed',
        ownerId: owners[0].id,
        propertyId: properties[0].id,
        projectId: project.id,
        buildingArea: 120,
        landArea: 40,
        unitPrice: 35000,
        totalAmount: 4200000,
        signDate: new Date('2024-03-15'),
        signLocation: '南山区拆迁指挥部'
      }
    }),
    prisma.agreement.create({
      data: {
        agreementNo: 'XY-2024-002',
        status: 'draft',
        ownerId: owners[1].id,
        propertyId: properties[0].id,
        projectId: project.id,
        buildingArea: 95,
        landArea: 35,
        unitPrice: 35000,
        totalAmount: 3325000
      }
    }),
    prisma.agreement.create({
      data: {
        agreementNo: 'XY-2024-003',
        status: 'signed',
        ownerId: owners[2].id,
        propertyId: properties[1].id,
        projectId: project.id,
        buildingArea: 200,
        landArea: 80,
        unitPrice: 55000,
        totalAmount: 11000000,
        signDate: new Date('2024-04-20'),
        signLocation: '南山区拆迁指挥部'
      }
    })
  ])

  await Promise.all([
    prisma.survey.create({
      data: {
        surveyNo: 'CH-2024-001',
        surveyType: '房屋测绘',
        surveyDate: new Date('2024-02-10'),
        surveyor: '深圳市测绘院',
        result: '实测面积5200平方米，与产权证一致',
        propertyId: properties[0].id,
        projectId: project.id
      }
    }),
    prisma.survey.create({
      data: {
        surveyNo: 'CH-2024-002',
        surveyType: '土地测绘',
        surveyDate: new Date('2024-02-15'),
        surveyor: '深圳市测绘院',
        result: '实测占地面积1800平方米',
        propertyId: properties[0].id,
        projectId: project.id
      }
    })
  ])

  await Promise.all([
    prisma.negotiation.create({
      data: {
        date: new Date('2024-03-01'),
        content: '与业主张伟进行首次谈判，介绍补偿方案',
        result: '业主对补偿金额有异议，要求提高单价',
        nextStep: '准备周边市场价对比资料',
        nextDate: new Date('2024-03-10'),
        ownerId: owners[0].id,
        projectId: project.id,
        createdBy: user.id
      }
    }),
    prisma.negotiation.create({
      data: {
        date: new Date('2024-03-10'),
        content: '第二次谈判，提供周边市场价对比资料',
        result: '业主同意按现有方案签约',
        nextStep: '安排签约',
        nextDate: new Date('2024-03-15'),
        ownerId: owners[0].id,
        projectId: project.id,
        createdBy: user.id
      }
    })
  ])

  await prisma.tenantQuota.createMany({
    data: [
      { key: 'projects', value: 10, tenantId: tenant.id },
      { key: 'properties', value: 1000, tenantId: tenant.id },
      { key: 'owners', value: 5000, tenantId: tenant.id },
      { key: 'storage_mb', value: 1024, tenantId: tenant.id }
    ]
  })

  // 补偿标准示例（租户级项 + 项目级标准）
  const items = await Promise.all([
    prisma.compensationItem.create({
      data: {
        tenantId: tenant.id,
        name: '房屋主体补偿',
        code: 'main_house',
        category: 'main',
        unit: '元/㎡',
        computeMode: 'by_area',
        sortOrder: 1
      }
    }),
    prisma.compensationItem.create({
      data: {
        tenantId: tenant.id,
        name: '装修补偿',
        code: 'decoration',
        category: 'decoration',
        unit: '元/㎡',
        computeMode: 'by_area',
        sortOrder: 2
      }
    }),
    prisma.compensationItem.create({
      data: {
        tenantId: tenant.id,
        name: '搬迁费',
        code: 'relocation_fee',
        category: 'relocation',
        unit: '元/户',
        computeMode: 'by_unit',
        sortOrder: 3
      }
    }),
    prisma.compensationItem.create({
      data: {
        tenantId: tenant.id,
        name: '临时安置费',
        code: 'temp_housing_fee',
        category: 'temp_housing',
        unit: '元/户',
        computeMode: 'by_unit',
        sortOrder: 4
      }
    }),
    prisma.compensationItem.create({
      data: {
        tenantId: tenant.id,
        name: '签约奖励金',
        code: 'sign_reward',
        category: 'reward',
        unit: '元',
        computeMode: 'fixed',
        sortOrder: 5
      }
    })
  ])

  await prisma.compensationStandard.createMany({
    data: [
      // 住宅
      { itemId: items[0].id, projectId: project.id, propertyType: '住宅', unitPrice: '35000', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[1].id, projectId: project.id, propertyType: '住宅', unitPrice: '1500', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[2].id, projectId: project.id, propertyType: '住宅', unitPrice: '5000', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[3].id, projectId: project.id, propertyType: '住宅', unitPrice: '30000', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[4].id, projectId: project.id, propertyType: '住宅', unitPrice: '50000', effectiveFrom: new Date('2024-01-01') },
      // 商业
      { itemId: items[0].id, projectId: project.id, propertyType: '商业', unitPrice: '55000', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[1].id, projectId: project.id, propertyType: '商业', unitPrice: '2000', effectiveFrom: new Date('2024-01-01') },
      { itemId: items[2].id, projectId: project.id, propertyType: '商业', unitPrice: '10000', effectiveFrom: new Date('2024-01-01') }
    ]
  })

  console.log('✅ 种子数据初始化完成')
  console.log(`   租户: ${tenant.name} (ID: ${tenant.id})`)
  console.log(`   管理员: ${user.email} (密码: Demo1234)`)
  console.log(`   项目: ${project.name}`)
  console.log(`   物业: ${properties.length} 条`)
  console.log(`   业主: ${owners.length} 人`)
}

seed()
  .catch((e) => {
    console.error('❌ 种子数据初始化失败:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
