import { randomUUID } from 'node:crypto'
import { AuditLogModel } from '../models/AuditLog.js'
import { ParentModel } from '../models/Parent.js'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { StudentTimelineEventModel } from '../models/StudentTimelineEvent.js'
import { User } from '../models/User.js'
import { AppError } from '../utils/response.js'
import { BRAND_NAME } from '../constants/brand.js'
import { invalidateAvatarCaches, resolveAvatarForAuthUser } from './avatar.service.js'

export interface ProfileUpdatePayload {
  firstName?: string
  lastName?: string
  phone?: string
  alternatePhone?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gender?: string
  dateOfBirth?: string
}

const TENANT_AUTHORIZED_ROLES = new Set(['super_admin', 'admin', 'principal', 'hr'])

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function formatRoleFallback(role: string): string {
  return role
    .split('_')
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ''))
    .join(' ')
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : ''
}

function pickFirst(...values: unknown[]): string {
  for (const v of values) {
    const s = cleanStr(v)
    if (s) return s
  }
  return ''
}

async function findLinkedRecords(user: {
  id: string
  email: string
  role: string
  schoolId?: string
  studentId?: string
  parentId?: string
}) {
  const emailRegex = new RegExp(`^${escapeRegex(user.email.trim().toLowerCase())}$`, 'i')
  const schoolFilter = user.schoolId ? { schoolId: user.schoolId } : {}

  const [roleDoc, schoolDoc, studentDoc, parentDoc, staffDoc] = await Promise.all([
    Role.findOne({ slug: user.role }).lean(),
    user.schoolId ? SchoolModel.findOne({ id: user.schoolId }).lean() : Promise.resolve(null),
    user.role === 'student' || user.studentId
      ? StudentModel.findOne({
          $or: [
            ...(user.studentId ? [{ id: user.studentId }] : []),
            { userId: user.id },
            { email: emailRegex, ...schoolFilter },
          ],
        }).lean()
      : Promise.resolve(null),
    user.role === 'parent' || user.parentId
      ? ParentModel.findOne({
          $or: [
            ...(user.parentId ? [{ id: user.parentId }] : []),
            { email: emailRegex, ...schoolFilter },
          ],
        }).lean()
      : Promise.resolve(null),
    user.role !== 'student' && user.role !== 'parent' && user.role !== 'super_admin'
      ? StaffModel.findOne({ email: emailRegex, ...schoolFilter }).lean()
      : Promise.resolve(null),
  ])

  return { roleDoc, schoolDoc, studentDoc, parentDoc, staffDoc }
}

