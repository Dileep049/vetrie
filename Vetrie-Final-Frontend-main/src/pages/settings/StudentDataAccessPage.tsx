import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  Activity,
  CheckCircle2,
  Eye,
  HeartPulse,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAllRoles, useUsers } from '@/features/access-control/hooks/useAccessControl'
import {
  useClassCatalog,
  useStudentAccessAuditLogs,
  useStudentAccessPolicy,
  useStudentAccessPolicyMutations,
  useStudentFilterOptions,
  useStudents,
} from '@/features/school/hooks/useSchool'
import { schoolService } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import type {
  EffectiveStudentPermissionsMap,
  HealthFieldPermissionRule,
  RoleStudentAccessPolicy,
  SectionAccessRule,
  StudentAccessActions,
  StudentAccessScope,
  StudentDataAccessPolicy,
  StudentProfileSectionKey,
  UserStudentAccessException,
} from '@/features/school/types/student'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  Input,
  PageLoader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'
import { cn } from '@/utils/cn'

const SECTION_META: Array<{ key: StudentProfileSectionKey; label: string; defaultSensitive?: boolean }> = [
  { key: 'personal', label: 'Personal Information' },
  { key: 'parent_guardian', label: 'Parent / Guardian Details' },
  { key: 'emergency_contacts', label: 'Emergency Contacts' },
  { key: 'academic_enrollment', label: 'Academic Enrollment & Class Teacher' },
  { key: 'academic_tracking', label: 'Academic Tracking & Homework' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'exam_results', label: 'Exams & Results' },
  { key: 'documents', label: 'Student Documents' },
  { key: 'confidential_documents', label: 'Confidential Documents', defaultSensitive: true },
  { key: 'communication', label: 'Communication History' },
  { key: 'discipline', label: 'Discipline & Behaviour', defaultSensitive: true },
  { key: 'health', label: 'Health & Medical Records', defaultSensitive: true },
  { key: 'counselling', label: 'Counselling Notes', defaultSensitive: true },
  { key: 'finance', label: 'Finance, Fees & Scholarships', defaultSensitive: true },
]

const SCOPE_OPTIONS: Array<{ value: StudentAccessScope; label: string }> = [
  { value: 'all_authorized', label: 'All Authorized Students' },
  { value: 'assigned_classes', label: 'Assigned Class Teacher Classes' },
  { value: 'assigned_sections', label: 'Assigned Sections Only' },
  { value: 'assigned_subjects', label: 'Assigned Subject Students Only' },
  { value: 'selected_classes', label: 'Selected Specific Classes' },
  { value: 'selected_sections', label: 'Selected Specific Sections' },
  { value: 'selected_students', label: 'Selected Specific Students' },
  { value: 'own_children', label: 'Own Linked Children Only' },
  { value: 'own_profile', label: 'Own Student Profile Only' },
  { value: 'no_access', label: 'No Access' },
]

const ACTION_COLUMNS: Array<{ key: keyof StudentAccessActions; label: string }> = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
  { key: 'approve', label: 'Approve' },
  { key: 'download', label: 'Download' },
  { key: 'export', label: 'Export' },
  { key: 'print', label: 'Print' },
  { key: 'managePermissions', label: 'Manage' },
]

const HEALTH_FLAGS: Array<{ key: keyof HealthFieldPermissionRule; label: string }> = [
  { key: 'explicitDeny', label: 'Deny All' },
  { key: 'emergencyMedical', label: 'Emergency' },
  { key: 'bloodGroup', label: 'Blood Group' },
  { key: 'allergies', label: 'Allergies' },
  { key: 'medications', label: 'Medications' },
  { key: 'medicalHistory', label: 'Medical History' },
  { key: 'vaccinations', label: 'Vaccinations' },
  { key: 'checkups', label: 'Checkups' },
  { key: 'medicalCertificates', label: 'Certificates' },
  { key: 'disabilityInfo', label: 'Disability Info' },
  { key: 'doctorHospitalDetails', label: 'Doctor/Hospital' },
  { key: 'confidentialMedicalNotes', label: 'Confidential Notes' },
  { key: 'canEdit', label: 'Can Edit' },
  { key: 'canDownload', label: 'Download' },
  { key: 'canExport', label: 'Export' },
  { key: 'publishedOnly', label: 'Published Only' },
]

