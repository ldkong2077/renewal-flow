export const mockUser = {
  id: 'user-001',
  email: 'test@example.com',
  password: '$2a$12$hashedpasswordplaceholder',
  name: '测试用户',
  avatar: null,
  status: 'active',
  tenantId: 'tenant-001',
  lastLoginAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date()
}

export const mockTenant = {
  id: 'tenant-001',
  name: '测试拆迁公司',
  code: 'T001',
  plan: 'basic',
  status: 'active',
  expiresAt: null
}

export const mockProject = {
  id: 'project-001',
  name: '城北旧改项目',
  code: 'CB-2024',
  tenantId: 'tenant-001'
}

export const mockOwner = {
  id: 'owner-001',
  name: '张三',
  idNumber: '320106199001011234',
  phone: '13800138000',
  accountNo: '6222021234567890123',
  accountName: '张三',
  bankName: '中国工商银行',
  projectId: 'project-001'
}

export const mockProperty = {
  id: 'property-001',
  name: '城北路88号301室',
  address: '城北路88号301室',
  projectId: 'project-001',
  status: 'pending'
}

export const mockSurvey = {
  id: 'survey-001',
  propertyId: 'property-001',
  area: 85.6
}

export const mockDraftAgreement = {
  id: 'agreement-001',
  agreementNo: 'XC-202405-0001',
  ownerId: 'owner-001',
  propertyId: 'property-001',
  projectId: 'project-001',
  totalAmount: 856000,
  buildingArea: 85.6,
  status: 'draft',
  signDate: null,
  signLocation: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  owner: {
    id: 'owner-001',
    idNumber: '320106199001011234',
    accountNo: '6222021234567890123',
    bankName: '中国工商银行',
    accountName: '张三'
  },
  property: {
    id: 'property-001',
    surveys: [{ id: 'survey-001' }]
  }
}

export const mockSignedAgreement = {
  ...mockDraftAgreement,
  status: 'signed',
  signDate: new Date('2024-05-15'),
  signLocation: '项目指挥部'
}

export const mockDraftAgreementNoAmount = {
  ...mockDraftAgreement,
  id: 'agreement-002',
  totalAmount: 0
}

export const mockDraftAgreementNoIdNumber = {
  ...mockDraftAgreement,
  id: 'agreement-003',
  owner: { ...mockDraftAgreement.owner, idNumber: null }
}

export const mockDraftAgreementNoBankInfo = {
  ...mockDraftAgreement,
  id: 'agreement-004',
  owner: { ...mockDraftAgreement.owner, accountNo: null, bankName: null }
}

export const mockDraftAgreementNoSurvey = {
  ...mockDraftAgreement,
  id: 'agreement-005',
  property: { id: 'property-001', surveys: [] }
}

export const mockPendingPayment = {
  id: 'payment-001',
  voucherNo: 'FK-202405-0001',
  agreementId: 'agreement-001',
  ownerId: 'owner-001',
  projectId: 'project-001',
  amount: 500000,
  status: 'pending',
  payDate: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  agreement: {
    id: 'agreement-001',
    status: 'signed',
    agreementNo: 'XC-202405-0001',
    totalAmount: 856000
  }
}

export const mockPaidPayment = {
  ...mockPendingPayment,
  id: 'payment-002',
  status: 'paid',
  payDate: new Date('2024-06-01')
}

export const mockPendingPaymentUnsignedAgreement = {
  ...mockPendingPayment,
  id: 'payment-003',
  agreement: {
    id: 'agreement-002',
    status: 'draft',
    agreementNo: 'XC-202405-0002',
    totalAmount: 500000
  }
}