export const selfProfileService = {
  async getRichProfile(userId: string) {
    const user = await User.findOne({ id: userId }).lean()
    if (!user) throw new AppError(404, 'User not found')

    const { roleDoc, schoolDoc, studentDoc, parentDoc, staffDoc } = await findLinkedRecords(user)

    const resolvedAvatar =
      user.role === 'student'
        ? await resolveAvatarForAuthUser({
            id: user.id,
            schoolId: user.schoolId,
            studentId: user.studentId,
            email: user.email,
            avatar: user.avatar,
            avatarUrl: user.avatarUrl,
          })
        : user.avatarUrl ?? user.avatar

    const firstName = pickFirst(user.firstName, staffDoc?.firstName, parentDoc?.firstName, studentDoc?.firstName)
    const lastName = pickFirst(user.lastName, staffDoc?.lastName, parentDoc?.lastName, studentDoc?.lastName)
    const phone = pickFirst(user.phone, staffDoc?.phone, parentDoc?.phone, studentDoc?.phone)
    const alternatePhone = pickFirst(user.alternatePhone, studentDoc?.guardianPhone)
    const address = pickFirst(user.address, staffDoc?.address, parentDoc?.address, studentDoc?.address)
    const city = pickFirst(user.city, staffDoc?.city, parentDoc?.city, studentDoc?.city)
    const state = pickFirst(user.state, staffDoc?.state, parentDoc?.state, studentDoc?.state)
    const pincode = pickFirst(user.pincode, parentDoc?.pincode, studentDoc?.pincode)
    const gender = pickFirst(user.gender, studentDoc?.gender)
    const dateOfBirth = pickFirst(user.dateOfBirth, studentDoc?.dateOfBirth)
    const department = pickFirst(user.department, staffDoc?.department, user.role === 'super_admin' ? 'Platform Administration' : '')
    const designation = pickFirst(user.designation, staffDoc?.designation, roleDoc?.name, formatRoleFallback(user.role))
    const schoolName = pickFirst(
      user.schoolName,
      schoolDoc?.name,
      user.role === 'super_admin' ? `${BRAND_NAME} Platform Administration` : '',
    )
    const joiningDate = pickFirst(staffDoc?.joiningDate, studentDoc?.enrollmentDate, user.createdAt)
    const showTenantId = TENANT_AUTHORIZED_ROLES.has(user.role)

    const sanitizedUser = {
      id: user.id,
      email: user.email,
      firstName,
      lastName,
      avatar: resolvedAvatar,
      avatarUrl: resolvedAvatar,
      phone: phone || undefined,
      alternatePhone: alternatePhone || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      pincode: pincode || undefined,
      gender: gender || undefined,
      dateOfBirth: dateOfBirth || undefined,
      department: department || undefined,
      designation: designation || undefined,
      role: user.role,
      roleId: user.roleId,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      schoolName: schoolName || undefined,
      studentId: user.studentId ?? studentDoc?.id,
      parentId: user.parentId ?? parentDoc?.id,
      permissions: roleDoc?.permissions ?? user.permissions,
      isActive: user.isActive,
      lastLogin: user.lastLogin,
      createdAt: user.createdAt,
    }

    return {
      user: sanitizedUser,
      personal: {
        fullName: `${firstName} ${lastName}`.trim() || user.email,
        firstName,
        lastName,
        role: user.role,
        roleLabel: roleDoc?.name || formatRoleFallback(user.role),
        roleDescription: roleDoc?.description || '',
        schoolName: schoolName || (user.role === 'super_admin' ? 'Global Multi-Tenant' : 'Not Assigned'),
        department: department || (staffDoc ? staffDoc.department : 'General'),
        designation,
        gender,
        dateOfBirth,
        tenantId: showTenantId ? user.tenantId || 'N/A' : undefined,
        showTenantId,
      },
      contact: {
        email: user.email,
        phone,
        alternatePhone,
        address,
        city,
        state,
        pincode,
      },
      account: {
        id: user.id,
        status: staffDoc?.status ?? studentDoc?.status ?? parentDoc?.status ?? (user.isActive ? 'active' : 'inactive'),
        isActive: user.isActive,
        joiningDate,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        employeeId: staffDoc?.employeeId,
        staffCategory: staffDoc?.staffCategory,
        academicRoles: staffDoc?.academicRoles ?? [],
        reportingManagerName: staffDoc?.reportingManagerName,
        studentCode: studentDoc?.studentCode,
        admissionNumber: studentDoc?.admissionNumber,
        rollNumber: studentDoc?.rollNumber,
        className: studentDoc?.class,
        section: studentDoc?.section,
        academicYear: studentDoc?.academicYear,
        bloodGroup: studentDoc?.bloodGroup,
        relation: parentDoc?.relation,
        occupation: parentDoc?.occupation,
        childrenNames: parentDoc?.childrenNames ?? [],
      },
    }
  },

  async updateMyProfile(userId: string, ipAddress: string | undefined, payload: ProfileUpdatePayload) {
    const user = await User.findOne({ id: userId })
    if (!user) throw new AppError(404, 'User not found')

    const now = new Date().toISOString()
    const allowedUserFields: Array<keyof ProfileUpdatePayload> = [
      'firstName',
      'lastName',
      'phone',
      'alternatePhone',
      'address',
      'city',
      'state',
      'pincode',
      'gender',
      'dateOfBirth',
    ]

    const userSet: Record<string, string> = { updatedAt: now }
    for (const key of allowedUserFields) {
      if (payload[key] !== undefined) {
        userSet[key] = payload[key]!.trim()
      }
    }

    await User.updateOne({ id: user.id }, { $set: userSet })

    const emailRegex = new RegExp(`^${escapeRegex(user.email.trim().toLowerCase())}$`, 'i')
    const schoolFilter = user.schoolId ? { schoolId: user.schoolId } : {}

    if (user.role === 'student' || user.studentId) {
      const studentSet: Record<string, string> = { updatedAt: now }
      if (payload.firstName) studentSet.firstName = payload.firstName.trim()
      if (payload.lastName !== undefined) studentSet.lastName = payload.lastName.trim()
      if (payload.phone !== undefined) studentSet.phone = payload.phone.trim()
      if (payload.address !== undefined) studentSet.address = payload.address.trim()
      if (payload.city !== undefined) studentSet.city = payload.city.trim()
      if (payload.state !== undefined) studentSet.state = payload.state.trim()
      if (payload.pincode !== undefined) studentSet.pincode = payload.pincode.trim()
      if (payload.gender) studentSet.gender = payload.gender.trim()
      if (payload.dateOfBirth) studentSet.dateOfBirth = payload.dateOfBirth.trim()

      await StudentModel.updateOne(
        {
          $or: [
            ...(user.studentId ? [{ id: user.studentId }] : []),
            { userId: user.id },
            { email: emailRegex, ...schoolFilter },
          ],
        },
        { $set: studentSet },
      )
    } else if (user.role === 'parent' || user.parentId) {
      const parentSet: Record<string, string> = { updatedAt: now }
      if (payload.firstName) parentSet.firstName = payload.firstName.trim()
      if (payload.lastName !== undefined) parentSet.lastName = payload.lastName.trim()
      if (payload.phone) parentSet.phone = payload.phone.trim()
      if (payload.address) parentSet.address = payload.address.trim()
      if (payload.city) parentSet.city = payload.city.trim()
      if (payload.state) parentSet.state = payload.state.trim()
      if (payload.pincode) parentSet.pincode = payload.pincode.trim()

      await ParentModel.updateOne(
        {
          $or: [
            ...(user.parentId ? [{ id: user.parentId }] : []),
            { email: emailRegex, ...schoolFilter },
          ],
        },
        { $set: parentSet },
      )
    } else if (user.role !== 'super_admin') {
      const staffSet: Record<string, string> = { updatedAt: now }
      if (payload.firstName) staffSet.firstName = payload.firstName.trim()
      if (payload.lastName !== undefined) staffSet.lastName = payload.lastName.trim()
      if (payload.phone) staffSet.phone = payload.phone.trim()
      if (payload.address !== undefined) staffSet.address = payload.address.trim()
      if (payload.city !== undefined) staffSet.city = payload.city.trim()
      if (payload.state !== undefined) staffSet.state = payload.state.trim()

      await StaffModel.updateOne({ email: emailRegex, ...schoolFilter }, { $set: staffSet })
    }

    const updatedFirstName = userSet.firstName ?? user.firstName
    const updatedLastName = userSet.lastName ?? user.lastName
    await AuditLogModel.create({
      id: `audit_${randomUUID()}`,
      tenantId: user.tenantId || 'global',
      schoolId: user.schoolId,
      userId: user.id,
      userName: `${updatedFirstName} ${updatedLastName}`.trim() || user.email,
      action: 'update',
      module: 'profile',
      details: 'Updated personal and contact profile details',
      ipAddress,
      createdAt: now,
      updatedAt: now,
    })

    await invalidateAvatarCaches()
    return this.getRichProfile(user.id)
  },

  async getMyActivity(userId: string) {
    const user = await User.findOne({ id: userId }).lean()
    if (!user) throw new AppError(404, 'User not found')

    const auditPromise = AuditLogModel.find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()

    const timelinePromise =
      user.role === 'student' || user.studentId
        ? StudentModel.findOne({
            $or: [
              ...(user.studentId ? [{ id: user.studentId }] : []),
              { userId: user.id },
              {
                email: new RegExp(`^${escapeRegex(user.email.trim().toLowerCase())}$`, 'i'),
                ...(user.schoolId ? { schoolId: user.schoolId } : {}),
              },
            ],
          })
            .lean()
            .then((stu) =>
              stu
                ? StudentTimelineEventModel.find({ studentId: stu.id })
                    .sort({ occurredAt: -1 })
                    .limit(20)
                    .lean()
                : [],
            )
        : Promise.resolve([])

    const [auditLogs, timelineEvents] = await Promise.all([auditPromise, timelinePromise])

    const items = [
      ...auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        module: log.module,
        title: `${log.module} · ${log.action}`,
        details: log.details,
        timestamp: log.createdAt,
        ipAddress: log.ipAddress,
        source: 'audit' as const,
      })),
      ...timelineEvents.map((ev) => ({
        id: ev.id,
        action: ev.type,
        module: 'student_timeline',
        title: ev.title,
        details: ev.description || ev.title,
        timestamp: ev.occurredAt || ev.createdAt,
        source: 'timeline' as const,
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

    return { items }
  },
}
