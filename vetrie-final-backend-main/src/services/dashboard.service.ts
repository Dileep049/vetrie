import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  AcademicYearModel,
  AdmissionModel,
  AttendanceModel,
  AuditLogModel,
  BellScheduleModel,
  CalendarModel,
  DivisionModel,
  ExamModel,
  FamilyModel,
  SchoolClassModel,
  StaffModel,
  StudentModel,
  TimetableModel,
  TransactionModel,
} from '../models/index.js'

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DIST_COLORS = ['#082B4C', '#008C95', '#00C9D2', '#7CECF4', '#10B981', '#F59E0B']

function toMin(t: string): number {
  const [h = 0, m = 0] = (t || '').split(':').map(Number)
  return h * 60 + m
}

export const dashboardService = {
  async getDashboard(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const today = new Date()
    const todayStr = today.toISOString().slice(0, 10)
    const todayDayName = DAY_NAMES[today.getDay()]

    // Last 7 days boundary for attendance overview
    const weekStart = new Date(today)
    weekStart.setDate(today.getDate() - 6)
    const weekStartStr = weekStart.toISOString().slice(0, 10)

    const [
      activeStudents,
      uniqueFamilies,
      activeStaff,
      pendingAdmissions,
      todayAttendanceRows,
      recentAttendanceRows,
      allActiveStudentsForDist,
      divisions,
      classes,
      exams,
      recentStudents,
      todayTimetableSlots,
      bellSchedules,
      upcomingEventsRaw,
      recentAuditLogs,
      currentYear,
      recentAdmissions,
      recentTransactions,
    ] = await Promise.all([
      StudentModel.countDocuments({ ...tenantFilter, status: 'active' }),
      FamilyModel.countDocuments(tenantFilter),
      StaffModel.countDocuments({ ...tenantFilter, status: 'active' }),
      AdmissionModel.countDocuments({
        ...tenantFilter,
        status: { $in: ['pending', 'enquiry_new', 'enquiry_contacted', 'enquiry_interested'] },
      }),
      AttendanceModel.find({ ...tenantFilter, date: todayStr }).select('status').lean(),
      AttendanceModel.find({ ...tenantFilter, date: { $gte: weekStartStr, $lte: todayStr } })
        .select('date status')
        .lean(),
      StudentModel.find({ ...tenantFilter, status: 'active' }).select('class').lean(),
      DivisionModel.find(tenantFilter).sort({ order: 1 }).select('id name').lean(),
      SchoolClassModel.find(tenantFilter).select('id name gradeLabel divisionId').lean(),
      ExamModel.find(tenantFilter).select('status examDate').lean(),
      StudentModel.find(tenantFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select('id admissionNumber firstName lastName class section gender createdAt status avatarUrl')
        .lean(),
      TimetableModel.find({ ...tenantFilter, dayOfWeek: todayDayName })
        .sort({ period: 1, startTime: 1 })
        .limit(8)
        .select('id subject startTime endTime class section teacherName room')
        .lean(),
      BellScheduleModel.find(tenantFilter).limit(2).select('breaks').lean(),
      CalendarModel.find({ ...tenantFilter, startDate: { $gte: todayStr } })
        .sort({ startDate: 1 })
        .limit(4)
        .select('id title startDate type')
        .lean(),
      AuditLogModel.find(tenantFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select('id action module details userName createdAt')
        .lean(),
      AcademicYearModel.findOne({ ...tenantFilter, isCurrent: true }).select('label').lean(),
      AdmissionModel.find(tenantFilter).select('createdAt status').lean(),
      TransactionModel.find({ ...tenantFilter, type: 'income' }).select('amount date').lean(),
    ])

    // Compute Today's Attendance percentage & donut breakdown
    const presentToday = todayAttendanceRows.filter((a) => a.status === 'present' || a.status === 'late').length
    const absentToday = todayAttendanceRows.filter((a) => a.status === 'absent').length
    const excusedToday = todayAttendanceRows.filter((a) => a.status === 'excused').length
    const totalMarkedToday = todayAttendanceRows.length
    const todayAttendancePct =
      totalMarkedToday > 0 ? Math.round((presentToday / totalMarkedToday) * 1000) / 10 : null

    // Attendance Overview (Mon..Sat or last active dates in recentAttendanceRows)
    const attendanceByDate = new Map<string, { present: number; total: number }>()
    for (const row of recentAttendanceRows) {
      const curr = attendanceByDate.get(row.date) ?? { present: 0, total: 0 }
      curr.total += 1
      if (row.status === 'present' || row.status === 'late') curr.present += 1
      attendanceByDate.set(row.date, curr)
    }
    const attendanceOverview = [...attendanceByDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([dateStr, counts]) => {
        const dt = new Date(`${dateStr}T00:00:00`)
        return {
          day: Number.isNaN(dt.getTime()) ? dateStr : SHORT_DAYS[dt.getDay()],
          date: dateStr,
          pct: counts.total > 0 ? Math.round((counts.present / counts.total) * 1000) / 10 : 0,
          present: counts.present,
          total: counts.total,
        }
      })

    // Attendance Donut
    const attendanceData =
      totalMarkedToday > 0
        ? [
            { name: 'Present', value: Math.round((presentToday / totalMarkedToday) * 100), color: '#008C95' },
            { name: 'Absent', value: Math.round((absentToday / totalMarkedToday) * 100), color: '#EF4444' },
            ...(excusedToday > 0
              ? [{ name: 'Excused', value: Math.round((excusedToday / totalMarkedToday) * 100), color: '#F59E0B' }]
              : []),
          ]
        : []

    // Student Distribution across Divisions / Class groups
    const classToDivName = new Map<string, string>()
    const divNameById = new Map(divisions.map((d) => [d.id, d.name]))
    for (const c of classes) {
      const divName = (c.divisionId && divNameById.get(c.divisionId)) || ''
      if (divName) {
        if (c.name) classToDivName.set(c.name.toLowerCase(), divName)
        if (c.gradeLabel) classToDivName.set(c.gradeLabel.toLowerCase(), divName)
      }
    }

    const distCounts = new Map<string, number>()
    for (const st of allActiveStudentsForDist) {
      const clsKey = (st.class || '').trim()
      const bucket =
        classToDivName.get(clsKey.toLowerCase()) ||
        (clsKey ? (clsKey.toLowerCase().startsWith('class') || clsKey.toLowerCase().startsWith('grade') ? clsKey : `Class ${clsKey}`) : 'Unassigned')
      distCounts.set(bucket, (distCounts.get(bucket) ?? 0) + 1)
    }

    const totalForDist = allActiveStudentsForDist.length || 1
    const studentDistribution = [...distCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count], idx) => ({
        name,
        count,
        pct: Math.round((count / totalForDist) * 1000) / 10,
        color: DIST_COLORS[idx % DIST_COLORS.length],
      }))

    // Examination Status
    let upcomingExams = 0
    let ongoingExams = 0
    let completedExams = 0
    for (const ex of exams) {
      const st = (ex.status || '').toLowerCase()
      if (st === 'completed') completedExams += 1
      else if (st === 'ongoing' || (ex.examDate === todayStr && st !== 'cancelled')) ongoingExams += 1
      else if (st !== 'cancelled') {
        if (ex.examDate && ex.examDate < todayStr) completedExams += 1
        else upcomingExams += 1
      }
    }

    // Recent Students + Today's Schedule (lessons + schedule breaks merged chronologically)
    const scheduleItems: Array<{
      id: string
      time: string
      subject: string
      classSection: string
      kind: 'lesson' | 'break'
      sortKey: number
    }> = todayTimetableSlots.slice(0, 5).map((slot) => ({
      id: slot.id,
      time: `${slot.startTime} – ${slot.endTime}`,
      subject: slot.subject,
      classSection: `${slot.class}${slot.section ? ` – ${slot.section}` : ''}`,
      kind: 'lesson' as const,
      sortKey: toMin(slot.startTime),
    }))

    if (scheduleItems.length > 0 && bellSchedules[0]?.breaks?.length) {
      for (const brk of bellSchedules[0].breaks.slice(0, 1)) {
        if (brk.start && brk.end) {
          scheduleItems.push({
            id: brk.id || `brk-${brk.start}`,
            time: `${brk.start} – ${brk.end}`,
            subject: brk.label || 'Short Break',
            classSection: '',
            kind: 'break',
            sortKey: toMin(brk.start),
          })
        }
      }
    }
    scheduleItems.sort((a, b) => a.sortKey - b.sortKey)

    // Monthly Admissions & Revenue aggregation (last 6 months with data)
    const monthlyMap = new Map<string, { revenue: number; admissions: number }>()
    for (const tx of recentTransactions) {
      const m = (tx.date || '').slice(0, 7)
      if (!m) continue
      const cur = monthlyMap.get(m) ?? { revenue: 0, admissions: 0 }
      cur.revenue += Number(tx.amount) || 0
      monthlyMap.set(m, cur)
    }
    for (const adm of recentAdmissions) {
      const m = (adm.createdAt || '').slice(0, 7)
      if (!m) continue
      const cur = monthlyMap.get(m) ?? { revenue: 0, admissions: 0 }
      cur.admissions += 1
      monthlyMap.set(m, cur)
    }
    const revenueData = [...monthlyMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([ym, vals]) => {
        const dt = new Date(`${ym}-01T00:00:00`)
        const label = Number.isNaN(dt.getTime())
          ? ym
          : dt.toLocaleDateString('en-US', { month: 'short' })
        return { month: label, revenue: vals.revenue, admissions: vals.admissions }
      })

    return {
      academicYearLabel: currentYear?.label || `${today.getFullYear()} – ${today.getFullYear() + 1}`,
      stats: [
        {
          id: 'students',
          label: 'Total Students',
          value: activeStudents,
          change: `${uniqueFamilies} Unique Families`,
          icon: 'GraduationCap',
          color: '#008C95',
          path: '/students',
          permission: 'students.read',
        },
        {
          id: 'families',
          label: 'Unique Families',
          value: uniqueFamilies,
          icon: 'Heart',
          color: '#0EA5E9',
          path: '/parents?tab=families',
          permission: 'parents.read',
        },
        {
          id: 'staff',
          label: 'Total Staff',
          value: activeStaff,
          icon: 'Users',
          color: '#6366F1',
          path: '/staff',
          permission: 'staff.read',
        },
        {
          id: 'admissions',
          label: 'New Admissions',
          value: pendingAdmissions,
          icon: 'UserPlus',
          color: '#F59E0B',
          path: '/admissions',
          permission: 'admissions.read',
        },
        {
          id: 'attendance',
          label: "Today's Attendance",
          value: totalMarkedToday > 0 ? presentToday : 0,
          change: todayAttendancePct !== null ? `${todayAttendancePct}%` : undefined,
          trend: todayAttendancePct !== null && todayAttendancePct >= 75 ? 'up' : undefined,
          icon: 'ClipboardCheck',
          color: '#10B981',
          path: '/attendance',
          permission: 'attendance.read',
        },
      ],
      studentDistribution,
      attendanceOverview,
      examStatus: {
        upcoming: upcomingExams,
        ongoing: ongoingExams,
        completed: completedExams,
      },
      recentStudents: recentStudents.map((st) => ({
        id: st.id,
        admissionNumber: st.admissionNumber,
        name: `${st.firstName} ${st.lastName}`.trim(),
        class: st.class,
        division: st.section,
        gender: st.gender ? st.gender.charAt(0).toUpperCase() + st.gender.slice(1) : '—',
        admissionDate: st.createdAt ? st.createdAt.slice(0, 10) : '—',
        status: st.status,
        avatarUrl: st.avatarUrl,
      })),
      todaySchedule: scheduleItems.map(({ sortKey: _k, ...rest }) => rest),
      revenueData,
      attendanceData,
      recentActivities: recentAuditLogs.map((log) => ({
        id: log.id,
        action: `${log.module}: ${log.action}`,
        detail: log.details,
        time: log.createdAt.slice(0, 10),
      })),
      upcomingEvents: upcomingEventsRaw.map((ev) => ({
        id: ev.id,
        title: ev.title,
        date: ev.startDate,
        type: ev.type,
      })),
      quickActions: [
        { label: 'Add Student', path: '/students', permission: 'students.create' },
        { label: 'Add Staff', path: '/staff', permission: 'staff.create' },
        { label: 'New Admission', path: '/admissions', permission: 'admissions.create' },
        { label: 'Mark Attendance', path: '/attendance', permission: 'attendance.create' },
        { label: 'Create Timetable', path: '/timetable', permission: 'timetable.create' },
        { label: 'Setup Exams', path: '/exams', permission: 'exams.create' },
      ],
    }
  },
}
