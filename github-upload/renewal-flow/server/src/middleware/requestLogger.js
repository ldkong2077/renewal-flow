// 请求日志中间件
const LOG_LEVELS = { error: 0, warn: 1, info: 2, debug: 3 }
const currentLevel = LOG_LEVELS[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'production' ? LOG_LEVELS.info : LOG_LEVELS.debug)

const formatLog = (level, message, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  }
  return JSON.stringify(entry)
}

export const logger = {
  error: (message, meta) => {
    if (currentLevel >= LOG_LEVELS.error) console.error(formatLog('error', message, meta))
  },
  warn: (message, meta) => {
    if (currentLevel >= LOG_LEVELS.warn) console.warn(formatLog('warn', message, meta))
  },
  info: (message, meta) => {
    if (currentLevel >= LOG_LEVELS.info) console.log(formatLog('info', message, meta))
  },
  debug: (message, meta) => {
    if (currentLevel >= LOG_LEVELS.debug) console.log(formatLog('debug', message, meta))
  }
}

export const requestLogger = (req, res, next) => {
  const start = Date.now()
  const requestId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`

  res.on('finish', () => {
    const duration = Date.now() - start
    const meta = {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      ip: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers?.['user-agent']?.substring(0, 100)
    }

    if (res.statusCode >= 500) {
      logger.error(`${req.method} ${req.path} ${res.statusCode}`, meta)
    } else if (res.statusCode >= 400) {
      logger.warn(`${req.method} ${req.path} ${res.statusCode}`, meta)
    } else {
      logger.info(`${req.method} ${req.path} ${res.statusCode}`, meta)
    }
  })

  next()
}