import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { validateBody } from '../../middleware/validate.js'
import { sendSuccess, AppError } from '../../utils/response.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { SETUP_STEP_IDS, type SetupStepId, type CatalogListKey } from '../../constants/setupDefaults.js'
import { schoolSetupService } from '../../services/schoolSetup.service.js'
import { schoolCatalogService } from '../../services/schoolCatalog.service.js'
import { customFieldService } from '../../services/customField.service.js'
import { schoolProfileService } from '../../services/schoolProfile.service.js'
import { setupTemplateService } from '../../services/setupTemplate.service.js'
import {
  brandingSchema,
  catalogListUpdateSchema,
  catalogResetSchema,
  customFieldSchema,
  customFieldUpdateSchema,
  handoverSchema,
  rolloverSchema,
  schoolProfileSchema,
  setupInitSchema,
  setupTemplateSchema,
  setupTemplateUpdateSchema,
  stepDraftPatchSchema,
  stepOverridesSchema,
  stepsConfigSchema,
  stepStatusSchema,
} from '../../validators/setup.js'

type Handler = (req: AuthRequest) => Promise<unknown>

function handle(fn: Handler, message?: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await fn(req), message)
    } catch (err) {
      next(err)
    }
  }
}

function stepParam(req: AuthRequest): SetupStepId {
  const id = String(req.params.stepId)
  if (!SETUP_STEP_IDS.includes(id as SetupStepId)) throw new AppError(400, `Unknown setup step: ${id}`)
  return id as SetupStepId
}

export const setupRoutes = (() => {
  const router = Router()
  router.get('/', handle((req) => schoolSetupService.get(req)))
  router.get('/steps/:stepId/check', handle((req) => schoolSetupService.validateStep(req, stepParam(req))))
  router.post('/init', validateBody(setupInitSchema), handle((req) => schoolSetupService.init(req, req.body), 'Setup started'))
  router.patch(
    '/steps/:stepId',
    validateBody(stepStatusSchema),
    handle((req) => schoolSetupService.setStepStatus(req, stepParam(req), req.body), 'Step saved'),
  )
  router.patch(
    '/step/:stepNumber',
    validateBody(stepDraftPatchSchema),
    handle((req) => schoolSetupService.saveStepDraft(req, String(req.params.stepNumber), req.body), 'Draft saved'),
  )
  router.post('/reset', handle((req) => schoolSetupService.reset(req), 'Setup reset'))
  router.post(
    '/sample',
    handle((req) => schoolSetupService.loadSample(req, req.body?.preset), 'Sample school data loaded'),
  )
  router.post(
    '/rollover',
    validateBody(rolloverSchema),
    handle((req) => schoolSetupService.rollover(req, req.body), 'Academic year rollover applied'),
  )
  router.put(
    '/overrides',
    validateBody(stepOverridesSchema),
    handle((req) => schoolSetupService.setOverrides(req, req.body.stepOverrides), 'Setup steps updated'),
  )
  router.put(
    '/steps-config',
    validateBody(stepsConfigSchema),
    handle((req) => schoolSetupService.setOverrides(req, req.body.steps), 'Setup steps configuration saved'),
  )
  router.post('/handover', validateBody(handoverSchema), handle((req) => schoolSetupService.handover(req, req.body), 'Setup handed over'))
  router.post('/complete', handle((req) => schoolSetupService.complete(req), 'Setup complete'))
  return router
})()

export const catalogRoutes = (() => {
  const router = Router()
  router.get('/', handle((req) => schoolCatalogService.get(req)))
  router.post(
    '/reset',
    validateBody(catalogResetSchema),
    handle((req) => schoolCatalogService.reset(req, req.body.preset, req.body.keys as CatalogListKey[] | undefined), 'Catalog reset'),
  )
  router.put(
    '/:key',
    validateBody(catalogListUpdateSchema),
    handle((req) => schoolCatalogService.updateList(req, String(req.params.key), req.body.items), 'Catalog saved'),
  )
  return router
})()

export const customFieldRoutes = (() => {
  const router = Router()
  router.post('/', validateBody(customFieldSchema))
  router.put('/:id', validateBody(customFieldUpdateSchema))
  router.use(createEntityRouter(customFieldService))
  return router
})()

export const profileRoutes = (() => {
  const router = Router()
  router.get('/', handle((req) => schoolProfileService.getProfile(req)))
  router.patch('/', validateBody(schoolProfileSchema), handle((req) => schoolProfileService.updateProfile(req, req.body), 'Profile saved'))
  return router
})()

export const brandingRoutes = (() => {
  const router = Router()
  router.get('/', handle((req) => schoolProfileService.getBranding(req)))
  router.patch('/', validateBody(brandingSchema), handle((req) => schoolProfileService.updateBranding(req, req.body), 'Branding saved'))
  router.post('/asset', handle((req) => schoolProfileService.uploadBrandingAsset(req, req.body ?? {}), 'Image uploaded'))
  return router
})()

export const setupTemplateRoutes = (() => {
  const router = Router()
  router.post('/', validateBody(setupTemplateSchema))
  router.put('/:id', validateBody(setupTemplateUpdateSchema))
  router.use(createEntityRouter(setupTemplateService))
  return router
})()
