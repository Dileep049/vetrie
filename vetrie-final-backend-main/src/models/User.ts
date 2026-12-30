import { Schema, model } from 'mongoose'

export interface IUser {
  id: string
  email: string
  passwordHash: string
  firstName: string
  lastName: string
  avatar?: string
  avatarUrl?: string
  phone?: string
  alternatePhone?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gender?: string
  dateOfBirth?: string
  department?: string
  designation?: string
  role: string
  roleId: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
  studentId?: string
  parentId?: string
  permissions: string[]
  isAccountsAuthorized?: boolean
  isActive: boolean
  isDemo?: boolean
  demoSourceSchoolId?: string
  mustChangePassword?: boolean
  passwordSetupRequired?: boolean
  invitationStatus?: 'pending' | 'sent' | 'failed' | 'accepted'
  invitationSentAt?: string
  invitationError?: string
  invitationTokenHash?: string
  invitationTokenExpiresAt?: string
  passwordResetTokenHash?: string
  passwordResetExpiresAt?: string
  sessionInvalidatedBefore?: number
  tokenVersion?: number
  lastLogin?: string
  createdAt: string
  updatedAt: string
}

const userSchema = new Schema<IUser>(
  {
    id: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true },
    lastName: { type: String, default: '' },
    avatar: String,
    avatarUrl: String,
    phone: String,
    alternatePhone: String,
    address: String,
    city: String,
    state: String,
    pincode: String,
    gender: String,
    dateOfBirth: String,
    department: String,
    designation: String,
    role: { type: String, required: true, index: true },
    roleId: { type: String, required: true },
    tenantId: { type: String, index: true },
    schoolId: { type: String, index: true },
    schoolName: String,
    studentId: { type: String, index: true },
    parentId: { type: String, index: true },
    permissions: { type: [String], default: [] },
    isAccountsAuthorized: Boolean,
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false, index: true },
    demoSourceSchoolId: { type: String, index: true },
    mustChangePassword: { type: Boolean, default: false },
    passwordSetupRequired: { type: Boolean, default: false },
    invitationStatus: String,
    invitationSentAt: String,
    invitationError: String,
    invitationTokenHash: { type: String, select: false, index: true },
    invitationTokenExpiresAt: String,
    passwordResetTokenHash: { type: String, select: false, index: true },
    passwordResetExpiresAt: String,
    sessionInvalidatedBefore: Number,
    tokenVersion: { type: Number, default: 0 },
    lastLogin: String,
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
)

userSchema.index({ tenantId: 1, schoolId: 1 })

export const User = model<IUser>('User', userSchema)
