// JWT 工具函数
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'

const JWT_SECRET = process.env.JWT_SECRET
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

if (!JWT_SECRET) {
  console.error('❌ 缺少 JWT_SECRET 环境变量，服务无法启动')
  process.exit(1)
}

/**
 * 生成 JWT Token
 */
export const generateToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })
}

/**
 * 验证 JWT Token
 */
export const verifyToken = (token) => {
  return jwt.verify(token, JWT_SECRET)
}

/**
 * 哈希密码
 */
export const hashPassword = async (password) => {
  return bcrypt.hash(password, 12)
}

/**
 * 验证密码
 */
export const verifyPassword = async (password, hash) => {
  return bcrypt.compare(password, hash)
}

/**
 * 生成随机字符串
 */
export const generateRandomString = (length = 32) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}