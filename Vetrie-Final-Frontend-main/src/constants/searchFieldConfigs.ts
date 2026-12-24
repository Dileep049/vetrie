import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  FileText,
  GraduationCap,
  Hash,
  Layers,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react'
import type { AdvancedSearchField } from '@/components/ui'
import type {
  AdmissionFilterOptions,
  HrFilterOptions,
  StudentFilterOptions,
} from '@/features/school/services/schoolService'
import { STUDENT_STATUS_LABELS } from '@/features/school/types/student'

export function buildStudentSearchFields(
  filterOptions?: StudentFilterOptions,
): AdvancedSearchField[] {
  const classes = (filterOptions?.classes ?? []).map((c) => ({ value: c, label: `Class ${c}` }))
  const sections = (filterOptions?.sections ?? []).map((s) => ({ value: s, label: `Section ${s}` }))
  const academicYears = (filterOptions?.academicYears ?? []).map((y) => ({ value: y, label: y }))
  const genders = (filterOptions?.genders?.length ? filterOptions.genders : ['male', 'female', 'other']).map((g) => ({
    value: g,
    label: g.charAt(0).toUpperCase() + g.slice(1),
  }))

  return [
    { value: 'all', label: 'All Fields', placeholder: 'Search across student records...', icon: Search, inputType: 'text' },
    { value: 'studentName', label: 'Student Name', placeholder: 'Enter Student Name', icon: User, inputType: 'text' },
    { value: 'admissionNumber', label: 'Admission No.', placeholder: 'Enter Admission Number', icon: FileText, inputType: 'text' },
    { value: 'rollNumber', label: 'Roll No.', placeholder: 'Enter Roll Number', icon: Hash, inputType: 'text' },
    { value: 'class', label: 'Class', placeholder: 'Select Class', icon: GraduationCap, inputType: 'select', selectOptions: classes },
    { value: 'section', label: 'Section / Division', placeholder: 'Select Section / Division', icon: Layers, inputType: 'select', selectOptions: sections },
    { value: 'parentName', label: 'Parent Name', placeholder: 'Enter Parent Name', icon: Users, inputType: 'text' },
    { value: 'parentPhone', label: 'Parent Mobile No.', placeholder: 'Enter Parent Mobile Number', icon: Phone, inputType: 'tel' },
    { value: 'email', label: 'Email Address', placeholder: 'Enter Email Address', icon: Mail, inputType: 'email' },
    { value: 'gender', label: 'Gender', placeholder: 'Select Gender', icon: UserCheck, inputType: 'select', selectOptions: genders },
    { value: 'dateOfBirth', label: 'Date of Birth', placeholder: 'Select Date of Birth', icon: Calendar, inputType: 'date' },
    { value: 'enrollmentDate', label: 'Enrollment Date', placeholder: 'Select Enrollment Date', icon: CalendarDays, inputType: 'date' },
    { value: 'academicYear', label: 'Academic Year', placeholder: 'Select Academic Year', icon: BadgeCheck, inputType: 'select', selectOptions: academicYears },
  ]
}

export function buildStudentStatusOptions(filterOptions?: StudentFilterOptions) {
  const keys = new Set<string>([
    ...Object.keys(STUDENT_STATUS_LABELS),
    ...(filterOptions?.statuses ?? []),
  ])
  return [...keys].map((s) => ({
    value: s,
    label: STUDENT_STATUS_LABELS[s as keyof typeof STUDENT_STATUS_LABELS] ?? s,
  }))
}

