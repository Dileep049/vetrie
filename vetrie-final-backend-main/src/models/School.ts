import { model } from 'mongoose'
import { defineTenantScopedSchema } from './base.js'

export interface IEmbedTheme {
  primaryColor?: string
  logoUrl?: string
  welcomeText?: string
}

export interface INotificationChannelFlags {
  inApp: boolean
  email: boolean
  sms: boolean
}

export interface ISchoolNotificationSettings {
  studentAbsent: INotificationChannelFlags
  lowAttendance: INotificationChannelFlags
  parentLeaveUpdates: INotificationChannelFlags
  facultyReminders: INotificationChannelFlags
  hrLeave: INotificationChannelFlags
  hrExit: INotificationChannelFlags
  hrHiring: INotificationChannelFlags
  lowAttendanceThreshold: number
  facultyReminderHour: number
}

export interface ISchoolBranding {
  appName?: string
  logoUrl?: string
  faviconUrl?: string
  campusImageUrl?: string
  palette?: { primary?: string; secondary?: string; tertiary?: string }
  themeId?: string
}

export interface ISchoolLowerHead {
  staffId?: string
  title?: string
}

export interface ISchool {
  id: string
  tenantId: string
  tenantName?: string
  name: string
  slug: string
  code: string
  email: string
  schoolLoginEmail?: string
  schoolPasswordHash?: string
  phone: string
  address: string
  city: string
  state: string
  country: string
  countryCode?: string
  stateCode?: string
  cityId?: string
  pincode: string
  principalName: string
  adminUserId?: string
  adminName?: string
  invitationStatus?: 'pending' | 'sent' | 'failed' | 'accepted'
  invitationSentAt?: string
  invitationError?: string
  status: 'active' | 'inactive' | 'pending' | 'suspended'
  studentCount: number
  staffCount: number
  establishedYear?: number
  board?: string
  logo?: string
  embedEnabled?: boolean
  embedPublicKey?: string
  embedAllowedOrigins?: string[]
  embedTheme?: IEmbedTheme
  notificationSettings?: ISchoolNotificationSettings
  principalId?: string
  vicePrincipalId?: string
  lowerHead?: ISchoolLowerHead
  upperCoordinatorId?: string
  branding?: ISchoolBranding
  isSetupCompleted?: boolean
  isDemoSandbox?: boolean
  parentSchoolId?: string
  demoModeEnabled?: boolean
  createdAt: string
  updatedAt: string
}

const embedThemeSchema = {
  primaryColor: String,
  logoUrl: String,
  welcomeText: String,
}

const schoolSchema = defineTenantScopedSchema(
  {
    tenantName: String,
    name: { type: String, required: true },
    slug: { type: String, required: true },
    code: { type: String, required: true, uppercase: true, trim: true, index: true },
    email: { type: String, required: true },
    schoolLoginEmail: { type: String, lowercase: true, trim: true, index: true, sparse: true },
    schoolPasswordHash: { type: String, select: false },
    phone: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, required: true },
    countryCode: String,
    stateCode: String,
    cityId: String,
    pincode: { type: String, default: '' },
    principalName: { type: String, required: true },
    adminUserId: String,
    adminName: String,
    invitationStatus: String,
    invitationSentAt: String,
    invitationError: String,
    status: { type: String, default: 'active', index: true },
    studentCount: { type: Number, default: 0 },
    staffCount: { type: Number, default: 0 },
    establishedYear: Number,
    board: String,
    logo: String,
    embedEnabled: { type: Boolean, default: false },
    embedPublicKey: { type: String, index: true, sparse: true },
    embedAllowedOrigins: { type: [String], default: [] },
    embedTheme: embedThemeSchema,
    notificationSettings: { type: Object, default: undefined },
    principalId: String,
    vicePrincipalId: String,
    lowerHead: { staffId: String, title: String },
    upperCoordinatorId: String,
    branding: {
      appName: String,
      logoUrl: String,
      faviconUrl: String,
      campusImageUrl: String,
      palette: { primary: String, secondary: String, tertiary: String },
      themeId: String,
    },
    isDemoSandbox: { type: Boolean, default: false, index: true },
    parentSchoolId: { type: String, index: true },
    demoModeEnabled: { type: Boolean },
    isSetupCompleted: { type: Boolean, default: false, index: true },
  },
  'schools',
)

export const SchoolModel = model<ISchool>('School', schoolSchema)
