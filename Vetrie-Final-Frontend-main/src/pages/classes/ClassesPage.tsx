import { useMemo, useState } from 'react'
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Users,
  ArrowUpRight,
} from 'lucide-react'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useSchoolClasses,
  useSchoolClassMutations,
  useClassSubjects,
  useStaff,
} from '@/features/school/hooks/useSchool'
import type { SchoolClass, ClassSection } from '@/features/school/types/schoolClass'
import {
  ConnectedSubjectSelect,
  ConnectedTeacherSelect,
} from '@/features/school/components/ConnectedAcademicSelectors'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonTable,
} from '@/components/ui'
import { cn } from '@/utils/cn'

export default function ClassesPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const canManage = can('classes.create') || can('classes.update') || can('*.*')
  const { data, isLoading, refetch } = useSchoolClasses({ ...scope, limit: 100, status: 'active' })
  const { data: staffData } = useStaff({ ...scope, limit: 100, status: 'active' })
  const mutations = useSchoolClassMutations()

  const classes = data?.data ?? []
  const teachers = useMemo(
    () =>
      (staffData?.data ?? [])
        .filter((s) => s.staffCategory !== 'non_academic')
        .map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName ?? ''}`.trim(),
        })),
    [staffData],
  )

  const [selectedId, setSelectedId] = useState<string>('')
  const selected = classes.find((c) => c.id === selectedId) ?? classes[0] ?? null
  const activeClassId = selected?.id ?? ''

  const [createOpen, setCreateOpen] = useState(false)
  const [gradeLabel, setGradeLabel] = useState('')
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()))
  const [sectionNames, setSectionNames] = useState('A,B')

  const [editClassOpen, setEditClassOpen] = useState(false)
  const [editGradeLabel, setEditGradeLabel] = useState('')
  const [editAcademicYear, setEditAcademicYear] = useState('')

  const [editSection, setEditSection] = useState<ClassSection | null>(null)
  const [editSectionName, setEditSectionName] = useState('')

  const [promoteOpen, setPromoteOpen] = useState(false)
  const [promoSourceClass, setPromoSourceClass] = useState('')
  const [promoSourceSection, setPromoSourceSection] = useState('all')
  const [promoTargetClass, setPromoTargetClass] = useState('')
  const [promoTargetSection, setPromoTargetSection] = useState('A')
  const [promoTargetYear, setPromoTargetYear] = useState('')
  const [promoReason, setPromoReason] = useState('Annual promotion')

  const [newSection, setNewSection] = useState('')
  const [subjectName, setSubjectName] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [subjectTeacherId, setSubjectTeacherId] = useState('')
  const [subjectTeacherName, setSubjectTeacherName] = useState('')
  const [subjectSectionId, setSubjectSectionId] = useState('')

  const { data: subjects = [] } = useClassSubjects({
    ...scope,
    classId: activeClassId || undefined,
  })

  const parsedSectionsPreview = useMemo(
    () =>
      sectionNames
        .split(/[,/\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    [sectionNames],
  )

  const openEditClass = (cls: SchoolClass) => {
    setEditGradeLabel(cls.gradeLabel || cls.name)
    setEditAcademicYear(cls.academicYear)
    setEditClassOpen(true)
  }

  const openEditSection = (sec: ClassSection) => {
    setEditSection(sec)
    setEditSectionName(sec.name)
  }

  const createClass = () => {
    const sections = parsedSectionsPreview.map((name) => ({ name }))
    mutations.create.mutate(
      {
        name: gradeLabel.trim(),
        gradeLabel: gradeLabel.trim(),
        academicYear: academicYear.trim(),
        sections,
        status: 'active',
        ...scope,
      },
      {
        onSuccess: (doc) => {
          setCreateOpen(false)
          setGradeLabel('')
          setSelectedId(doc.id)
          refetch()
        },
      },
    )
  }

  const saveClassEdit = () => {
    if (!selected || !editGradeLabel.trim()) return
    const label = editGradeLabel.trim()
    mutations.update.mutate(
      {
        id: selected.id,
        data: {
          name: label,
          gradeLabel: label,
          academicYear: editAcademicYear.trim() || selected.academicYear,
        },
      },
      {
        onSuccess: () => {
          setEditClassOpen(false)
          refetch()
        },
      },
    )
  }

  const saveSectionEdit = () => {
    if (!selected || !editSection || !editSectionName.trim()) return
    mutations.updateStaff.mutate(
      {
        classId: selected.id,
        sectionId: editSection.id,
        data: { name: editSectionName.trim() },
      },
      {
        onSuccess: () => {
          setEditSection(null)
          setEditSectionName('')
          refetch()
        },
      },
    )
  }

  const updateSectionStaff = (section: ClassSection, patch: Partial<ClassSection>) => {
    if (!selected) return
    mutations.updateStaff.mutate({
      classId: selected.id,
      sectionId: section.id,
      data: patch,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes & Sections"
        description="Create grades with sections, assign class teachers / coordinators, and map subjects to teachers."
        actions={
          canManage && (
            <div className="flex flex-wrap gap-2">
              {classes.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setPromoSourceClass(selected?.gradeLabel || classes[0]?.gradeLabel || '')
                    setPromoSourceSection(selected?.sections?.[0]?.name || 'all')
                    setPromoTargetClass(classes[1]?.gradeLabel || classes[0]?.gradeLabel || '')
                    setPromoTargetSection(classes[1]?.sections?.[0]?.name || classes[0]?.sections?.[0]?.name || 'A')
                    setPromoTargetYear(`${new Date().getFullYear() + 1}-${String(new Date().getFullYear() + 2).slice(-2)}`)
                    setPromoteOpen(true)
                  }}
                >
                  <ArrowUpRight className="h-4 w-4 mr-1" /> Bulk Promote
                </Button>
              )}
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> New Class
              </Button>
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Selectable Classes List */}
        <Card className="border-[#D5E6F2] bg-white shadow-[var(--shadow-sm)] lg:col-span-4">
          <CardHeader className="border-b border-[#EDF4FA] pb-3 pt-4 px-5">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2 text-[#0B1F3A]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E6F4F9] text-[#008C95]">
                  <GraduationCap className="h-4 w-4" />
                </span>
                Classes
              </span>
              <Badge variant="secondary" className="text-[11px]">{classes.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2.5">
            {isLoading && <SkeletonTable rows={4} />}
            {!isLoading && classes.length === 0 && (
              <EmptyState
                icon={GraduationCap}
                title="No classes yet"
                description="Create Grade 1, 2, 3 or Kindergarten classes to get started."
                className="py-8"
              />
            )}
            {classes.map((cls) => {
              const isSelected = selected?.id === cls.id
              return (
                <div
                  key={cls.id}
                  className={cn(
                    'group flex items-center gap-2 rounded-2xl border p-2.5 transition-all duration-150',
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-[var(--shadow-sm)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-primary-border)] hover:bg-[var(--color-card)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(cls.id)}
                    className="flex flex-1 items-center gap-3 text-left min-w-0 cursor-pointer"
                  >
                    <div
                      style={isSelected ? { background: 'var(--color-brand-gradient-active)' } : undefined}
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition-colors',
                        isSelected
                          ? 'text-[var(--color-primary-foreground)] shadow-xs'
                          : 'bg-[var(--color-primary-soft)] text-[var(--color-secondary)]',
                      )}
                    >
                      {(cls.gradeLabel || cls.name).slice(0, 3)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-[var(--color-foreground)]">
                          Class {cls.gradeLabel || cls.name}
                        </p>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                        <span className="font-medium">AY {cls.academicYear}</span>
                        <span>•</span>
                        <span>{(cls.sections || []).length} section(s)</span>
                      </div>
                    </div>
                  </button>
                  {canManage && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="shrink-0 text-[#52677D] hover:bg-[#E6F4F9] hover:text-[#082B4C]"
                      aria-label={`Edit class ${cls.gradeLabel || cls.name}`}
                      onClick={() => {
                        setSelectedId(cls.id)
                        openEditClass(cls)
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Right: Selected Class Details, Sections & Subject Teachers */}
        <Card className="border-[#D5E6F2] bg-white shadow-[var(--shadow-sm)] lg:col-span-8">
          <CardContent className="p-5 sm:p-6 space-y-6">
            {!selected ? (
              <EmptyState
                icon={Layers}
                title="Select a class"
                description="Choose a class on the left to manage its sections, staff assignments, and subjects."
                className="py-12"
              />
            ) : (
              <>
                <div className="flex flex-col gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[var(--color-primary-foreground)] shadow-sm"
                      style={{ background: 'var(--color-brand-gradient-active)' }}
                    >
                      <GraduationCap className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-[var(--color-foreground)]">
                          Class {selected.gradeLabel || selected.name}
                        </h2>
                        <Badge variant="default">AY {selected.academicYear}</Badge>
                        {canManage && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Edit class"
                            onClick={() => openEditClass(selected)}
                            className="h-7 w-7 text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                        {(selected.sections || []).length} active section(s) · {subjects.length} subject allocation(s)
                      </p>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="New section (e.g. C)"
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                        className="h-9 w-40"
                      />
                      <Button
                        size="sm"
                        disabled={!newSection.trim() || mutations.addSection.isPending}
                        onClick={() => {
                          mutations.addSection.mutate(
                            { classId: selected.id, data: { name: newSection.trim() } },
                            { onSuccess: () => setNewSection('') },
                          )
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Section
                      </Button>
                    </div>
                  )}
                </div>

                {/* Sections & Staff */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[var(--color-foreground)] flex items-center gap-2">
                      <Users className="h-4 w-4 text-[var(--color-primary)]" /> Sections &amp; Staff Allocation
                    </h3>
                  </div>
                  <div className="grid gap-3.5 md:grid-cols-2">
                    {(selected.sections || []).map((sec) => {
                      const hasTeacher = Boolean(sec.classTeacherId)
                      const hasCoord = Boolean(sec.coordinatorId)
                      return (
                        <div
                          key={sec.id}
                          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 space-y-3.5 shadow-2xs transition-all hover:border-[var(--color-primary-border)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[image:var(--color-brand-gradient)] text-xs font-bold text-white">
                                {sec.name}
                              </span>
                              <div>
                                <p className="font-bold text-sm text-[var(--color-foreground)]">Section {sec.name}</p>
                                <div className="mt-0.5 flex flex-wrap gap-1.5">
                                  <Badge variant={hasTeacher ? 'success' : 'warning'} className="text-[10px] py-0">
                                    {hasTeacher ? 'Teacher Assigned' : 'Teacher Unassigned'}
                                  </Badge>
                                  <Badge variant={hasCoord ? 'default' : 'outline'} className="text-[10px] py-0">
                                    {hasCoord ? 'Coord. Assigned' : 'Coord. Unassigned'}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                            {canManage && (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Edit section ${sec.name}`}
                                onClick={() => openEditSection(sec)}
                                className="h-8 w-8 text-[var(--color-muted)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3">
                            <ConnectedTeacherSelect
                              roleFilter="class_teacher"
                              academicYear={selected.academicYear}
                              classId={selected.id}
                              className={selected.gradeLabel}
                              sectionId={sec.id}
                              sectionName={sec.name}
                              allowUnassigned
                              requireSubject={false}
                              label="Class Teacher"
                              placeholder={sec.classTeacherName || 'Unassigned'}
                              value={sec.classTeacherId || ''}
                              onChange={(id, name) => {
                                if (!canManage) return
                                updateSectionStaff(sec, {
                                  classTeacherId: id,
                                  classTeacherName: name,
                                })
                              }}
                              disabled={!canManage}
                            />

                            <ConnectedTeacherSelect
                              roleFilter="coordinator"
                              academicYear={selected.academicYear}
                              classId={selected.id}
                              className={selected.gradeLabel}
                              sectionId={sec.id}
                              sectionName={sec.name}
                              allowUnassigned
                              requireSubject={false}
                              label="Coordinator"
                              placeholder={sec.coordinatorName || 'Unassigned'}
                              value={sec.coordinatorId || ''}
                              onChange={(id, name) => {
                                if (!canManage) return
                                updateSectionStaff(sec, {
                                  coordinatorId: id,
                                  coordinatorName: name,
                                })
                              }}
                              disabled={!canManage}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Subject Teachers */}
                <div className="space-y-3.5 border-t border-[var(--color-border)] pt-5">
                  <h3 className="text-sm font-bold text-[var(--color-foreground)] flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[var(--color-primary)]" /> Subject Teachers
                  </h3>

                  {canManage && (
                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-3">
                        <Select
                          value={subjectSectionId || selected.sections?.[0]?.id || ''}
                          onValueChange={(v) => {
                            setSubjectSectionId(v)
                            setSubjectName('')
                            setSubjectId('')
                            setSubjectTeacherId('')
                            setSubjectTeacherName('')
                          }}
                        >
                          <SelectTrigger label="Section">
                            <SelectValue placeholder="Section" />
                          </SelectTrigger>
                          <SelectContent>
                            {(selected.sections || []).map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                Section {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-4">
                        <ConnectedSubjectSelect
                          academicYear={selected.academicYear}
                          classId={selected.id}
                          className={selected.gradeLabel}
                          sectionId={subjectSectionId || selected.sections?.[0]?.id}
                          sectionName={
                            (selected.sections || []).find(
                              (s) => s.id === (subjectSectionId || selected.sections?.[0]?.id),
                            )?.name
                          }
                          value={subjectName}
                          onChange={(name, id) => {
                            setSubjectName(name)
                            setSubjectId(id ?? '')
                            setSubjectTeacherId('')
                            setSubjectTeacherName('')
                          }}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <ConnectedTeacherSelect
                          roleFilter="subject_teacher"
                          academicYear={selected.academicYear}
                          classId={selected.id}
                          className={selected.gradeLabel}
                          sectionId={subjectSectionId || selected.sections?.[0]?.id}
                          sectionName={
                            (selected.sections || []).find(
                              (s) => s.id === (subjectSectionId || selected.sections?.[0]?.id),
                            )?.name
                          }
                          subject={subjectName}
                          subjectId={subjectId || undefined}
                          value={subjectTeacherId}
                          onChange={(id, name) => {
                            setSubjectTeacherId(id)
                            setSubjectTeacherName(name)
                          }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Button
                          className="w-full"
                          disabled={!subjectName.trim() || !subjectTeacherId || mutations.upsertSubject.isPending}
                          onClick={() => {
                            const sectionId = subjectSectionId || selected.sections?.[0]?.id
                            const teacher = teachers.find((t) => t.id === subjectTeacherId)
                            const resolvedName = subjectTeacherName || teacher?.name || ''
                            if (!sectionId || !subjectTeacherId || !resolvedName) return
                            mutations.upsertSubject.mutate(
                              {
                                classId: selected.id,
                                sectionId,
                                academicYear: selected.academicYear,
                                subjectId: subjectId || undefined,
                                subject: subjectName.trim(),
                                teacherId: subjectTeacherId,
                                teacherName: resolvedName,
                              },
                              {
                                onSuccess: () => {
                                  setSubjectName('')
                                  setSubjectId('')
                                  setSubjectTeacherId('')
                                  setSubjectTeacherName('')
                                },
                              },
                            )
                          }}
                        >
                          <UserCheck className="h-4 w-4" /> Assign
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {subjects.length === 0 ? (
                      <EmptyState
                        icon={BookOpen}
                        title="No subject allocations yet"
                        description="Use the form above to assign subject teachers to sections."
                        className="py-6"
                      />
                    ) : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {subjects.map((row) => (
                          <div
                            key={row.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2.5 text-sm shadow-2xs transition-colors hover:border-[var(--color-primary-border)]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                                <BookOpen className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[var(--color-foreground)]">{row.subject}</p>
                                <p className="truncate text-xs text-[var(--color-muted)]">
                                  Section {row.sectionName} · {row.teacherName}
                                </p>
                              </div>
                            </div>
                            {canManage && (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Remove ${row.subject}`}
                                onClick={() => mutations.removeSubject.mutate(row.id)}
                                className="shrink-0 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Class / Grade Popup */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader icon={<GraduationCap className="h-5 w-5" />}>
            <DialogTitle>Create Class / Grade</DialogTitle>
            <DialogDescription>
              Set up a new grade, link its academic year, and initialize classroom sections.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <Input
              label="Grade / Class"
              placeholder="e.g. Grade 1, 10, Nursery"
              value={gradeLabel}
              onChange={(e) => setGradeLabel(e.target.value)}
              leftIcon={<GraduationCap className="h-4 w-4" />}
              required
            />
            <Input
              label="Academic Year"
              placeholder="e.g. 2026-2027"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              leftIcon={<Calendar className="h-4 w-4" />}
              required
            />
            <div className="space-y-2">
              <Input
                label="Sections (comma-separated)"
                value={sectionNames}
                onChange={(e) => setSectionNames(e.target.value)}
                placeholder="A, B, C"
                leftIcon={<Layers className="h-4 w-4" />}
                hint="Separate multiple sections with commas or spaces."
              />
              {parsedSectionsPreview.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DCEBF5] bg-[#F4FAFD] px-3 py-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#52677D]">
                    Preview:
                  </span>
                  {parsedSectionsPreview.map((sec, idx) => (
                    <Badge key={`${sec}-${idx}`} variant="default" className="text-xs">
                      <CheckCircle2 className="h-3 w-3" /> Section {sec}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!gradeLabel.trim() || mutations.create.isPending}
              isLoading={mutations.create.isPending}
              onClick={createClass}
            >
              <Plus className="h-4 w-4" /> Create Class
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Class / Grade Popup */}
      <Dialog open={editClassOpen} onOpenChange={setEditClassOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader icon={<Pencil className="h-5 w-5" />}>
            <DialogTitle>Edit Class / Grade</DialogTitle>
            <DialogDescription>
              Update the display label or academic year for this class.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <Input
              label="Grade / Class"
              value={editGradeLabel}
              onChange={(e) => setEditGradeLabel(e.target.value)}
              leftIcon={<GraduationCap className="h-4 w-4" />}
              required
            />
            <Input
              label="Academic Year"
              value={editAcademicYear}
              onChange={(e) => setEditAcademicYear(e.target.value)}
              leftIcon={<Calendar className="h-4 w-4" />}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditClassOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!editGradeLabel.trim() || mutations.update.isPending}
              isLoading={mutations.update.isPending}
              onClick={saveClassEdit}
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Section Popup */}
      <Dialog
        open={!!editSection}
        onOpenChange={(open) => {
          if (!open) {
            setEditSection(null)
            setEditSectionName('')
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader icon={<Layers className="h-5 w-5" />}>
            <DialogTitle>Edit Section</DialogTitle>
            <DialogDescription>Rename this section cleanly across schedules and rosters.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              label="Section Name"
              value={editSectionName}
              onChange={(e) => setEditSectionName(e.target.value)}
              placeholder="A"
              leftIcon={<Layers className="h-4 w-4" />}
              required
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditSection(null)
                setEditSectionName('')
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={!editSectionName.trim() || mutations.updateStaff.isPending}
              isLoading={mutations.updateStaff.isPending}
              onClick={saveSectionEdit}
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Student Promotion Dialog */}
      <Dialog open={promoteOpen} onOpenChange={setPromoteOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader icon={<ArrowUpRight className="h-5 w-5" />}>
            <DialogTitle>Bulk Promote Students</DialogTitle>
            <DialogDescription>
              Promote active students from a class/section into the next academic year while preserving all prior marks, attendance, and enrollment history.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select value={promoSourceClass} onValueChange={setPromoSourceClass}>
                <SelectTrigger label="Source Class">
                  <SelectValue placeholder="Select class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.gradeLabel || c.name}>
                      {c.gradeLabel || c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                label="Source Section (or 'all')"
                value={promoSourceSection}
                onChange={(e) => setPromoSourceSection(e.target.value)}
                placeholder="all or A"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Target Academic Year"
                value={promoTargetYear}
                onChange={(e) => setPromoTargetYear(e.target.value)}
                placeholder="2027-28"
                required
              />
              <Select value={promoTargetClass} onValueChange={setPromoTargetClass}>
                <SelectTrigger label="Target Class">
                  <SelectValue placeholder="Select target class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={`t-${c.id}`} value={c.gradeLabel || c.name}>
                      {c.gradeLabel || c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                label="Target Section"
                value={promoTargetSection}
                onChange={(e) => setPromoTargetSection(e.target.value.toUpperCase())}
                placeholder="A"
                required
              />
            </div>

            <Input
              label="Promotion Reason"
              value={promoReason}
              onChange={(e) => setPromoReason(e.target.value)}
              placeholder="Annual academic progression"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPromoteOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !promoSourceClass ||
                !promoTargetClass ||
                !promoTargetSection.trim() ||
                !promoTargetYear.trim() ||
                mutations.bulkPromote.isPending
              }
              isLoading={mutations.bulkPromote.isPending}
              onClick={() => {
                mutations.bulkPromote.mutate(
                  {
                    sourceClass: promoSourceClass,
                    sourceSection:
                      promoSourceSection.trim().toLowerCase() === 'all'
                        ? undefined
                        : promoSourceSection.trim(),
                    targetClass: promoTargetClass,
                    targetSection: promoTargetSection.trim().toUpperCase(),
                    targetAcademicYear: promoTargetYear.trim(),
                    reason: promoReason.trim() || undefined,
                  },
                  {
                    onSuccess: () => {
                      setPromoteOpen(false)
                      refetch()
                    },
                  },
                )
              }}
            >
              Promote Students
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
