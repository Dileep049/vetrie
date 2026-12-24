import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Trash2 } from 'lucide-react'
import { useStudentHub } from './hubContext'
import { useStudentHealth, useStudentHealthMutations } from '../../hooks/useSchool'
import { schoolService } from '../../services/schoolService'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { Section, Field } from './shared'
import { IMAGE_INPUT_ACCEPT, readDocumentOrImageAsDataUrl } from '@/utils/fileToDataUrl'
import {
  Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import type { StudentMedicalRecordCategory } from '../../types/student'

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']
const CHECKUP_TYPES = ['annual', 'dental', 'vision', 'general', 'other'] as const
const MEDICAL_CATEGORIES: StudentMedicalRecordCategory[] = [
  'illness', 'injury', 'chronic', 'surgery', 'other',
]

export function StudentHealthTab() {
  const {
    studentId,
    canViewEmergencyHealth,
    canViewFullHealth,
    canManageHealth,
    canSection,
    readOnly,
    basePath,
  } = useStudentHub()

  const canReadHealth = canSection('health', 'view') || canViewEmergencyHealth

  const { data: health, isLoading, isError, refetch } = useStudentHealth(
    canReadHealth ? studentId : null,
  )
  const {
    updateSummary,
    addVaccination,
    deleteVaccination,
    addCheckup,
    deleteCheckup,
    addMedicalRecord,
    deleteMedicalRecord,
  } = useStudentHealthMutations()

  const [bloodGroup, setBloodGroup] = useState('')
  const [allergies, setAllergies] = useState('')
  const [medications, setMedications] = useState('')
  const [specialNeeds, setSpecialNeeds] = useState('')
  const [medicalNotes, setMedicalNotes] = useState('')

  const [vacName, setVacName] = useState('')
  const [vacDose, setVacDose] = useState('')
  const [vacDate, setVacDate] = useState('')
  const [vacNext, setVacNext] = useState('')

  const [chkDate, setChkDate] = useState('')
  const [chkType, setChkType] = useState<string>('general')
  const [chkHeight, setChkHeight] = useState('')
  const [chkWeight, setChkWeight] = useState('')
  const [chkFindings, setChkFindings] = useState('')

  const [medTitle, setMedTitle] = useState('')
  const [medDate, setMedDate] = useState('')
  const [medCategory, setMedCategory] = useState<StudentMedicalRecordCategory>('illness')
  const [medDescription, setMedDescription] = useState('')
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const [attachmentProgress, setAttachmentProgress] = useState(0)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [medTreatment, setMedTreatment] = useState('')

  useEffect(() => {
    if (!health?.summary) return
    setBloodGroup(health.summary.bloodGroup || '')
    setAllergies(health.summary.allergies || '')
    setMedications(health.summary.medications || '')
    setSpecialNeeds(health.summary.specialNeeds || '')
    setMedicalNotes(health.summary.medicalNotes || '')
  }, [health?.summary])

  if (!canReadHealth) {
    return (
      <p className="text-sm text-[var(--color-muted)]">
        You do not have permission to view health information for this student.
      </p>
    )
  }

  if (isLoading) {
    return <p className="text-sm text-[var(--color-muted)]">Loading health records…</p>
  }

  if (isError || !health) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-[var(--color-danger)]">Failed to load health records.</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }

  const fp = health.fieldPermissions
  const canEdit = Boolean((canManageHealth || fp?.canEdit || canSection('health', 'edit')) && !readOnly)
  const canCreateRecords = Boolean((canManageHealth || fp?.canEdit || canSection('health', 'create')) && !readOnly)
  const canDeleteRecords = Boolean((canManageHealth || fp?.canEdit || canSection('health', 'delete')) && !readOnly)
  const showFullSections = Boolean(canViewFullHealth || fp?.medicalHistory)
  const showVacc = Boolean(fp ? fp.vaccinations : (canViewFullHealth || readOnly))
  const showCheckups = Boolean(fp ? fp.checkups : (canViewFullHealth || readOnly))
  const showMedicalRecords = Boolean(fp ? fp.medicalHistory : canViewFullHealth)

  const saveSummary = () => {
    updateSummary.mutate({
      id: studentId,
      data: {
        bloodGroup: bloodGroup || undefined,
        allergies: allergies || undefined,
        medications: medications || undefined,
        specialNeeds: specialNeeds || undefined,
        medicalNotes: medicalNotes || undefined,
      },
    })
  }

  const submitVaccination = () => {
    if (!vacName.trim() || !vacDate) {
      toast.error('Vaccine name and date are required')
      return
    }
    addVaccination.mutate({
      id: studentId,
      data: {
        vaccineName: vacName.trim(),
        dose: vacDose.trim() || undefined,
        administeredOn: vacDate,
        nextDueOn: vacNext || undefined,
      },
    }, {
      onSuccess: () => {
        setVacName('')
        setVacDose('')
        setVacDate('')
        setVacNext('')
      },
    })
  }

  const submitCheckup = () => {
    if (!chkDate) {
      toast.error('Check-up date is required')
      return
    }
    addCheckup.mutate({
      id: studentId,
      data: {
        checkupDate: chkDate,
        type: chkType,
        heightCm: chkHeight ? Number(chkHeight) : undefined,
        weightKg: chkWeight ? Number(chkWeight) : undefined,
        findings: chkFindings.trim() || undefined,
      },
    }, {
      onSuccess: () => {
        setChkDate('')
        setChkHeight('')
        setChkWeight('')
        setChkFindings('')
      },
    })
  }

  const submitMedicalRecord = () => {
    if (!medTitle.trim() || !medDate) {
      toast.error('Title and date are required')
      return
    }
    addMedicalRecord.mutate({
      id: studentId,
      data: {
        title: medTitle.trim(),
        recordDate: medDate,
        category: medCategory,
        description: medDescription.trim() || undefined,
        treatment: medTreatment.trim() || undefined,
      },
    }, {
      onSuccess: () => {
        setMedTitle('')
        setMedDate('')
        setMedDescription('')
        setMedTreatment('')
      },
    })
  }

  const uploadAttachment = async (file: File, onUrl: (url: string) => void) => {
    setAttachmentError(null)
    setUploadingAttachment(true)
    setAttachmentProgress(0)
    try {
      const payload = await readDocumentOrImageAsDataUrl(file)
      const result = await schoolService.uploadHealthAttachment(
        {
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
          studentId,
        },
        setAttachmentProgress,
      )
      onUrl(result.url)
      toast.success('Attachment uploaded')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed'
      setAttachmentError(msg)
      toast.error(msg)
    } finally {
      setUploadingAttachment(false)
      setAttachmentProgress(0)
    }
  }

  const openProtectedAttachment = async (attachmentUrl: string) => {
    try {
      const blob = await schoolService.fetchHealthAttachmentBlob(studentId, attachmentUrl)
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open attachment'
      toast.error(msg)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {!showFullSections && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          Emergency view only — blood group and allergies. Full health records are restricted to authorized staff.
        </div>
      )}

      <Section title="Health summary">
        {canEdit && showFullSections ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1.5">Blood group</label>
                <Select value={bloodGroup || ''} onValueChange={setBloodGroup}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {BLOOD_GROUPS.map((bg) => <SelectItem key={bg} value={bg}>{bg}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Input label="Allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Peanuts, dust" />
            </div>
            <Input label="Medications" value={medications} onChange={(e) => setMedications(e.target.value)} />
            <Input label="Special needs" value={specialNeeds} onChange={(e) => setSpecialNeeds(e.target.value)} />
            <Textarea label="Medical notes" value={medicalNotes} onChange={(e) => setMedicalNotes(e.target.value)} />
            <Button size="sm" onClick={saveSummary} isLoading={updateSummary.isPending}>
              Save summary
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(fp ? (fp.bloodGroup || fp.emergencyMedical) : true) && (
              <Field label="Blood group" value={health.summary.bloodGroup} />
            )}
            {(fp ? (fp.allergies || fp.emergencyMedical) : true) && (
              <Field label="Allergies" value={health.summary.allergies} />
            )}
            {fp?.emergencyMedical && health.summary.emergencyAlert && (
              <Field label="Emergency Alert" value={health.summary.emergencyAlert} />
            )}
            {(fp ? fp.medications : showFullSections) && (
              <Field label="Medications" value={health.summary.medications} />
            )}
            {(fp ? fp.medicalHistory : showFullSections) && (
              <>
                <Field label="Special needs" value={health.summary.specialNeeds} />
                <Field label="Medical conditions" value={health.summary.medicalConditions} />
              </>
            )}
            {fp?.disabilityInfo && (
              <Field label="Disability info" value={health.summary.disabilityInfo} />
            )}
            {fp?.doctorHospitalDetails && (
              <>
                <Field label="Doctor name" value={health.summary.doctorName} />
                <Field label="Hospital" value={health.summary.hospitalName} />
              </>
            )}
            {(fp ? fp.confidentialMedicalNotes : showFullSections) && (
              <Field label="Medical notes" value={health.summary.confidentialMedicalNotes || health.summary.medicalNotes} />
            )}
          </div>
        )}
      </Section>

      {showVacc && (
        <Section title="Vaccination records">
          {health.vaccinations.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No vaccinations recorded.</p>
          ) : (
            <div className="space-y-2">
              {health.vaccinations.map((v) => (
                <div key={v.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm flex justify-between gap-2">
                  <div>
                    <p className="font-medium">{v.vaccineName}{v.dose ? ` (${v.dose})` : ''}</p>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      {formatDate(v.administeredOn)}
                      {v.nextDueOn ? ` · Next due ${formatDate(v.nextDueOn)}` : ''}
                      {v.administeredBy ? ` · ${v.administeredBy}` : ''}
                    </p>
                    {v.notes && <p className="mt-1">{v.notes}</p>}
                  </div>
                  {canDeleteRecords && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-[var(--color-danger)]"
                      onClick={() => deleteVaccination.mutate({ id: studentId, vaccId: v.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {canCreateRecords && (
            <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
              <p className="text-xs font-medium text-[var(--color-muted)]">Add vaccination</p>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Vaccine" value={vacName} onChange={(e) => setVacName(e.target.value)} required />
                <Input label="Dose" value={vacDose} onChange={(e) => setVacDose(e.target.value)} />
                <Input label="Administered on" type="date" value={vacDate} onChange={(e) => setVacDate(e.target.value)} required />
                <Input label="Next due" type="date" value={vacNext} onChange={(e) => setVacNext(e.target.value)} />
              </div>
              <Button size="sm" onClick={submitVaccination} isLoading={addVaccination.isPending}>
                Add vaccination
              </Button>
            </div>
          )}
        </Section>
      )}

      {showCheckups && (
        <Section title="Health check-ups">
          {health.checkups.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No check-ups recorded.</p>
          ) : (
            <div className="space-y-2">
              {health.checkups.map((c) => (
                <div key={c.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm flex justify-between gap-2">
                  <div>
                    <p className="font-medium capitalize">{c.type.replace('_', ' ')} · {formatDate(c.checkupDate)}</p>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      {c.heightCm != null ? `Height ${c.heightCm} cm` : ''}
                      {c.weightKg != null ? `${c.heightCm != null ? ' · ' : ''}Weight ${c.weightKg} kg` : ''}
                      {c.conductedBy ? ` · ${c.conductedBy}` : ''}
                    </p>
                    {c.findings && <p className="mt-1">{c.findings}</p>}
                    {c.recommendations && (
                      <p className="text-xs text-[var(--color-muted)] mt-1">Recommendations: {c.recommendations}</p>
                    )}
                    {c.attachmentUrl && (!fp || fp.medicalCertificates) && (
                      <button
                        type="button"
                        onClick={() => c.attachmentUrl && openProtectedAttachment(c.attachmentUrl)}
                        className="text-xs text-[var(--color-primary)] underline mt-1 inline-block"
                      >
                        View attachment
                      </button>
                    )}
                  </div>
                  {canDeleteRecords && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-[var(--color-danger)]"
                      onClick={() => deleteCheckup.mutate({ id: studentId, checkupId: c.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {canCreateRecords && (
            <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
              <p className="text-xs font-medium text-[var(--color-muted)]">Add check-up</p>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Date" type="date" value={chkDate} onChange={(e) => setChkDate(e.target.value)} required />
                <div>
                  <label className="block text-sm font-medium mb-1.5">Type</label>
                  <Select value={chkType} onValueChange={setChkType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CHECKUP_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input label="Height (cm)" type="number" value={chkHeight} onChange={(e) => setChkHeight(e.target.value)} />
                <Input label="Weight (kg)" type="number" value={chkWeight} onChange={(e) => setChkWeight(e.target.value)} />
              </div>
              <Textarea label="Findings" value={chkFindings} onChange={(e) => setChkFindings(e.target.value)} />
              <Button size="sm" onClick={submitCheckup} isLoading={addCheckup.isPending}>
                Add check-up
              </Button>
            </div>
          )}
        </Section>
      )}

      {showMedicalRecords && (
        <Section title="Medical records">
          {health.medicalRecords.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No medical records.</p>
          ) : (
            <div className="space-y-2">
              {health.medicalRecords.map((r) => (
                <div key={r.id} className="rounded-lg border border-[var(--color-border)] p-3 text-sm flex justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <p className="font-medium">{r.title}</p>
                      <span className="text-xs uppercase px-2 py-0.5 rounded-full bg-[var(--color-muted)]/20 capitalize">
                        {r.category}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      {formatDate(r.recordDate)}
                      {r.recordedBy ? ` · ${r.recordedBy}` : ''}
                    </p>
                    {r.description && <p className="mt-1">{r.description}</p>}
                    {r.treatment && (
                      <p className="text-xs mt-1"><span className="font-medium">Treatment:</span> {r.treatment}</p>
                    )}
                    {r.attachmentUrl && (!fp || fp.medicalCertificates) && (
                      <button
                        type="button"
                        onClick={() => r.attachmentUrl && openProtectedAttachment(r.attachmentUrl)}
                        className="text-xs text-[var(--color-primary)] underline mt-1 inline-block"
                      >
                        View attachment
                      </button>
                    )}
                  </div>
                  {canDeleteRecords && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="shrink-0 text-[var(--color-danger)]"
                      onClick={() => deleteMedicalRecord.mutate({ id: studentId, recordId: r.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {canCreateRecords && (
            <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
              <p className="text-xs font-medium text-[var(--color-muted)]">Add medical record</p>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Title" value={medTitle} onChange={(e) => setMedTitle(e.target.value)} required />
                <Input label="Date" type="date" value={medDate} onChange={(e) => setMedDate(e.target.value)} required />
                <div>
                  <label className="block text-sm font-medium mb-1.5">Category</label>
                  <Select value={medCategory} onValueChange={(v) => setMedCategory(v as StudentMedicalRecordCategory)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEDICAL_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Textarea label="Description" value={medDescription} onChange={(e) => setMedDescription(e.target.value)} />
              <Textarea label="Treatment" value={medTreatment} onChange={(e) => setMedTreatment(e.target.value)} />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium mb-1.5">Attachment (optional · JPG, PNG, WebP or PDF · max 5 MB)</label>
                <input
                  type="file"
                  accept={`${IMAGE_INPUT_ACCEPT},.pdf,application/pdf`}
                  className="text-sm"
                  disabled={uploadingAttachment}
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    await uploadAttachment(file, (url) => {
                      addMedicalRecord.mutate({
                        id: studentId,
                        data: {
                          title: medTitle.trim() || 'Medical record',
                          recordDate: medDate || new Date().toISOString().slice(0, 10),
                          category: medCategory,
                          description: medDescription.trim() || undefined,
                          treatment: medTreatment.trim() || undefined,
                          attachmentUrl: url,
                        },
                      })
                    })
                    e.target.value = ''
                  }}
                />
                {uploadingAttachment && (
                  <div className="space-y-1 max-w-xs">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                      <div
                        className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
                        style={{ width: `${Math.max(attachmentProgress, 12)}%` }}
                      />
                    </div>
                    <p className="text-xs text-[var(--color-muted)]">
                      Uploading {attachmentProgress > 0 ? `${attachmentProgress}%` : '…'}
                    </p>
                  </div>
                )}
                {attachmentError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">{attachmentError}</p>
                )}
              </div>
              <Button size="sm" onClick={submitMedicalRecord} isLoading={addMedicalRecord.isPending}>
                Add medical record
              </Button>
            </div>
          )}
        </Section>
      )}

      {basePath && (
        <p className="text-xs text-[var(--color-muted)]">
          Health data is protected. Only authorized staff can view or edit full records.
        </p>
      )}
    </div>
  )
}
