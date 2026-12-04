import { StaffModel } from '../models/Staff.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { DepartmentModel } from '../models/Department.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { cacheDelPattern } from '../config/redis.js'

/**
 * Auto-syncs Teaching Staff flags and exact academic roles (Grade Coordinator, Class Teacher, HOD)
 * onto HR Manager Staff records whenever structure, departments, or setup complete runs.
 */
export async function syncTeachingStaffRoles(scope: { schoolId: string; tenantId?: string }) {
  const filter: Record<string, unknown> = { schoolId: scope.schoolId }
  if (scope.tenantId) filter.tenantId = scope.tenantId

  const [grades, departments, workloads, staffList] = await Promise.all([
    SchoolClassModel.find({ ...filter, status: 'active' }).lean(),
    DepartmentModel.find(filter).lean(),
    SubjectWorkloadModel.find(filter).lean(),
    StaffModel.find(filter).lean(),
  ])

  const rolesByStaff = new Map<string, Set<string>>()
  const teachingIds = new Set<string>()

  const addRole = (staffId: string | undefined, roleLabel: string, isTeaching = true) => {
    if (!staffId) return
    if (isTeaching) teachingIds.add(staffId)
    const set = rolesByStaff.get(staffId) ?? new Set<string>()
    set.add(roleLabel)
    rolesByStaff.set(staffId, set)
  }

  for (const grade of grades) {
    const gradeLabel = grade.gradeLabel || grade.name
    if (grade.coordinatorId) {
      addRole(grade.coordinatorId, `Coordinator of ${gradeLabel}`, true)
    }
    for (const sec of grade.sections ?? []) {
      const teacherIds = sec.classTeacherIds?.length
        ? sec.classTeacherIds
        : sec.classTeacherId
          ? [sec.classTeacherId]
          : []
      for (const tid of teacherIds) {
        addRole(tid, `Class Teacher of ${sec.name}`, true)
      }
    }
  }

  for (const dept of departments) {
    if (dept.hodId) {
      addRole(dept.hodId, `HOD of ${dept.name}`, true)
    }
  }

  for (const wl of workloads) {
    if (wl.teacherId) teachingIds.add(wl.teacherId)
    for (const alloc of wl.allocations ?? []) {
      if (alloc.teacherId) teachingIds.add(alloc.teacherId)
    }
  }

  const now = new Date().toISOString()
  await Promise.all(
    staffList.map(async (member) => {
      const roles = [...(rolesByStaff.get(member.id) ?? [])]
      const isTeaching = teachingIds.has(member.id)
      const nextCategory = isTeaching ? 'academic' : member.staffCategory
      const prevRoles = member.academicRoles ?? []
      const changed =
        nextCategory !== member.staffCategory ||
        JSON.stringify(prevRoles) !== JSON.stringify(roles)
      if (!changed) return
      await StaffModel.updateOne(
        { id: member.id, schoolId: scope.schoolId },
        {
          $set: {
            ...(nextCategory ? { staffCategory: nextCategory } : {}),
            academicRoles: roles,
            updatedAt: now,
          },
        },
      )
    }),
  )

  await cacheDelPattern('cache:*/school/staff*')
}
