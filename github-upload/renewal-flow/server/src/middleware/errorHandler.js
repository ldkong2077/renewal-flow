// Copyright (C) 2026 ldkong2077
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

// 统一错误处理中间件
import { logger } from './requestLogger.js'

export const errorHandler = (err, req, res, _next) => {
  const requestId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`

  logger.error('Unhandled error', {
    requestId,
    message: err.message,
    stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined,
    path: req.path,
    method: req.method
  })

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      code: 401,
      message: '无效的认证令牌'
    })
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      code: 401,
      message: '认证令牌已过期'
    })
  }

  if (err.name === 'ForbiddenError') {
    return res.status(403).json({
      code: 403,
      message: err.message || '没有权限访问此资源'
    })
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      code: 400,
      message: err.message,
      details: err.details
    })
  }

  if (err.issues) {
    const messages = err.issues.map(i => i.message).join('; ')
    return res.status(400).json({
      code: 400,
      message: messages || '请求参数有误'
    })
  }

  if (err.statusCode) {
    return res.status(err.statusCode).json({
      code: err.statusCode,
      message: err.message
    })
  }

  res.status(500).json({
    code: 500,
    message: process.env.NODE_ENV === 'production'
      ? '服务器内部错误'
      : err.message
  })
}

export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.statusCode = statusCode
    this.name = 'AppError'
  }
}

export class ForbiddenError extends Error {
  constructor(message = '没有权限访问此资源') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export class ValidationError extends Error {
  constructor(message, details = null) {
    super(message)
    this.name = 'ValidationError'
    this.details = details
  }
}