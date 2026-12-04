import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { resultService } from '../../services/result.service.js'

const router = createEntityRouter(resultService)

export default router
