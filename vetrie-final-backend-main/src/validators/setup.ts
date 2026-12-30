import { z } from 'zod'
import { CATALOG_LIST_KEYS, SETUP_STEP_IDS } from '../constants/setupDefaults.js'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a #RRGGBB colour')

export const stepConfigSchema = z.object({
  id: z.enum(SETUP_STEP_IDS),
  enabled: z.boolean().default(true),
  required: z.boolean().default(true),
  locked: z.boolean().optional(),
  order: z.number().int().min(0),
})

export const setupTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  tenantId: z.string().optional(),
  steps: z.array(stepConfigSchema).min(1),
  catalogPreset: z.string().default('default'),
  defaults: z.record(z.unknown()).optional(),
  isDefault: z.boolean().optional(),
})

export const setupTemplateUpdateSchema = setupTemplateSchema.partial()

export const setupInitSchema = z.object({
  templateId: z.string().optional(),
  schoolId: z.string().optional(),
  tenantId: z.string().optional(),
  restart: z.boolean().optional(),
})

export const stepStatusSchema = z.object({
  status: z.enum(['done', 'skipped', 'pending']),
  currentStepId: z.enum(SETUP_STEP_IDS).optional(),
})

export const stepDraftPatchSchema = z.object({
  draft: z.record(z.unknown()).optional(),
  markCompleted: z.boolean().optional(),
  currentStepId: z.enum(SETUP_STEP_IDS).optional(),
})

export const rolloverSchema = z.object({
  sourceYearId: z.string().min(1),
  targetLabel: z.string().min(1),
  divisions: z.array(
    z.object({
      divisionId: z.string().min(1),
      enabled: z.boolean().default(true),
      grades: z.array(
        z.object({
          gradeId: z.string().min(1),
          enabled: z.boolean().default(true),
          coordinatorId: z.string().optional(),
          sections: z.array(
            z.object({
              sectionId: z.string().min(1),
              enabled: z.boolean().default(true),
              classTeacherIds: z.array(z.string()).optional(),
            }),
          ),
        }),
      ),
    }),
  ),
  terms: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1),
        start: z.string().min(1),
        end: z.string().min(1),
      }),
    )
    .optional(),
})

export const stepOverridesSchema = z.object({
  stepOverrides: z.array(
    z.object({
      id: z.enum(SETUP_STEP_IDS),
      enabled: z.boolean().optional(),
      required: z.boolean().optional(),
      locked: z.boolean().optional(),
      order: z.number().int().min(0).optional(),
    }),
  ),
})

export const stepsConfigSchema = z.object({
  steps: z.array(
    z.object({
      id: z.enum(SETUP_STEP_IDS).optional(),
      stepKey: z.enum(SETUP_STEP_IDS).optional(),
      enabled: z.boolean().optional(),
      required: z.boolean().optional(),
      locked: z.boolean().optional(),
      order: z.number().int().min(0).optional(),
    }),
  ),
})

export const handoverSchema = z.object({
  handedOverTo: z.string().optional(),
})

export const catalogItemSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(120),
  code: z.string().trim().max(40).optional(),
  active: z.boolean().default(true),
  order: z.number().int().min(0).optional(),
  meta: z.record(z.unknown()).optional(),
})

export const catalogListUpdateSchema = z.object({
  items: z.array(catalogItemSchema),
})

export const catalogResetSchema = z.object({
  preset: z.string().default('default'),
  keys: z.array(z.enum(CATALOG_LIST_KEYS)).optional(),
})

export const schoolProfileSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  email: z.string().trim().email().max(255).optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(400).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  principalName: z.string().trim().max(120).optional(),
  board: z.string().max(80).optional(),
  principalId: z.string().optional(),
  vicePrincipalId: z.string().optional(),
  lowerHead: z.object({ staffId: z.string().optional(), title: z.string().optional() }).optional(),
  upperCoordinatorId: z.string().optional(),
})

export const brandingSchema = z.object({
  appName: z.string().trim().max(60).optional(),
  logoUrl: z.string().max(500).optional(),
  faviconUrl: z.string().max(500).optional(),
  campusImageUrl: z.string().max(500).optional(),
  palette: z
    .object({ primary: hex.optional(), secondary: hex.optional(), tertiary: hex.optional() })
    .optional(),
  themeId: z.string().optional(),
})

export const customFieldSchema = z.object({
  entity: z.enum(['division', 'grade', 'section', 'room', 'block', 'subject', 'academicYear']),
  key: z.string().trim().max(60).optional(),
  label: z.string().trim().min(1).max(120),
  type: z.enum(['text', 'number', 'select', 'multiselect', 'date', 'boolean']).default('text'),
  options: z.array(z.string()).default([]),
  required: z.boolean().default(false),
  order: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
})

export const customFieldUpdateSchema = customFieldSchema.partial()
