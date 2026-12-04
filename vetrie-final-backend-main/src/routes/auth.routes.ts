import { Router } from 'express'
import { authController } from '../controllers/auth.controller.js'
import { validateBody } from '../middleware/validate.js'
import { loginSchema, studentRequestOtpSchema, studentVerifyOtpSchema } from '../validators/auth.js'
import { authLimiter } from '../middleware/rateLimiter.js'
import { authenticate } from '../middleware/auth.js'

const router = Router()

router.post('/login', authLimiter, validateBody(loginSchema), authController.login)
router.post('/student/request-otp', authLimiter, validateBody(studentRequestOtpSchema), authController.requestStudentOtp)
router.post('/student/verify-otp', authLimiter, validateBody(studentVerifyOtpSchema), authController.verifyStudentOtp)
router.post('/refresh', authLimiter, authController.refresh)
router.post('/logout', authenticate, authController.logout)
router.get('/me', authenticate, authController.me)
router.post('/profile/avatar', authenticate, authController.uploadAvatar)
router.delete('/profile/avatar', authenticate, authController.removeAvatar)

export default router
