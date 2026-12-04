import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  AdmissionModel,
  AttendanceModel,
  StaffModel,
  StudentModel,
} from '../models/index.js'

export const dashboardService = {
  async getDashboard(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [students, staff, admissions, attendance] = await Promise.all([
      StudentModel.countDocuments({ ...tenantFilter, status: 'active' }),
      StaffModel.countDocuments({ ...tenantFilter, status: 'active' }),
      AdmissionModel.countDocuments({
        ...tenantFilter,
        status: { $in: ['pending', 'enquiry_new', 'enquiry_contacted', 'enquiry_interested'] },
      }),
      AttendanceModel.countDocuments({ ...tenantFilter }),
    ])

    return {
      stats: [
        { id: 'students', label: 'Active Students', value: students, icon: 'GraduationCap', color: '#69F0EC', path: '/students', permission: 'students.read' },
        { id: 'staff', label: 'Active Staff', value: staff, icon: 'Users', color: '#3B82F6', path: '/staff', permission: 'staff.read' },
        { id: 'admissions', label: 'Pending Admissions', value: admissions, icon: 'UserPlus', color: '#F59E0B', path: '/admissions', permission: 'admissions.read' },
        { id: 'attendance', label: 'Attendance Records', value: attendance, icon: 'ClipboardCheck', color: '#16A34A', path: '/attendance', permission: 'attendance.read' },
      ],
      revenueData: [],
      attendanceData: [],
      recentActivities: [],
      upcomingEvents: [],
      quickActions: [],
    }
  },
}
