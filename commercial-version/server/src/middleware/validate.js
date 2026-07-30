import { z } from 'zod'

export const validate = (schemas) => {
  return (req, res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body)
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query)
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params)
      }
      next()
    } catch (error) {
      if (error instanceof z.ZodError) {
        const messages = error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')
        return res.status(400).json({
          code: 400,
          message: `参数校验失败: ${messages}`,
          details: error.issues
        })
      }
      next(error)
    }
  }
}

export const validateBody = (schema) => validate({ body: schema })

export const validateQuery = (schema) => validate({ query: schema })

export const validateParams = (schema) => validate({ params: schema })

/**
 * 分页参数安全解析
 * 将 req.query 中的 page / pageSize 解析为合法整数，防止 NaN / 超大分页 DoS
 * @param {object} query - req.query
 * @param {number} defaultPage - 默认页码
 * @param {number} defaultSize - 默认每页条数
 * @param {number} maxSize - 每页条数上限
 * @returns {{ page: number, pageSize: number }} 安全的分页参数
 */
export const parsePagination = (query, defaultPage = 1, defaultSize = 20, maxSize = 200) => {
  let page = parseInt(query.page, 10)
  let pageSize = parseInt(query.pageSize, 10)

  if (isNaN(page) || page < 1) page = defaultPage
  if (isNaN(pageSize) || pageSize < 1) pageSize = defaultSize
  if (pageSize > maxSize) pageSize = maxSize

  return { page, pageSize }
}