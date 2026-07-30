import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12  // NIST SP 800-38D 规范：AES-GCM 标准 IV 长度为 12 字节
// eslint-disable-next-line no-unused-vars
const LEGACY_IV_LENGTH = 16  // 兼容旧数据（曾使用 16 字节 IV），保留用于未来数据迁移
const ENCODING_INPUT = 'utf8'
const ENCODING_OUTPUT = 'hex'

const getEncryptionKey = () => {
  const key = process.env.ENCRYPTION_KEY
  if (!key) {
    throw new Error('缺少 ENCRYPTION_KEY 环境变量，请设置32字节的加密密钥')
  }
  const keyBuffer = Buffer.from(key, 'hex')
  if (keyBuffer.length !== 32) {
    throw new Error('ENCRYPTION_KEY 必须为32字节（64位十六进制字符串）')
  }
  return keyBuffer
}

const SENSITIVE_FIELDS = ['idNumber', 'accountNo', 'accountName', 'phone', 'bankName']

const maskValue = (value, keepStart = 3, keepEnd = 4) => {
  if (!value) return value
  const text = String(value)
  if (text.length <= keepStart + keepEnd) return `${text.slice(0, 1)}***`
  return `${text.slice(0, keepStart)}${'*'.repeat(Math.min(8, text.length - keepStart - keepEnd))}${text.slice(-keepEnd)}`
}

export const encrypt = (plaintext) => {
  if (!plaintext) return null

  const key = getEncryptionKey()
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  let encrypted = cipher.update(plaintext, ENCODING_INPUT, ENCODING_OUTPUT)
  encrypted += cipher.final(ENCODING_OUTPUT)

  const authTag = cipher.getAuthTag().toString(ENCODING_OUTPUT)

  return `${iv.toString(ENCODING_OUTPUT)}:${authTag}:${encrypted}`
}

export const decrypt = (ciphertext) => {
  if (!ciphertext) return null

  const key = getEncryptionKey()
  const parts = ciphertext.split(':')

  if (parts.length !== 3) {
    return ciphertext
  }

  const [ivHex, authTagHex, encrypted] = parts

  try {
    const iv = Buffer.from(ivHex, ENCODING_OUTPUT)
    // 兼容新旧 IV 长度：新数据 12 字节，旧数据 16 字节
    const authTag = Buffer.from(authTagHex, ENCODING_OUTPUT)
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(authTag)

    let decrypted = decipher.update(encrypted, ENCODING_OUTPUT, ENCODING_INPUT)
    decrypted += decipher.final(ENCODING_INPUT)

    return decrypted
  } catch (error) {
    // 解密失败不应静默返回原文——可能是密钥轮换或数据损坏
    // 记录错误后返回脱敏占位符，避免将密文当作明文展示
    console.error('[crypto] 解密失败:', error.message, { ivLength: ivHex.length / 2 })
    return '[解密失败]'
  }
}

export const encryptSensitiveFields = (data) => {
  if (!data || typeof data !== 'object') return data

  const encrypted = { ...data }
  for (const field of SENSITIVE_FIELDS) {
    if (encrypted[field]) {
      encrypted[field] = encrypt(encrypted[field])
    }
  }
  return encrypted
}

export const decryptSensitiveFields = (data) => {
  if (!data || typeof data !== 'object') return data

  const decrypted = { ...data }
  for (const field of SENSITIVE_FIELDS) {
    if (decrypted[field]) {
      decrypted[field] = decrypt(decrypted[field])
    }
  }
  return decrypted
}

export const maskSensitiveFields = (data) => {
  if (!data || typeof data !== 'object') return data

  return {
    ...data,
    idNumber: maskValue(data.idNumber),
    phone: maskValue(data.phone, 3, 4),
    accountNo: maskValue(data.accountNo, 4, 4),
    accountName: data.accountName ? `${String(data.accountName).slice(0, 1)}***` : data.accountName,
    bankName: data.bankName ? `${String(data.bankName).slice(0, 2)}***` : data.bankName
  }
}

export const decryptAndMaskSensitiveFields = (data) => maskSensitiveFields(decryptSensitiveFields(data))

export const generateEncryptionKey = () => {
  return crypto.randomBytes(32).toString('hex')
}
