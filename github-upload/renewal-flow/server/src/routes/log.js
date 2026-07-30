// 操作日志路由
import express from 'express'
import { authenticate } from '../middleware/auth.js'
import { getOperationLogs } from '../services/logService.js'

const router = express.Router()

router.use(authenticate)

/**
 * GET /api/logs
 * 获取操作日志
 */
router.get('/', async (req, res, next) => {
  try {
    const { projectId, module, startDate, endDate, page = 1, pageSize = 50 } = req.query

    // 如果没有指定项目ID，使用当前项目
    if (projectId) {
      req.params.projectId = projectId
    }

    const result = await getOperationLogs({
      projectId,
      module,
      startDate,
      endDate,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    })

    res.json({
      code: 0,
      data: {
        list: result.logs,
        pagination: {
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          total: result.total
        }
      }
    })
  } catch (error) {
    next(error)
  }
})

export default router