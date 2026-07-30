import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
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

const SENSITIVE_FIELDS = ['idNumber', 'accountNo', 'accountName']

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
    const authTag = Buffer.from(authTagHex, ENCODING_OUTPUT)
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(authTag)

    let decrypted = decipher.update(encrypted, ENCODING_OUTPUT, ENCODING_INPUT)
    decrypted += decipher.final(ENCODING_INPUT)

    return decrypted
  } catch {
    return ciphertext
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

export const generateEncryptionKey = () => {
  return crypto.randomBytes(32).toString('hex')
}