export function buildAdmissionSearchFields(
  filterOptions?: AdmissionFilterOptions,
  statusOptions: Array<{ value: string; label: string }> = [],
): AdvancedSearchField[] {
  const classes = (filterOptions?.classes ?? []).map((c) => ({ value: c, label: `Class ${c}` }))
  const academicYears = (filterOptions?.academicYears ?? []).map((y) => ({ value: y, label: y }))

  return [
    { value: 'all', label: 'All Fields', placeholder: 'Search across admissions...', icon: Search, inputType: 'text' },
    { value: 'applicationNumber', label: 'Application No.', placeholder: 'Enter Application Number', icon: FileText, inputType: 'text' },
    { value: 'admissionNumber', label: 'Admission No.', placeholder: 'Enter Admission Number', icon: BadgeCheck, inputType: 'text' },
    { value: 'applicantName', label: 'Applicant Name', placeholder: 'Enter Applicant Name', icon: User, inputType: 'text' },
    { value: 'parentName', label: 'Parent Name', placeholder: 'Enter Parent Name', icon: Users, inputType: 'text' },
    { value: 'parentPhone', label: 'Mobile Number', placeholder: 'Enter Mobile Number', icon: Phone, inputType: 'tel' },
    { value: 'parentEmail', label: 'Email Address', placeholder: 'Enter Email Address', icon: Mail, inputType: 'email' },
    { value: 'applyingForClass', label: 'Class Applied For', placeholder: 'Select Applied Class', icon: GraduationCap, inputType: 'select', selectOptions: classes },
    { value: 'applicationDate', label: 'Application Date', placeholder: 'Select Application Date', icon: Calendar, inputType: 'date' },
    { value: 'preferredAcademicYear', label: 'Academic Year', placeholder: 'Select Academic Year', icon: CalendarDays, inputType: 'select', selectOptions: academicYears },
    { value: 'status', label: 'Admission Status', placeholder: 'Select Admission Status', icon: ShieldCheck, inputType: 'select', selectOptions: statusOptions },
  ]
}

export const HR_EMPLOYMENT_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'terminated', label: 'Terminated' },
]

export function buildHrSearchFields(
  filterOptions?: HrFilterOptions,
  options?: {
    idValue?: string
    idLabel?: string
    idPlaceholder?: string
    statusOptions?: Array<{ value: string; label: string }>
    employeeTypeOptions?: Array<{ value: string; label: string }>
  },
): AdvancedSearchField[] {
  const departments = (filterOptions?.departments ?? []).map((d) => ({ value: d, label: d }))
  const designations = (filterOptions?.designations ?? []).map((d) => ({ value: d, label: d }))
  const employeeTypes =
    options?.employeeTypeOptions ??
    filterOptions?.employeeTypes ?? [
      { value: 'academic', label: 'Academic / Teaching' },
      { value: 'non_academic', label: 'Non-Academic' },
    ]
  const statuses = options?.statusOptions ?? HR_EMPLOYMENT_STATUS_OPTIONS

  return [
    { value: 'all', label: 'All Fields', placeholder: 'Search across HR records...', icon: Search, inputType: 'text' },
    {
      value: options?.idValue ?? 'employeeId',
      label: options?.idLabel ?? 'Employee ID',
      placeholder: options?.idPlaceholder ?? 'Enter Employee ID',
      icon: Hash,
      inputType: 'text',
    },
    { value: 'staffName', label: 'Employee Name', placeholder: 'Enter Employee Name', icon: User, inputType: 'text' },
    { value: 'department', label: 'Department', placeholder: 'Select Department', icon: Building2, inputType: 'select', selectOptions: departments },
    { value: 'designation', label: 'Designation', placeholder: 'Select Designation', icon: Briefcase, inputType: 'select', selectOptions: designations },
    { value: 'phone', label: 'Mobile Number', placeholder: 'Enter Mobile Number', icon: Phone, inputType: 'tel' },
    { value: 'email', label: 'Email Address', placeholder: 'Enter Email Address', icon: Mail, inputType: 'email' },
    { value: 'employeeType', label: 'Employee Type', placeholder: 'Select Employee Type', icon: UserCog, inputType: 'select', selectOptions: employeeTypes },
    { value: 'joiningDate', label: 'Joining Date', placeholder: 'Select Joining Date', icon: Calendar, inputType: 'date' },
    { value: 'status', label: 'Employment Status', placeholder: 'Select Status', icon: ShieldCheck, inputType: 'select', selectOptions: statuses },
  ]
}