const DEFAULT_EMPTY_ACTIONS: StudentAccessActions = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  approve: false,
  download: false,
  export: false,
  print: false,
  managePermissions: false,
}

type ActiveTab = 'roles' | 'users' | 'health' | 'discipline' | 'preview' | 'audit'

export default function StudentDataAccessPage() {
  const { user: currentUser } = useAuth()
  const tenantId = currentUser?.tenantId
  const schoolId = currentUser?.schoolId

  const { data: policy, isLoading } = useStudentAccessPolicy(schoolId)
  const { data: dbRoles = [] } = useAllRoles(tenantId)
  const { data: usersPage } = useUsers({ limit: 150, tenantId })
  const { data: filterOpts } = useStudentFilterOptions({ tenantId, schoolId })
  const { data: classCatalog = [] } = useClassCatalog({ tenantId, schoolId })
  const { data: studentsPage } = useStudents({ limit: 150, tenantId, schoolId })
  const { update, reset, reconcile } = useStudentAccessPolicyMutations()

  const [draft, setDraft] = useState<StudentDataAccessPolicy | null>(null)
  const [dirty, setDirty] = useState(false)
  const [activeTab, setActiveTab] = useState<ActiveTab>('roles')
  const [selectedRoleSlug, setSelectedRoleSlug] = useState<string>('')
  const [selectedDisciplineRole, setSelectedDisciplineRole] = useState<string>('teacher')
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  // New user exception form state
  const [exUserId, setExUserId] = useState('')
  const [exSection, setExSection] = useState<StudentProfileSectionKey>('health')
  const [exScope, setExScope] = useState<StudentAccessScope>('all_authorized')
  const [exDeny, setExDeny] = useState(false)
  const [exView, setExView] = useState(true)
  const [exEdit, setExEdit] = useState(false)
  const [exExport, setExExport] = useState(false)
  const [exDownload, setExDownload] = useState(false)
  const [exReason, setExReason] = useState('')

  // Preview state
  const [previewRole, setPreviewRole] = useState('teacher')
  const [previewUserId, setPreviewUserId] = useState('')
  const [previewStudentId, setPreviewStudentId] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewResult, setPreviewResult] = useState<{
    roleSlugs: string[]
    sections: EffectiveStudentPermissionsMap
    healthFieldPermissions: HealthFieldPermissionRule
  } | null>(null)

  // Audit log filters
  const [auditAction, setAuditAction] = useState('')
  const [auditGranted, setAuditGranted] = useState('')
  const { data: auditData, refetch: refetchAudit } = useStudentAccessAuditLogs({
    schoolId,
    action: auditAction || undefined,
    granted: auditGranted || undefined,
    limit: 50,
  })

  useEffect(() => {
    if (!policy) return
    setDraft(structuredClone(policy))
    setDirty(false)
    setSelectedRoleSlug((prev) => prev || policy.rolePolicies[0]?.roleSlug || '')
  }, [policy])

  const roleChoices = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of draft?.rolePolicies ?? []) map.set(r.roleSlug, r.roleName)
    for (const r of dbRoles) {
      if (!map.has(r.slug)) map.set(r.slug, r.name)
    }
    return [...map.entries()].map(([slug, name]) => ({ slug, name }))
  }, [draft?.rolePolicies, dbRoles])

  const activeRolePolicy: RoleStudentAccessPolicy | undefined = useMemo(() => {
    if (!draft) return undefined
    const existing = draft.rolePolicies.find((r) => r.roleSlug === selectedRoleSlug)
    if (existing) return existing
    const label = roleChoices.find((r) => r.slug === selectedRoleSlug)?.name || selectedRoleSlug
    return { roleSlug: selectedRoleSlug, roleName: label, sections: {} }
  }, [draft, selectedRoleSlug, roleChoices])

  const availableClasses = useMemo(() => {
    const set = new Set<string>(filterOpts?.classes ?? [])
    for (const c of classCatalog) set.add(c.class)
    return [...set].sort()
  }, [filterOpts?.classes, classCatalog])

  const availableSections = useMemo(() => {
    return classCatalog.map((c) => `${c.class}|${c.section}`)
  }, [classCatalog])

  const usersList = usersPage?.data ?? []
  const studentsList = studentsPage?.data ?? []

  if (isLoading || !draft) return <PageLoader />

  const updateDraft = (updater: (prev: StudentDataAccessPolicy) => StudentDataAccessPolicy) => {
    setDraft((prev) => (prev ? updater(prev) : prev))
    setDirty(true)
  }

  const getRuleForSection = (section: StudentProfileSectionKey): SectionAccessRule => {
    return (
      activeRolePolicy?.sections?.[section] ?? {
        scope: 'no_access',
        actions: { ...DEFAULT_EMPTY_ACTIONS },
      }
    )
  }

  const patchRoleSection = (
    section: StudentProfileSectionKey,
    patch: Partial<SectionAccessRule>,
  ) => {
    updateDraft((prev) => {
      const nextPolicies = [...prev.rolePolicies]
      let idx = nextPolicies.findIndex((r) => r.roleSlug === selectedRoleSlug)
      if (idx < 0) {
        const name = roleChoices.find((c) => c.slug === selectedRoleSlug)?.name || selectedRoleSlug
        nextPolicies.push({ roleSlug: selectedRoleSlug, roleName: name, sections: {} })
        idx = nextPolicies.length - 1
      }
      const currRule = nextPolicies[idx].sections[section] ?? {
        scope: 'no_access' as StudentAccessScope,
        actions: { ...DEFAULT_EMPTY_ACTIONS },
      }
      nextPolicies[idx] = {
        ...nextPolicies[idx],
        sections: {
          ...nextPolicies[idx].sections,
          [section]: {
            ...currRule,
            ...patch,
          },
        },
      }
      return { ...prev, rolePolicies: nextPolicies }
    })
  }

  const toggleAction = (section: StudentProfileSectionKey, actionKey: keyof StudentAccessActions) => {
    const curr = getRuleForSection(section)
    const nextActions = {
      ...curr.actions,
      [actionKey]: !curr.actions[actionKey],
    }
    const nextScope =
      curr.scope === 'no_access' && nextActions[actionKey]
        ? 'all_authorized'
        : curr.scope
    patchRoleSection(section, { actions: nextActions, scope: nextScope })
  }

  const toggleSensitiveSection = (section: StudentProfileSectionKey) => {
    updateDraft((prev) => ({
      ...prev,
      sensitiveSections: {
        ...prev.sensitiveSections,
        [section]: !prev.sensitiveSections?.[section],
      },
    }))
  }

  const handleAddUserException = () => {
    if (!exUserId) {
      toast.error('Please select a user')
      return
    }
    const userObj = usersList.find((u) => u.id === exUserId)
    const nextEx: UserStudentAccessException = {
      id: `uex-${Date.now()}`,
      userId: exUserId,
      userName: userObj ? `${userObj.firstName} ${userObj.lastName}`.trim() : exUserId,
      userEmail: userObj?.email,
      roleSlug: userObj?.role,
      section: exSection,
      scope: exDeny ? 'no_access' : exScope,
      explicitDeny: exDeny,
      actions: exDeny
        ? { ...DEFAULT_EMPTY_ACTIONS }
        : { view: exView, edit: exEdit, export: exExport, download: exDownload },
      reason: exReason.trim() || undefined,
      updatedAt: new Date().toISOString(),
    }
    updateDraft((prev) => ({
      ...prev,
      userExceptions: [nextEx, ...prev.userExceptions],
    }))
    setExUserId('')
    setExReason('')
    toast.success('Exception staged — click Save Policy Changes to apply')
  }

  const handleToggleHealthFlag = (roleSlug: string, flag: keyof HealthFieldPermissionRule) => {
    updateDraft((prev) => {
      const rules = [...prev.healthPermissionRules]
      const idx = rules.findIndex((r) => r.roleSlug === roleSlug)
      if (idx < 0) return prev
      const curr = rules[idx]
      rules[idx] = { ...curr, [flag]: !curr[flag] }
      return { ...prev, healthPermissionRules: rules }
    })
  }

  const handleRunPreview = async () => {
    setPreviewLoading(true)
    try {
      const res = await schoolService.previewStudentAccessPermissions({
        schoolId,
        roleSlug: previewUserId ? undefined : previewRole,
        userId: previewUserId || undefined,
        studentId: previewStudentId || undefined,
      })
      setPreviewResult(res)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleConfirmSave = () => {
    setConfirmSaveOpen(false)
    update.mutate(
      {
        schoolId,
        sensitiveSections: draft.sensitiveSections,
        rolePolicies: draft.rolePolicies,
        userExceptions: draft.userExceptions,
        disciplineCategoryRules: draft.disciplineCategoryRules,
        healthPermissionRules: draft.healthPermissionRules,
      },
      {
        onSuccess: () => {
          setDirty(false)
          refetchAudit()
        },
      },
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Data Access & Security"
        description="Configure role-based, user-level, section-level, record-scoped, and attribute-level access across all Student Profile sections. Explicit deny overrides all grants."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              isLoading={reconcile.isPending}
              onClick={() => reconcile.mutate()}
            >
              <RefreshCw className="h-4 w-4 mr-1.5" />
              Reconcile Student Sync
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
            >
              <RotateCcw className="h-4 w-4 mr-1.5" />
              Reset Defaults
            </Button>
            <Button
              size="sm"
              disabled={!dirty || update.isPending}
              isLoading={update.isPending}
              onClick={() => setConfirmSaveOpen(true)}
            >
              <Save className="h-4 w-4 mr-1.5" />
              Save Policy Changes
            </Button>
          </div>
        }
      />

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#D8E7F3] bg-white p-1.5 shadow-2xs">
        {[
          { id: 'roles', label: 'Role Matrix & Scope', icon: ShieldCheck },
          { id: 'users', label: `User Exceptions (${draft.userExceptions.length})`, icon: Users },
          { id: 'health', label: 'Health Field Controls', icon: HeartPulse },
          { id: 'discipline', label: 'Discipline Confidentiality', icon: Lock },
          { id: 'preview', label: 'Preview Effective Access', icon: Eye },
          { id: 'audit', label: 'Security Audit Logs', icon: Activity },
        ].map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as ActiveTab)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                active
                  ? 'bg-[image:var(--color-brand-gradient-r)] text-white shadow-sm'
                  : 'text-[#52677D] hover:bg-[#EDF6FA] hover:text-[#082B4C]',
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* 1. ROLE MATRIX & SCOPE */}
      {activeTab === 'roles' && (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-[#082B4C]">
                  <ShieldCheck className="h-5 w-5 text-[#008C95]" />
                  Role Permission &amp; Record Scope Matrix
                </CardTitle>
                <CardDescription>
                  Enabling View never auto-enables Edit, Delete, Export, or Download. Mark sections Sensitive to enforce default-deny for unauthorized roles.
                </CardDescription>
              </div>
              <div className="w-full sm:w-64">
                <Select value={selectedRoleSlug} onValueChange={setSelectedRoleSlug}>
                  <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                  <SelectContent>
                    {roleChoices.map((r) => (
                      <SelectItem key={r.slug} value={r.slug}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1020px]">
              <thead>
                <tr className="bg-[#EDF6FA] text-[#082B4C] text-left">
                  <th className="p-2.5 font-semibold">Profile Section</th>
                  <th className="p-2.5 font-semibold text-center">Sensitive</th>
                  <th className="p-2.5 font-semibold text-center">Explicit Deny</th>
                  <th className="p-2.5 font-semibold">Record Scope</th>
                  {ACTION_COLUMNS.map((ac) => (
                    <th key={ac.key} className="p-2.5 font-semibold text-center">{ac.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SECTION_META.map((sec) => {
                  const rule = getRuleForSection(sec.key)
                  const isSensitive = Boolean(draft.sensitiveSections?.[sec.key])
                  return (
                    <tr
                      key={sec.key}
                      className={cn(
                        'border-t border-[var(--color-border)] align-top',
                        rule.explicitDeny && 'bg-rose-50/70',
                      )}
                    >
                      <td className="p-2.5 font-medium text-[#082B4C]">
                        <div className="flex items-center gap-1.5">
                          <span>{sec.label}</span>
                          {isSensitive && (
                            <Badge variant="warning" className="text-[10px]">Sensitive</Badge>
                          )}
                        </div>
                        {rule.scope === 'selected_classes' && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {availableClasses.map((cls) => {
                              const picked = (rule.selectedClasses ?? []).includes(cls)
                              return (
                                <button
                                  key={cls}
                                  type="button"
                                  onClick={() => {
                                    const curr = rule.selectedClasses ?? []
                                    patchRoleSection(sec.key, {
                                      selectedClasses: picked ? curr.filter((x) => x !== cls) : [...curr, cls],
                                    })
                                  }}
                                  className={cn(
                                    'px-2 py-0.5 rounded border text-[11px] cursor-pointer',
                                    picked ? 'bg-teal-600 text-white border-teal-600' : 'bg-white border-[var(--color-border)]',
                                  )}
                                >
                                  {cls}
                                </button>
                              )
                            })}
                          </div>
                        )}
                        {rule.scope === 'selected_sections' && (
                          <div className="mt-2 flex flex-wrap gap-1.5 max-w-xs">
                            {availableSections.map((cs) => {
                              const picked = (rule.selectedSections ?? []).includes(cs)
                              return (
                                <button
                                  key={cs}
                                  type="button"
                                  onClick={() => {
                                    const curr = rule.selectedSections ?? []
                                    patchRoleSection(sec.key, {
                                      selectedSections: picked ? curr.filter((x) => x !== cs) : [...curr, cs],
                                    })
                                  }}
                                  className={cn(
                                    'px-2 py-0.5 rounded border text-[11px] cursor-pointer',
                                    picked ? 'bg-teal-600 text-white border-teal-600' : 'bg-white border-[var(--color-border)]',
                                  )}
                                >
                                  {cs.replace('|', '-')}
                                </button>
                              )
                            })}
                          </div>
                        )}
                        {rule.scope === 'selected_students' && (
                          <div className="mt-2">
                            <Input
                              value={(rule.selectedStudentIds ?? []).join(', ')}
                              onChange={(e) =>
                                patchRoleSection(sec.key, {
                                  selectedStudentIds: e.target.value
                                    .split(',')
                                    .map((v) => v.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="Comma-separated student IDs"
                              className="h-7 text-[11px]"
                            />
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={isSensitive}
                          onCheckedChange={() => toggleSensitiveSection(sec.key)}
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={Boolean(rule.explicitDeny)}
                          onCheckedChange={() =>
                            patchRoleSection(sec.key, {
                              explicitDeny: !rule.explicitDeny,
                              scope: !rule.explicitDeny ? 'no_access' : rule.scope,
                            })
                          }
                        />
                      </td>
                      <td className="p-2.5 w-52">
                        <Select
                          value={rule.scope}
                          disabled={Boolean(rule.explicitDeny)}
                          onValueChange={(v) => patchRoleSection(sec.key, { scope: v as StudentAccessScope })}
                        >
                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {SCOPE_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value} className="text-xs">
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      {ACTION_COLUMNS.map((ac) => (
                        <td key={ac.key} className="p-2.5 text-center">
                          <Checkbox
                            disabled={Boolean(rule.explicitDeny)}
                            checked={Boolean(rule.actions[ac.key])}
                            onCheckedChange={() => toggleAction(sec.key, ac.key)}
                          />
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* 2. USER EXCEPTIONS */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-[#008C95]" />
                Add User-Level Override or Explicit Deny
              </CardTitle>
              <CardDescription>
                User-level Explicit Deny always blocks access even if the user&apos;s role allows it. Multi-role conflicts always favor Explicit Deny first.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">User Account</label>
                  <Select value={exUserId || undefined} onValueChange={setExUserId}>
                    <SelectTrigger><SelectValue placeholder="Select user" /></SelectTrigger>
                    <SelectContent>
                      {usersList.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.firstName} {u.lastName} ({u.role})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Profile Section</label>
                  <Select value={exSection} onValueChange={(v) => setExSection(v as StudentProfileSectionKey)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SECTION_META.map((s) => (
                        <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Scope</label>
                  <Select value={exScope} disabled={exDeny} onValueChange={(v) => setExScope(v as StudentAccessScope)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SCOPE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  label="Reason / Justification"
                  value={exReason}
                  onChange={(e) => setExReason(e.target.value)}
                  placeholder="Optional compliance note"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 rounded-xl border border-[var(--color-border)] bg-[#EDF6FA]/60 p-3 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-rose-700 cursor-pointer">
                  <Checkbox checked={exDeny} onCheckedChange={(v) => setExDeny(Boolean(v))} />
                  Explicit Deny (Blocks all access)
                </label>
                {!exDeny && (
                  <>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <Checkbox checked={exView} onCheckedChange={(v) => setExView(Boolean(v))} /> View
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <Checkbox checked={exEdit} onCheckedChange={(v) => setExEdit(Boolean(v))} /> Edit
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <Checkbox checked={exDownload} onCheckedChange={(v) => setExDownload(Boolean(v))} /> Download
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <Checkbox checked={exExport} onCheckedChange={(v) => setExExport(Boolean(v))} /> Export
                    </label>
                  </>
                )}
                <Button size="sm" onClick={handleAddUserException} className="ml-auto">
                  Add Exception Rule
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              {draft.userExceptions.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)]">No user-level exceptions configured.</p>
              ) : (
                <div className="space-y-2">
                  {draft.userExceptions.map((ex) => (
                    <div
                      key={ex.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm',
                        ex.explicitDeny ? 'border-rose-200 bg-rose-50/70' : 'border-[var(--color-border)] bg-white',
                      )}
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#082B4C]">{ex.userName || ex.userId}</span>
                          <Badge variant={ex.explicitDeny ? 'danger' : 'secondary'}>
                            {ex.explicitDeny ? 'EXPLICIT DENY' : 'ALLOW OVERRIDE'}
                          </Badge>
                          <Badge variant="outline">{ex.section}</Badge>
                          <span className="text-xs text-[#52677D]">Scope: {ex.scope}</span>
                        </div>
                        {ex.reason && <p className="text-xs text-[var(--color-muted)]">{ex.reason}</p>}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-rose-600"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            userExceptions: prev.userExceptions.filter((item) => item.id !== ex.id),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* 3. HEALTH FIELD CONTROLS */}
      {activeTab === 'health' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartPulse className="h-5 w-5 text-rose-600" />
              Granular Health &amp; Medical Attribute Controls
            </CardTitle>
            <CardDescription>
              Separate emergency safety fields (Blood Group &amp; Allergies) from confidential medical history, medications, vaccinations, checkups, and certificates.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1100px]">
              <thead>
                <tr className="bg-[#EDF6FA] text-[#082B4C] text-left">
                  <th className="p-2.5 font-semibold">Role</th>
                  {HEALTH_FLAGS.map((f) => (
                    <th key={f.key} className="p-2.5 font-semibold text-center">{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draft.healthPermissionRules.map((rule) => (
                  <tr
                    key={rule.roleSlug}
                    className={cn(
                      'border-t border-[var(--color-border)]',
                      rule.explicitDeny && 'bg-rose-50/70',
                    )}
                  >
                    <td className="p-2.5 font-semibold capitalize text-[#082B4C]">
                      {rule.roleSlug.replace(/_/g, ' ')}
                    </td>
                    {HEALTH_FLAGS.map((f) => (
                      <td key={f.key} className="p-2.5 text-center">
                        <Checkbox
                          checked={Boolean(rule[f.key])}
                          onCheckedChange={() => handleToggleHealthFlag(rule.roleSlug, f.key)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* 4. DISCIPLINE CONFIDENTIALITY */}
      {activeTab === 'discipline' && (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-5 w-5 text-[#008C95]" />
                  Discipline Incident Categories &amp; Confidentiality
                </CardTitle>
                <CardDescription>
                  Control sensitivity, default classification, and per-role actions for every discipline category.
                </CardDescription>
              </div>
              <div className="w-full sm:w-56">
                <Select value={selectedDisciplineRole} onValueChange={setSelectedDisciplineRole}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {roleChoices.map((r) => (
                      <SelectItem key={r.slug} value={r.slug}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#EDF6FA] text-[#082B4C] text-left">
                  <th className="p-2.5 font-semibold">Category</th>
                  <th className="p-2.5 font-semibold text-center">Sensitive</th>
                  <th className="p-2.5 font-semibold">Default Confidentiality</th>
                  <th className="p-2.5 font-semibold text-center">Deny Role</th>
                  <th className="p-2.5 font-semibold text-center">View</th>
                  <th className="p-2.5 font-semibold text-center">Create</th>
                  <th className="p-2.5 font-semibold text-center">Edit</th>
                  <th className="p-2.5 font-semibold text-center">Delete</th>
                  <th className="p-2.5 font-semibold text-center">Approve</th>
                </tr>
              </thead>
              <tbody>
                {draft.disciplineCategoryRules.map((cat, idx) => {
                  const roleAction = cat.roleActions?.[selectedDisciplineRole] ?? {
                    view: false,
                    create: false,
                    edit: false,
                    delete: false,
                    approve: false,
                    explicitDeny: false,
                  }
                  const patchCatAction = (patch: Partial<typeof roleAction>) => {
                    updateDraft((prev) => {
                      const next = [...prev.disciplineCategoryRules]
                      next[idx] = {
                        ...cat,
                        roleActions: {
                          ...cat.roleActions,
                          [selectedDisciplineRole]: { ...roleAction, ...patch },
                        },
                      }
                      return { ...prev, disciplineCategoryRules: next }
                    })
                  }
                  return (
                    <tr key={cat.category} className={cn('border-t border-[var(--color-border)]', roleAction.explicitDeny && 'bg-rose-50/70')}>
                      <td className="p-2.5 font-medium text-[#082B4C]">{cat.category}</td>
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={cat.sensitive}
                          onCheckedChange={() =>
                            updateDraft((prev) => {
                              const next = [...prev.disciplineCategoryRules]
                              next[idx] = { ...cat, sensitive: !cat.sensitive }
                              return { ...prev, disciplineCategoryRules: next }
                            })
                          }
                        />
                      </td>
                      <td className="p-2.5 w-44">
                        <Select
                          value={cat.defaultConfidentiality}
                          onValueChange={(v) =>
                            updateDraft((prev) => {
                              const next = [...prev.disciplineCategoryRules]
                              next[idx] = {
                                ...cat,
                                defaultConfidentiality: v as 'standard' | 'restricted' | 'highly_confidential',
                              }
                              return { ...prev, disciplineCategoryRules: next }
                            })
                          }
                        >
                          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="standard">Standard</SelectItem>
                            <SelectItem value="restricted">Restricted</SelectItem>
                            <SelectItem value="highly_confidential">Highly Confidential</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={Boolean(roleAction.explicitDeny)}
                          onCheckedChange={() => patchCatAction({ explicitDeny: !roleAction.explicitDeny })}
                        />
                      </td>
                      {(['view', 'create', 'edit', 'delete', 'approve'] as const).map((k) => (
                        <td key={k} className="p-2.5 text-center">
                          <Checkbox
                            disabled={Boolean(roleAction.explicitDeny)}
                            checked={Boolean(roleAction[k])}
                            onCheckedChange={() => patchCatAction({ [k]: !roleAction[k] })}
                          />
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* 5. PREVIEW EFFECTIVE ACCESS */}
      {activeTab === 'preview' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="h-5 w-5 text-[#008C95]" />
              Preview Effective Student Data Permissions
            </CardTitle>
            <CardDescription>
              Simulate the exact backend access evaluation for any role or specific user against any student record.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">Simulate Role</label>
                <Select value={previewRole} disabled={Boolean(previewUserId)} onValueChange={setPreviewRole}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {roleChoices.map((r) => (
                      <SelectItem key={r.slug} value={r.slug}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Or Specific User (includes exceptions &amp; class/subject links)</label>
                <Select value={previewUserId || '__none__'} onValueChange={(v) => setPreviewUserId(v === '__none__' ? '' : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Simulate Role Only</SelectItem>
                    {usersList.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.role})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Target Student (optional)</label>
                <Select value={previewStudentId || '__none__'} onValueChange={(v) => setPreviewStudentId(v === '__none__' ? '' : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Any student</SelectItem>
                    {studentsList.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.firstName} {s.lastName} ({s.class}-{s.section})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button isLoading={previewLoading} onClick={handleRunPreview}>
                <Eye className="h-4 w-4 mr-1.5" />
                Run Simulation
              </Button>
            </div>

            {previewResult && (
              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#082B4C]">Resolved Roles:</span>
                  {previewResult.roleSlugs.map((r) => (
                    <Badge key={r} variant="secondary" className="capitalize">{r.replace(/_/g, ' ')}</Badge>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SECTION_META.map((sec) => {
                    const eff = previewResult.sections[sec.key]
                    if (!eff) return null
                    const enabledActions = ACTION_COLUMNS.filter((a) => eff.actions[a.key]).map((a) => a.label)
                    return (
                      <div key={sec.key} className="rounded-xl border border-[var(--color-border)] bg-white p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#082B4C]">{sec.label}</span>
                          {eff.actions.view ? (
                            <Badge className="bg-emerald-600 text-white text-[10px]">Allowed ({eff.scope})</Badge>
                          ) : (
                            <Badge variant="danger" className="text-[10px]">Denied</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-[#52677D]">
                          Actions: {enabledActions.length > 0 ? enabledActions.join(', ') : 'None'}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 6. SECURITY AUDIT LOGS */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-5 w-5 text-[#008C95]" />
                  Student Data Access &amp; Permission Audit Trail
                </CardTitle>
                <CardDescription>
                  Tracks profile views, sensitive section reads, document downloads, exports, edits, policy changes, and denied attempts without leaking PHI.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={auditGranted || '__all__'} onValueChange={(v) => setAuditGranted(v === '__all__' ? '' : v)}>
                  <SelectTrigger className="w-36 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Results</SelectItem>
                    <SelectItem value="true">Granted Only</SelectItem>
                    <SelectItem value="false">Denied Only</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={auditAction || '__all__'} onValueChange={(v) => setAuditAction(v === '__all__' ? '' : v)}>
                  <SelectTrigger className="w-40 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Actions</SelectItem>
                    <SelectItem value="view">View</SelectItem>
                    <SelectItem value="create">Create</SelectItem>
                    <SelectItem value="edit">Edit</SelectItem>
                    <SelectItem value="delete">Delete</SelectItem>
                    <SelectItem value="download">Download</SelectItem>
                    <SelectItem value="export">Export</SelectItem>
                    <SelectItem value="permission_denied">Denied Attempts</SelectItem>
                    <SelectItem value="manage_permissions">Policy Updates</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={() => refetchAudit()}>
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#EDF6FA] text-[#082B4C] text-left">
                  <th className="p-2.5">Timestamp</th>
                  <th className="p-2.5">User</th>
                  <th className="p-2.5">Role</th>
                  <th className="p-2.5">Section / Student</th>
                  <th className="p-2.5">Action</th>
                  <th className="p-2.5">Result</th>
                </tr>
              </thead>
              <tbody>
                {(auditData?.data ?? []).map((log) => (
                  <tr key={log.id} className="border-t border-[var(--color-border)]">
                    <td className="p-2.5 whitespace-nowrap text-[var(--color-muted)]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-2.5 font-medium">{log.userName}</td>
                    <td className="p-2.5 capitalize">{log.userRole.replace(/_/g, ' ')}</td>
                    <td className="p-2.5">
                      {log.profileSection}
                      {log.studentId ? <span className="text-[var(--color-muted)]"> · {log.studentId}</span> : null}
                    </td>
                    <td className="p-2.5 capitalize">{log.action.replace(/_/g, ' ')}</td>
                    <td className="p-2.5">
                      {log.granted ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Granted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium" title={log.reason}>
                          <ShieldAlert className="h-3.5 w-3.5" /> Denied {log.reason ? `(${log.reason})` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {(auditData?.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[var(--color-muted)]">
                      No audit events match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title="Confirm Student Data Access Policy Changes"
        description="Updating role scopes, sensitive data locks, or user exceptions immediately enforces new access rules across Student Profiles, Documents, Health, Discipline, and Finance APIs. Proceed?"
        confirmLabel="Apply Policy Changes"
        isLoading={update.isPending}
        onConfirm={handleConfirmSave}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset policy to school defaults?"
        description="All custom role scopes, explicit user overrides, and sensitive field adjustments for this school will revert to baseline security defaults."
        variant="destructive"
        confirmLabel="Reset Policy"
        isLoading={reset.isPending}
        onConfirm={() => {
          setConfirmResetOpen(false)
          reset.mutate(schoolId)
        }}
      />
    </div>
  )
}
