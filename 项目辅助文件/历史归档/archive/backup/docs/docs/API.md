# 拆迁管理云端版 - API 接口文档

## 📌 接口说明

- 基础路径：`http://{host}:{port}/api`
- 所有请求需要在 Header 中携带 Token
- 所有响应格式统一为 `{ code, message, data }`

## 🔐 认证接口

### 登录

```
POST /api/auth/login
```

**请求体**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**响应**
```json
{
  "code": 0,
  "message": "登录成功",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiJ9...",
    "user": {
      "id": "xxx",
      "email": "user@example.com",
      "name": "张三"
    },
    "tenant": {
      "id": "xxx",
      "name": "某某公司",
      "plan": "basic"
    },
    "permissions": ["*"]
  }
}
```

---

### 注册

```
POST /api/auth/register
```

**请求体**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "name": "张三",
  "tenantName": "某某公司"
}
```

---

### 获取当前用户

```
GET /api/auth/me
```

**响应**
```json
{
  "code": 0,
  "data": {
    "user": { "id", "email", "name", "avatar" },
    "tenant": { "id", "name", "plan", "expiresAt" },
    "permissions": ["*"]
  }
}
```

---

## 📁 项目接口

### 获取项目列表

```
GET /api/projects?status=ongoing&page=1&pageSize=20
```

**响应**
```json
{
  "code": 0,
  "data": {
    "list": [
      {
        "id": "xxx",
        "name": "XX村城市更新项目",
        "code": "PROJECT001",
        "type": "城市更新",
        "status": "ongoing",
        "owner": { "id": "xxx", "name": "张三" },
        "propertyCount": 100,
        "agreementCount": 50,
        "memberCount": 5
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 10,
      "totalPages": 1
    }
  }
}
```

---

### 创建项目

```
POST /api/projects
```

**请求体**
```json
{
  "name": "XX村城市更新项目",
  "code": "PROJECT001",
  "type": "城市更新",
  "area": "深圳市南山区",
  "description": "项目描述",
  "startDate": "2024-01-01",
  "endDate": "2025-12-31"
}
```

---

### 获取项目详情

```
GET /api/projects/:id
```

---

### 获取项目统计

```
GET /api/projects/:id/stats
```

**响应**
```json
{
  "code": 0,
  "data": {
    "propertyCount": 100,
    "ownerCount": 80,
    "agreementCount": 50,
    "signedCount": 45,
    "propertyStatusCount": {
      "unsigned": 50,
      "negotiating": 5,
      "signed": 45
    },
    "totalCompensation": 45000000,
    "totalBuildingArea": 15000,
    "avgCompensation": 1000000,
    "totalPaidAmount": 30000000
  }
}
```

---

## 🏠 物业接口

### 获取物业列表

```
GET /api/properties?projectId=xxx&status=signed&page=1&pageSize=20
```

**响应**
```json
{
  "code": 0,
  "data": {
    "list": [
      {
        "id": "xxx",
        "name": "物业名称",
        "address": "详细地址",
        "area": 500.5,
        "landArea": 300.0,
        "floors": 6,
        "structureType": "框架",
        "usageType": "住宅",
        "status": "signed",
        "owners": [{ "id": "xxx", "name": "张三" }],
        "agreementCount": 1
      }
    ],
    "pagination": { "page": 1, "pageSize": 20, "total": 100 }
  }
}
```

---

### 创建物业

```
POST /api/properties
```

**请求体**
```json
{
  "projectId": "xxx",
  "name": "物业名称",
  "address": "详细地址",
  "area": 500.5,
  "landArea": 300.0,
  "floors": 6,
  "structureType": "框架",
  "usageType": "住宅",
  "status": "unsigned"
}
```

---

### 批量导入物业

```
POST /api/properties/bulk
```

**请求体**
```json
{
  "projectId": "xxx",
  "properties": [
    { "name": "物业1", "address": "地址1", "area": 500 },
    { "name": "物业2", "address": "地址2", "area": 600 }
  ]
}
```

---

## 👤 业主接口

### 获取业主列表

```
GET /api/owners?projectId=xxx&search=张三
```

---

### 创建业主

```
POST /api/owners
```

**请求体**
```json
{
  "projectId": "xxx",
  "propertyId": "xxx",
  "name": "张三",
  "idType": "身份证",
  "idNumber": "440301199001011234",
  "phone": "13800138000",
  "address": "详细地址",
  "bankName": "中国银行",
  "accountNo": "6217007200012345678",
  "accountName": "张三"
}
```

---

## 📝 协议接口

### 获取协议列表

```
GET /api/agreements?projectId=xxx&status=signed
```

---

### 创建协议

```
POST /api/agreements
```

**请求体**
```json
{
  "projectId": "xxx",
  "ownerId": "xxx",
  "propertyId": "xxx",
  "buildingArea": 500.5,
  "unitPrice": 10000,
  "totalAmount": 5005000,
  "terms": {
    "cash": 2000000,
    "exchange": 3005000,
    "others": []
  }
}
```

---

### 签署协议

```
PUT /api/agreements/:id/sign
```

**请求体**
```json
{
  "signDate": "2024-06-01",
  "signLocation": "XX会议室"
}
```

---

## 💰 放款接口

### 获取放款列表

```
GET /api/payments?projectId=xxx&status=pending
```

---

### 创建放款申请

```
POST /api/payments
```

**请求体**
```json
{
  "projectId": "xxx",
  "agreementId": "xxx",
  "amount": 2000000,
  "method": "银行转账",
  "accountNo": "6217007200012345678",
  "bankName": "中国银行",
  "accountName": "张三"
}
```

---

### 确认放款

```
PUT /api/payments/:id/confirm
```

**请求体**
```json
{
  "payDate": "2024-06-15"
}
```

---

## 🔔 通知接口

### 获取通知列表

```
GET /api/notifications?isRead=false
```

---

### 标记已读

```
PUT /api/notifications/:id/read
```

---

### 全部标记已读

```
PUT /api/notifications/read-all
```

---

## 📋 日志接口

### 获取操作日志

```
GET /api/logs?projectId=xxx&module=property&startDate=2024-01-01
```

**响应**
```json
{
  "code": 0,
  "data": {
    "list": [
      {
        "id": "xxx",
        "module": "property",
        "action": "create",
        "targetType": "property",
        "targetId": "xxx",
        "detail": "新增物业: XXX",
        "user": { "name": "张三" },
        "createdAt": "2024-01-01T10:00:00Z"
      }
    ],
    "pagination": { "page": 1, "pageSize": 50, "total": 100 }
  }
}
```

---

## ❌ 错误码说明

| 错误码 | 说明 |
|--------|------|
| 0 | 成功 |
| 400 | 请求参数错误 |
| 401 | 未登录或 Token 过期 |
| 403 | 无权限访问 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |