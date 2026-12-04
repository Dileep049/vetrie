import { Router } from 'express'
import { sendSuccess } from '../../utils/response.js'
import { faqService } from '../../services/faq.service.js'

const router = Router()

router.get('/', (_req, res) => {
  sendSuccess(res, faqService.list())
})

export default router
