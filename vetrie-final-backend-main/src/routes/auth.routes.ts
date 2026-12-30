import { Router } from 'express'
import { authController } from '../controllers/auth.controller.js'
import { validateBody } from '../middleware/validate.js'
import {
  loginSchema,
  studentLoginSchema,
  schoolAccessSchema,
  setupPasswordSchema,
  forgotPasswordSchema,
  verifySchoolCodeSchema,
  changePasswordSchema,
  profileUpdateSchema,
  studentRequestOtpSchema,
  studentVerifyOtpSchema,
} from '../validators/auth.js'
import { authLimiter, refreshLimiter } from '../middleware/rateLimiter.js'
import { authenticate } from '../middleware/auth.js'

const router = Router()

router.get('/school-code/:code', authController.verifySchoolCode)
router.post('/verify-school-code', validateBody(verifySchoolCodeSchema), authController.verifySchoolCode)
router.post('/school-access', authLimiter, validateBody(schoolAccessSchema), authController.verifySchoolAccess)
router.get('/school-portal/:slug', authController.getSchoolPortal)
router.post('/login', authLimiter, validateBody(loginSchema), authController.login)
router.post('/student/login', authLimiter, validateBody(studentLoginSchema), authController.studentLogin)
router.get('/setup-password/verify', authController.verifySetupPasswordToken)
router.post('/setup-password', authLimiter, validateBody(setupPasswordSchema), authController.completePasswordSetup)
router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), authController.forgotPassword)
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
