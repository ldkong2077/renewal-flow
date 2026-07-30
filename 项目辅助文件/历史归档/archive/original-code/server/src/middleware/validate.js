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