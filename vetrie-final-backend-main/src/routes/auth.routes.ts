import { Router } from 'express'
import { authController } from '../controllers/auth.controller.js'
import { validateBody } from '../middleware/validate.js'
import { loginSchema, changePasswordSchema, profileUpdateSchema, studentRequestOtpSchema, studentVerifyOtpSchema } from '../validators/auth.js'
import { authLimiter, refreshLimiter } from '../middleware/rateLimiter.js'
import { authenticate } from '../middleware/auth.js'

const router = Router()

router.post('/login', authLimiter, validateBody(loginSchema), authController.login)
router.post('/change-password', authenticate, authLimiter, validateBody(changePasswordSchema), authController.changePassword)
router.post('/student/request-otp', authLimiter, validateBody(studentRequestOtpSchema), authController.requestStudentOtp)
router.post('/student/verify-otp', authLimiter, validateBody(studentVerifyOtpSchema), authController.verifyStudentOtp)
router.post('/refresh', refreshLimiter, authController.refresh)
router.post('/logout', authenticate, authController.logout)
router.get('/me', authenticate, authController.me)
router.get('/profile', authenticate, authController.getProfile)
router.patch('/profile', authenticate, validateBody(profileUpdateSchema), authController.updateProfile)
router.get('/profile/activity', authenticate, authController.getActivity)
router.post('/profile/avatar', authenticate, authController.uploadAvatar)
router.delete('/profile/avatar', authenticate, authController.removeAvatar)

export default router
