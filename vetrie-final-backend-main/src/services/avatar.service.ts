import type { AuthRequest } from '../middleware/auth.js'
import { cacheDelPattern } from '../config/redis.js'
import { StudentModel } from '../models/Student.js'
import { User as UserModel } from '../models/User.js'
import { AppError } from '../utils/response.js'
import { uploadService } from './upload.service.js'

type StudentLike = {
  id?: string
  schoolId?: string
  userId?: string
  email?: string
  avatarUrl?: string
  photographUrl?: string
  [key: string]: unknown
}

type UserLike = {
  id: string
  schoolId?: string
  studentId?: string
  email?: string
  avatar?: string
  avatarUrl?: string
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function invalidateAvatarCaches(): Promise<void> {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/students*'),
    cacheDelPattern('cache:*/attendance*'),
    cacheDelPattern('cache:*/auth/me*'),
  ])
}

async function findLinkedStudentForUser(user: UserLike) {
  const orClauses: Record<string, unknown>[] = [{ userId: user.id }]
  if (user.studentId) {
    orClauses.push({ id: user.studentId })
  }
  const email = normalizeEmail(user.email)
  if (email) {
    const emailFilter: Record<string, unknown> = {
      email: new RegExp(`^${escapeRegex(email)}$`, 'i'),
    }
    if (user.schoolId) {
      emailFilter.schoolId = user.schoolId
    }
    orClauses.push(emailFilter)
  }

  return StudentModel.findOne({ $or: orClauses }).lean()
}

async function findLinkedUserForStudent(student: StudentLike) {
  const orClauses: Record<string, unknown>[] = []
  if (student.userId) {
    orClauses.push({ id: student.userId })
  }
  if (student.id) {
    orClauses.push({ studentId: student.id })
  }
  const email = normalizeEmail(student.email)
  if (email) {
    const emailFilter: Record<string, unknown> = {
      email: new RegExp(`^${escapeRegex(email)}$`, 'i'),
    }
    if (student.schoolId) {
      emailFilter.schoolId = student.schoolId
    }
    orClauses.push(emailFilter)
  }
  if (orClauses.length === 0) return null
  return UserModel.findOne({ $or: orClauses }).lean()
}

function cleanAvatarCandidate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || /\s/.test(trimmed)) return null
  if (/^(https?:\/\/|data:image\/|blob:)/i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed
  }
  return null
}

export async function resolveAvatarForAuthUser(user: UserLike): Promise<string | undefined> {
  const existing = cleanAvatarCandidate(user.avatarUrl) || cleanAvatarCandidate(user.avatar)
  if (existing) return existing
  const student = await findLinkedStudentForUser(user)
  return (
    cleanAvatarCandidate(student?.avatarUrl) ||
    cleanAvatarCandidate(student?.photographUrl) ||
    undefined
  )
}

