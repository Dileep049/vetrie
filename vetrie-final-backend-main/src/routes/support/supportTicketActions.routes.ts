import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { supportTicketService } from '../../services/supportTicket.service.js'

const router = Router()

router.post('/tickets/:id/resolve', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ticket = await supportTicketService.resolve(req, String(req.params.id), req.body.resolution)
    sendSuccess(res, ticket, 'Ticket resolved')
  } catch (err) {
    next(err)
  }
})

export default router
