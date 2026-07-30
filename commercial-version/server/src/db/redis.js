import Redis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379'

let redis = null

try {
  redis = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 3) return null
      return Math.min(times * 200, 2000)
    },
    lazyConnect: true
  })

  redis.on('connect', () => console.log('✅ Redis 连接成功'))
  redis.on('error', (err) => console.warn('⚠️ Redis 连接失败，部分功能（Token 黑名单、缓存）不可用:', err.message))
} catch {
  console.warn('⚠️ Redis 未配置，部分功能不可用')
}

export default redis