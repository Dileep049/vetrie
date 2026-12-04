import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Users, BookOpen } from 'lucide-react'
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
  Button, Card, CardContent, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui'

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

  const [newSection, setNewSection] = useState('')
  const [subjectName, setSubjectName] = useState('')
  const [subjectTeacherId, setSubjectTeacherId] = useState('')
  const [subjectSectionId, setSubjectSectionId] = useState('')

  const { data: subjects = [] } = useClassSubjects({
    ...scope,
    classId: activeClassId || undefined,
  })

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
    const sections = sectionNames
      .split(/[,/\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((name) => ({ name }))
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
        actions={canManage && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> New Class
          </Button>
        )}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <CardContent className="p-4 space-y-2">
            <p className="text-sm font-medium mb-2">Classes</p>
            {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
            {!isLoading && classes.length === 0 && (
              <p className="text-sm text-[var(--color-muted)]">No classes yet. Create Grade 1, 2, 3…</p>
            )}
            {classes.map((cls) => (
              <div
                key={cls.id}
                className={`flex items-start gap-1 rounded-lg border ${
                  (selected?.id === cls.id)
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5'
                    : 'border-[var(--color-border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(cls.id)}
                  className="flex-1 text-left px-3 py-2 text-sm"
                >
                  <p className="font-medium">Class {cls.gradeLabel || cls.name}</p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {cls.academicYear} · {(cls.sections || []).map((s) => s.name).join(', ') || 'No sections'}
                  </p>
                </button>
                {canManage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-1 mr-1 shrink-0"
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
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="p-4 space-y-6">
            {!selected ? (
              <p className="text-sm text-[var(--color-muted)]">Select a class to manage sections and subjects.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">Class {selected.gradeLabel}</h3>
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Edit class"
                          onClick={() => openEditClass(selected)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">AY {selected.academicYear}</p>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <Input
                        placeholder="New section (e.g. C)"
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                        className="w-36"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!newSection.trim() || mutations.addSection.isPending}
                        onClick={() => {
                          mutations.addSection.mutate(
                            { classId: selected.id, data: { name: newSection.trim() } },
                            { onSuccess: () => setNewSection('') },
                          )
                        }}
                      >
                        Add section
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <Users className="h-4 w-4" /> Sections & staff
                  </p>
                  {(selected.sections || []).map((sec) => (
                    <div key={sec.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm">Section {sec.name}</p>
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit section ${sec.name}`}
                            onClick={() => openEditSection(sec)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-[var(--color-muted)] mb-1">Class teacher</p>
                          <Select
                            value={sec.classTeacherId || '__none__'}
                            onValueChange={(v) => {
                              if (!canManage) return
                              const t = teachers.find((x) => x.id === v)
                              updateSectionStaff(sec, {
                                classTeacherId: v === '__none__' ? '' : v,
                                classTeacherName: t?.name || '',
                              })
                            }}
                            disabled={!canManage}
                          >
                            <SelectTrigger><SelectValue placeholder="Select teacher" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Unassigned</SelectItem>
                              {teachers.map((t) => (
                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <p className="text-xs text-[var(--color-muted)] mb-1">Coordinator</p>
                          <Select
                            value={sec.coordinatorId || '__none__'}
                            onValueChange={(v) => {
                              if (!canManage) return
                              const t = teachers.find((x) => x.id === v)
                              updateSectionStaff(sec, {
                                coordinatorId: v === '__none__' ? '' : v,
                                coordinatorName: t?.name || '',
                              })
                            }}
                            disabled={!canManage}
                          >
                            <SelectTrigger><SelectValue placeholder="Select coordinator" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Unassigned</SelectItem>
                              {teachers.map((t) => (
                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
                  <p className="text-sm font-medium flex items-center gap-2">
                    <BookOpen className="h-4 w-4" /> Subject teachers
                  </p>
                  {canManage && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                      <div>
                        <p className="text-xs text-[var(--color-muted)] mb-1">Section</p>
                        <Select
                          value={subjectSectionId || selected.sections?.[0]?.id || ''}
                          onValueChange={setSubjectSectionId}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(selected.sections || []).map((s) => (
                              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        label="Subject"
                        value={subjectName}
                        onChange={(e) => setSubjectName(e.target.value)}
                        placeholder="Mathematics"
                      />
                      <div>
                        <p className="text-xs text-[var(--color-muted)] mb-1">Teacher</p>
                        <Select value={subjectTeacherId} onValueChange={setSubjectTeacherId}>
                          <SelectTrigger><SelectValue placeholder="Teacher" /></SelectTrigger>
                          <SelectContent>
                            {teachers.map((t) => (
                              <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        disabled={!subjectName.trim() || !subjectTeacherId || mutations.upsertSubject.isPending}
                        onClick={() => {
                          const sectionId = subjectSectionId || selected.sections?.[0]?.id
                          const teacher = teachers.find((t) => t.id === subjectTeacherId)
                          if (!sectionId || !teacher) return
                          mutations.upsertSubject.mutate(
                            {
                              classId: selected.id,
                              sectionId,
                              subject: subjectName.trim(),
                              teacherId: teacher.id,
                              teacherName: teacher.name,
                            },
                            { onSuccess: () => { setSubjectName(''); setSubjectTeacherId('') } },
                          )
                        }}
                      >
                        Assign
                      </Button>
                    </div>
                  )}
                  <div className="space-y-2">
                    {subjects.length === 0 && (
                      <p className="text-sm text-[var(--color-muted)]">No subject allocations yet.</p>
                    )}
                    {subjects.map((row) => (
                      <div
                        key={row.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">{row.subject}</p>
                          <p className="text-xs text-[var(--color-muted)]">
                            Section {row.sectionName} · {row.teacherName}
                          </p>
                        </div>
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => mutations.removeSubject.mutate(row.id)}
                          >
                            <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create class / grade</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              label="Grade / Class (e.g. 1, 10, Nursery)"
              value={gradeLabel}
              onChange={(e) => setGradeLabel(e.target.value)}
            />
            <Input
              label="Academic year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            />
            <Input
              label="Sections (comma-separated)"
              value={sectionNames}
              onChange={(e) => setSectionNames(e.target.value)}
              placeholder="A,B,C"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              disabled={!gradeLabel.trim() || mutations.create.isPending}
              onClick={createClass}
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editClassOpen} onOpenChange={setEditClassOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit class / grade</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              label="Grade / Class (e.g. 1, 10, Nursery)"
              value={editGradeLabel}
              onChange={(e) => setEditGradeLabel(e.target.value)}
            />
            <Input
              label="Academic year"
              value={editAcademicYear}
              onChange={(e) => setEditAcademicYear(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditClassOpen(false)}>Cancel</Button>
            <Button
              disabled={!editGradeLabel.trim() || mutations.update.isPending}
              onClick={saveClassEdit}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editSection}
        onOpenChange={(open) => {
          if (!open) {
            setEditSection(null)
            setEditSectionName('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit section</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              label="Section name"
              value={editSectionName}
              onChange={(e) => setEditSectionName(e.target.value)}
              placeholder="A"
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
              onClick={saveSectionEdit}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