export const avatarService = {
  async updateMyAvatar(req: AuthRequest, body: Record<string, unknown>) {
    const userId = req.user?.sub
    if (!userId) throw new AppError(401, 'Authentication required')

    const user = await UserModel.findOne({ id: userId }).lean()
    if (!user) throw new AppError(404, 'User not found')

    const { url } = await uploadService.saveUserAvatar(req, body)
    const previousUserUrl = user.avatarUrl || user.avatar

    await UserModel.updateOne(
      { id: userId },
      { $set: { avatar: url, avatarUrl: url } },
    )

    const linkedStudent =
      user.role === 'student'
        ? await findLinkedStudentForUser({
            id: user.id,
            schoolId: user.schoolId,
            studentId: user.studentId,
            email: user.email,
          })
        : null

    if (linkedStudent) {
      await StudentModel.updateOne(
        { id: linkedStudent.id },
        {
          $set: {
            avatarUrl: url,
            photographUrl: url,
            updatedAt: new Date().toISOString(),
          },
        },
      )
    }

    if (previousUserUrl && previousUserUrl !== url) {
      await uploadService.removeUploadFileByUrl(previousUserUrl)
    }

    await invalidateAvatarCaches()
    return { avatarUrl: url }
  },

  async removeMyAvatar(req: AuthRequest) {
    const userId = req.user?.sub
    if (!userId) throw new AppError(401, 'Authentication required')

    const user = await UserModel.findOne({ id: userId }).lean()
    if (!user) throw new AppError(404, 'User not found')

    const previousUserUrl = user.avatarUrl || user.avatar

    await UserModel.updateOne(
      { id: userId },
      { $unset: { avatar: '', avatarUrl: '' } },
    )

    const linkedStudent =
      user.role === 'student'
        ? await findLinkedStudentForUser({
            id: user.id,
            schoolId: user.schoolId,
            studentId: user.studentId,
            email: user.email,
          })
        : null

    let previousStudentUrl: string | undefined
    if (linkedStudent) {
      previousStudentUrl = linkedStudent.avatarUrl || linkedStudent.photographUrl
      await StudentModel.updateOne(
        { id: linkedStudent.id },
        {
          $unset: { avatarUrl: '', photographUrl: '' },
          $set: { updatedAt: new Date().toISOString() },
        },
      )
    }

    if (previousUserUrl) {
      await uploadService.removeUploadFileByUrl(previousUserUrl)
    }
    if (previousStudentUrl && previousStudentUrl !== previousUserUrl) {
      await uploadService.removeUploadFileByUrl(previousStudentUrl)
    }

    await invalidateAvatarCaches()
    return { avatarUrl: null }
  },

  async syncStudentAvatarToUser(student: StudentLike, nextAvatarUrl: string | null) {
    const linkedUser = await findLinkedUserForStudent(student)
    if (!linkedUser) {
      await invalidateAvatarCaches()
      return
    }

    if (nextAvatarUrl) {
      await UserModel.updateOne(
        { id: linkedUser.id },
        { $set: { avatar: nextAvatarUrl, avatarUrl: nextAvatarUrl } },
      )
    } else {
      await UserModel.updateOne(
        { id: linkedUser.id },
        { $unset: { avatar: '', avatarUrl: '' } },
      )
    }

    await invalidateAvatarCaches()
  },

  async enrichStudentWithAvatarUrl<T extends StudentLike>(student: T): Promise<T & { avatarUrl: string | null }> {
    const [enriched] = await this.enrichStudentsWithAvatarUrl([student])
    return enriched
  },

  async enrichStudentsWithAvatarUrl<T extends StudentLike>(
    students: T[],
  ): Promise<Array<T & { avatarUrl: string | null }>> {
    if (students.length === 0) return []

    const userIds = new Set<string>()
    const studentIds = new Set<string>()
    const emails = new Set<string>()

    for (const s of students) {
      if (typeof s.userId === 'string' && s.userId) userIds.add(s.userId)
      if (typeof s.id === 'string' && s.id) studentIds.add(s.id)
      const email = normalizeEmail(s.email)
      if (email) emails.add(email)
    }

    const orClauses: Record<string, unknown>[] = []
    if (userIds.size > 0) orClauses.push({ id: { $in: Array.from(userIds) } })
    if (studentIds.size > 0) orClauses.push({ studentId: { $in: Array.from(studentIds) } })
    if (emails.size > 0) {
      orClauses.push({
        email: {
          $in: Array.from(emails).map((e) => new RegExp(`^${escapeRegex(e)}$`, 'i')),
        },
      })
    }

    const users =
      orClauses.length > 0
        ? await UserModel.find(
            { $or: orClauses },
            { id: 1, studentId: 1, email: 1, schoolId: 1, avatar: 1, avatarUrl: 1 },
          ).lean()
        : []

    const byUserId = new Map<string, (typeof users)[number]>()
    const byStudentId = new Map<string, (typeof users)[number]>()
    const bySchoolAndEmail = new Map<string, (typeof users)[number]>()
    const byEmail = new Map<string, (typeof users)[number]>()

    for (const u of users) {
      if (u.id) byUserId.set(u.id, u)
      if (u.studentId) byStudentId.set(u.studentId, u)
      const em = normalizeEmail(u.email)
      if (em) {
        byEmail.set(em, u)
        if (u.schoolId) bySchoolAndEmail.set(`${u.schoolId}:${em}`, u)
      }
    }

    return students.map((student) => {
      const em = normalizeEmail(student.email)
      const linkedUser =
        (student.userId ? byUserId.get(student.userId) : undefined) ||
        (student.id ? byStudentId.get(student.id) : undefined) ||
        (student.schoolId && em ? bySchoolAndEmail.get(`${student.schoolId}:${em}`) : undefined) ||
        (em ? byEmail.get(em) : undefined)

      const resolvedAvatar =
        cleanAvatarCandidate(student.avatarUrl) ||
        cleanAvatarCandidate(student.photographUrl) ||
        cleanAvatarCandidate(linkedUser?.avatarUrl) ||
        cleanAvatarCandidate(linkedUser?.avatar) ||
        null

      return {
        ...student,
        avatarUrl: resolvedAvatar,
      }
    })
  },
}
