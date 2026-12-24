import { useEffect, useState } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Info, Plus, Trash2 } from 'lucide-react'
import type {
  RegistrationSourcePayload,
  Student,
  StudentParentLinkItem,
  StudentStatus,
} from '../types/student'
import { STUDENT_STATUS_LABELS } from '../types/student'
import type { Parent } from '../types/parent'
import { schoolService } from '../services/schoolService'
import {
  StudentParentManager,
  type StudentParentDraft,
} from './StudentParentManager'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { IMAGE_INPUT_ACCEPT, readImageFileAsDataUrl } from '@/utils/fileToDataUrl'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Checkbox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

import {
  dateField,
  emailField,
  optionalPhoneField,
  pastDateField,
  pincodeField,
  requiredText,
  todayDateInputMax,
} from '@/utils/formValidation'

const emergencyContactSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  relation: z.string().optional(),
  email: z.string().optional(),
})

const schema = z.object({
  firstName: requiredText('First name'),
  lastName: requiredText('Last name'),
  studentCode: z.string().optional(),
  admissionNumber: requiredText('Admission number'),
  rollNumber: requiredText('Roll number'),
  email: emailField(),
  phone: optionalPhoneField(),
  dateOfBirth: pastDateField(),
  gender: z.enum(['male', 'female', 'other']),
  nationality: z.string().optional(),
  religion: z.string().optional(),
  motherTongue: z.string().optional(),
  class: requiredText('Class', 1),
  section: requiredText('Section', 1),
  batch: z.string().optional(),
  program: z.string().optional(),
  academicYear: z.string().optional(),
  semester: z.string().optional(),
  subjects: z.string().optional(),
  classTeacherId: z.string().optional(),
  classTeacherName: z.string().optional(),
  parentId: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  guardianRelation: z.string().optional(),
  emergencyContacts: z.array(emergencyContactSchema).optional(),
  address: requiredText('Address', 3),
  city: requiredText('City'),
  state: requiredText('State'),
  pincode: pincodeField(),
  bloodGroup: z.string().optional(),
  medicalNotes: z.string().optional(),
  allergies: z.string().optional(),
  medications: z.string().optional(),
  specialNeeds: z.string().optional(),
  photographUrl: z.string().optional(),
  biometricRef: z.string().optional(),
  aadhaarNumber: z.string().optional(),
  hostelRequired: z.boolean().optional(),
  hostelBlock: z.string().optional(),
  hostelRoom: z.string().optional(),
  transportRequired: z.boolean().optional(),
  transportRoute: z.string().optional(),
  transportStop: z.string().optional(),
  status: z.enum(['active', 'inactive', 'graduated', 'transferred', 'withdrawn', 'dropped_out']),
  enrollmentDate: dateField('Enrollment date'),
})

export type StudentFormData = z.infer<typeof schema>

interface StudentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  student?: Student | null
  parents: Parent[]
  tenantId?: string
  schoolId?: string
  canEditSensitive?: boolean
  initialValues?: Partial<StudentFormData>
  initialParents?: StudentParentDraft[]
  initialLinkedParents?: StudentParentLinkItem[]
  registrationSource?: RegistrationSourcePayload
  prefillBanner?: string | null
  draftKey?: number
  onSubmit: (data: StudentFormData, linkedParents: StudentParentDraft[]) => void
  isLoading?: boolean
}

export function StudentFormDialog({
  open,
  onOpenChange,
  student,
  parents,
  tenantId,
  schoolId,
  canEditSensitive,
  initialValues,
  initialParents,
  initialLinkedParents,
  prefillBanner,
  draftKey = 0,
  onSubmit,
  isLoading,
}: StudentFormDialogProps) {
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoProgress, setPhotoProgress] = useState(0)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [linkedParents, setLinkedParents] = useState<StudentParentDraft[]>([])
  const [parentValidationError, setParentValidationError] = useState<string | null>(null)
  const { register, handleSubmit, reset, setValue, watch, control, formState: { errors } } = useForm<StudentFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: '', lastName: '', admissionNumber: '', rollNumber: '',
      gender: 'male', class: '1', section: 'A', academicYear: '', status: 'active',
      address: '', city: 'Bangalore', state: 'Karnataka', pincode: '',
      enrollmentDate: new Date().toISOString().split('T')[0],
      dateOfBirth: '',
      hostelRequired: false,
      transportRequired: false,
      emergencyContacts: [{ name: '', phone: '', relation: '', email: '' }],
    },
  })

  const { fields: emergencyFields, append: appendEmergency, remove: removeEmergency } = useFieldArray({
    control,
    name: 'emergencyContacts',
  })

  const gender = watch('gender')
  const status = watch('status')
  const hostelRequired = watch('hostelRequired')
  const transportRequired = watch('transportRequired')
  const photographUrl = watch('photographUrl')
  const watchedAddress = watch('address')
  const watchedCity = watch('city')
  const watchedState = watch('state')
  const watchedPincode = watch('pincode')

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setPhotoError(null)
    setUploadingPhoto(true)
    setPhotoProgress(0)
    try {
      const payload = await readImageFileAsDataUrl(file)
      setPhotoPreview(payload.imageBase64)
      const { url } = await schoolService.uploadStudentPhoto(
        { imageBase64: payload.imageBase64, mimeType: payload.mimeType },
        setPhotoProgress,
      )
      setValue('photographUrl', url)
      setPhotoPreview(null)
      toast.success('Photo uploaded')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Photo upload failed'
      setPhotoError(msg)
      setPhotoPreview(null)
      toast.error(msg)
    } finally {
      setUploadingPhoto(false)
      setPhotoProgress(0)
      event.target.value = ''
    }
  }

  useEffect(() => {
    if (!open) return
    setParentValidationError(null)
    if (student) {
      reset({
        firstName: student.firstName,
        lastName: student.lastName,
        studentCode: student.studentCode ?? '',
        admissionNumber: student.admissionNumber,
        rollNumber: student.rollNumber,
        email: student.email ?? '',
        phone: student.phone ?? '',
        dateOfBirth: student.dateOfBirth.split('T')[0],
        gender: student.gender,
        nationality: student.nationality ?? '',
        religion: student.religion ?? '',
        motherTongue: student.motherTongue ?? '',
        class: student.class,
        section: student.section,
        batch: student.batch ?? '',
        program: student.program ?? '',
        academicYear: student.academicYear ?? '',
        semester: student.semester ?? '',
        subjects: student.subjects?.join(', ') ?? '',
        classTeacherId: student.classTeacherId ?? '',
        classTeacherName: student.classTeacherName ?? '',
        parentId: student.parentId ?? '',
        guardianName: student.guardianName ?? '',
        guardianPhone: student.guardianPhone ?? '',
        guardianRelation: student.guardianRelation ?? '',
        emergencyContacts: student.emergencyContacts?.length
          ? student.emergencyContacts.map((contact) => ({
              name: contact.name ?? '',
              phone: contact.phone ?? '',
              relation: contact.relation ?? '',
              email: contact.email ?? '',
            }))
          : [{ name: '', phone: '', relation: '', email: '' }],
        address: student.address,
        city: student.city,
        state: student.state,
        pincode: student.pincode,
        bloodGroup: student.bloodGroup ?? '',
        medicalNotes: student.medicalNotes ?? '',
        allergies: student.allergies ?? '',
        medications: student.medications ?? '',
        specialNeeds: student.specialNeeds ?? '',
        photographUrl: student.photographUrl ?? '',
        biometricRef: student.biometricRef ?? '',
        aadhaarNumber: student.aadhaarNumber ?? '',
        hostelRequired: Boolean(student.hostelRequired),
        hostelBlock: student.hostelBlock ?? '',
        hostelRoom: student.hostelRoom ?? '',
        transportRequired: Boolean(student.transportRequired),
        transportRoute: student.transportRoute ?? '',
        transportStop: student.transportStop ?? '',
        status: student.status,
        enrollmentDate: student.enrollmentDate.split('T')[0],
      })

      if (initialLinkedParents && initialLinkedParents.length > 0) {
        setLinkedParents(
          initialLinkedParents.map((lp) => ({
            key: `existing-${lp.parentId}`,
            linkId: lp.linkId,
            parentId: lp.parentId,
            existingParent: {
              id: lp.parentId,
              firstName: lp.firstName,
              lastName: lp.lastName,
              phone: lp.phone,
              email: lp.email,
              relation: lp.relationship,
              occupation: lp.occupation,
            },
            relationship: lp.relationship || 'guardian',
            isPrimary: lp.isPrimary,
          })),
        )
      } else if (student.parentId) {
        const match: Parent | undefined = parents.find((p) => p.id === student.parentId)
        setLinkedParents([
          {
            key: `existing-${student.parentId}`,
            parentId: student.parentId,
            existingParent: match ?? {
              id: student.parentId,
              firstName: student.parentName || 'Parent',
              lastName: '',
              phone: student.guardianPhone || '',
              email: '',
              relation: 'guardian',
            },
            relationship:
              (student.guardianRelation as Parent['relation']) ||
              match?.relation ||
              'guardian',
            isPrimary: true,
          },
        ])
      } else {
        setLinkedParents([])
      }
      if (!initialLinkedParents) {
        let active = true
        void schoolService
          .getStudentProfile(student.id)
          .then((profile) => {
            if (!active || !profile.parents?.length) return
            setLinkedParents(
              profile.parents.map((lp) => ({
                key: `existing-${lp.parentId}`,
                linkId: lp.linkId,
                parentId: lp.parentId,
                existingParent: {
                  id: lp.parentId,
                  firstName: lp.firstName,
                  lastName: lp.lastName,
                  phone: lp.phone,
                  email: lp.email,
                  relation: lp.relationship,
                  occupation: lp.occupation,
                },
                relationship: lp.relationship || 'guardian',
                isPrimary: lp.isPrimary,
              })),
            )
          })
          .catch(() => undefined)
        return () => {
          active = false
        }
      }
    } else {
      reset({
        firstName: '',
        lastName: '',
        admissionNumber: '',
        rollNumber: '',
        studentCode: '',
        email: '',
        phone: '',
        gender: 'male',
        class: '1',
        section: 'A',
        academicYear: '2026-2027',
        status: 'active',
        address: '',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '',
        enrollmentDate: new Date().toISOString().split('T')[0],
        dateOfBirth: '',
        parentId: '',
        guardianName: '',
        guardianPhone: '',
        guardianRelation: '',
        hostelRequired: false,
        transportRequired: false,
        emergencyContacts: [{ name: '', phone: '', relation: '', email: '' }],
        ...initialValues,
      })
      setLinkedParents(initialParents ?? [])
    }
    // Intentionally omit `parents` so refetching parents mid-form never resets entered student fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id, open, draftKey, reset])

  const handleParentListChange = (next: StudentParentDraft[]) => {
    setLinkedParents(next)
    if (next.length > 0) setParentValidationError(null)
    const primary = next.find((p) => p.isPrimary) ?? next[0]
    setValue('parentId', primary?.parentId ?? '')
    if (primary) {
      const fullName = primary.existingParent
        ? `${primary.existingParent.firstName ?? ''} ${primary.existingParent.lastName ?? ''}`.trim()
        : primary.newParent?.fullName ?? ''
      setValue('guardianName', fullName)
      setValue('guardianPhone', primary.existingParent?.phone || primary.newParent?.phone || '')
      setValue('guardianRelation', primary.relationship)
    } else {
      setValue('guardianName', '')
      setValue('guardianPhone', '')
      setValue('guardianRelation', '')
    }
  }

  const handleFormSubmit = (data: StudentFormData) => {
    if (linkedParents.length === 0) {
      setParentValidationError('At least one valid parent or guardian is required before completing student registration.')
      return
    }
    setParentValidationError(null)
    onSubmit(data, linkedParents)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader module="student">
          <DialogTitle>{student ? 'Edit Student' : 'Add Student'}</DialogTitle>
          <DialogDescription>
            {student
              ? 'Update student profile, guardian details, and enrollment records.'
              : 'Register a new student profile with academic, guardian, and contact details.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {prefillBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2.5 text-xs font-medium text-teal-900">
              <Info className="h-4 w-4 shrink-0 text-teal-700" />
              <span>{prefillBanner}</span>
            </div>
          )}
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">Personal Details</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} required />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Student ID / Code" {...register('studentCode')} placeholder="Auto from admission no. if blank" />
            <Input label="Admission No." error={errors.admissionNumber?.message} {...register('admissionNumber')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Roll No." error={errors.rollNumber?.message} {...register('rollNumber')} required />
            <div className="space-y-2">
              <label className="block text-sm font-medium">Photograph (JPG, PNG, WebP · max 5 MB)</label>
              {(photoPreview || photographUrl) && (
                <img
                  src={photoPreview || resolveUploadUrl(photographUrl)}
                  alt="Student"
                  className="h-16 w-16 rounded-lg object-cover border border-[var(--color-border)]"
                />
              )}
              <Input
                type="file"
                accept={IMAGE_INPUT_ACCEPT}
                onChange={handlePhotoUpload}
                disabled={uploadingPhoto}
              />
              {uploadingPhoto && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-150"
                      style={{ width: `${Math.max(photoProgress, 12)}%` }}
                    />
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">Uploading {photoProgress > 0 ? `${photoProgress}%` : '…'}</p>
                </div>
              )}
              {photoError && (
                <p role="alert" className="text-xs font-medium text-rose-600">{photoError}</p>
              )}
              <Input label="Or paste image URL" {...register('photographUrl')} placeholder="https://… or /api/uploads/…" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Date of Birth"
              type="date"
              max={todayDateInputMax()}
              error={errors.dateOfBirth?.message}
              {...register('dateOfBirth')}
              required
            />
            <Input label="Enrollment Date" type="date" error={errors.enrollmentDate?.message} {...register('enrollmentDate')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Select value={gender} onValueChange={(v) => setValue('gender', v as StudentFormData['gender'])}>
                <SelectTrigger label="Gender"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <p className="text-sm py-2 capitalize">
                {STUDENT_STATUS_LABELS[status as StudentStatus] ?? status}
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                Use the student hub → Status tab to transfer, withdraw, or graduate.
              </p>
              <input type="hidden" {...register('status')} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Nationality" {...register('nationality')} />
            <Input label="Religion" {...register('religion')} />
            <Input label="Mother tongue" {...register('motherTongue')} />
          </div>

          <p className="text-xs font-medium text-[var(--color-muted)] pt-2">Academic (basic)</p>
          <p className="text-xs text-[var(--color-muted)]">
            Program, subjects, electives, and timetable are managed in the student hub → Academic Enrollment tab.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Class" error={errors.class?.message} {...register('class')} required />
            <Input label="Section" error={errors.section?.message} {...register('section')} required />
            <Input label="Academic Year" placeholder="2026-2027" {...register('academicYear')} />
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] pt-2">Parent / Guardian Linkage</p>
          <StudentParentManager
            value={linkedParents}
            onChange={handleParentListChange}
            tenantId={tenantId}
            schoolId={schoolId}
            studentAddress={{
              address: watchedAddress,
              city: watchedCity,
              state: watchedState,
              pincode: watchedPincode,
            }}
            error={parentValidationError}
          />
          <input type="hidden" {...register('parentId')} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Guardian name" {...register('guardianName')} />
            <Input label="Guardian phone" {...register('guardianPhone')} />
            <Input label="Guardian relation" {...register('guardianRelation')} />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Emergency contacts</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => appendEmergency({ name: '', phone: '', relation: '', email: '' })}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add contact
              </Button>
            </div>
            {emergencyFields.map((field, index) => (
              <div key={field.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[var(--color-muted)]">Contact {index + 1}</p>
                  {emergencyFields.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-[var(--color-danger)]"
                      onClick={() => removeEmergency(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Name" {...register(`emergencyContacts.${index}.name`)} />
                  <Input label="Phone" {...register(`emergencyContacts.${index}.phone`)} />
                  <Input label="Relation" {...register(`emergencyContacts.${index}.relation`)} />
                  <Input label="Email" type="email" {...register(`emergencyContacts.${index}.email`)} />
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs font-medium text-[var(--color-muted)] pt-2">Contact & address</p>
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          <Input label="Address" error={errors.address?.message} {...register('address')} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="City" error={errors.city?.message} {...register('city')} required />
            <Input label="State" error={errors.state?.message} {...register('state')} required />
            <Input label="Pincode" error={errors.pincode?.message} {...register('pincode')} required />
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Blood group, allergies, vaccinations, and medical records are managed in the student hub → Health tab.
          </p>

          <p className="text-xs font-medium text-[var(--color-muted)] pt-2">Hostel / transport</p>
          <Checkbox
            label="Hostel required"
            checked={!!hostelRequired}
            onCheckedChange={(c) => setValue('hostelRequired', !!c)}
          />
          {hostelRequired && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Hostel block" {...register('hostelBlock')} />
              <Input label="Hostel room" {...register('hostelRoom')} />
            </div>
          )}
          <Checkbox
            label="Transport required"
            checked={!!transportRequired}
            onCheckedChange={(c) => setValue('transportRequired', !!c)}
          />
          {transportRequired && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Transport route" {...register('transportRoute')} />
              <Input label="Pickup stop" {...register('transportStop')} />
            </div>
          )}

          {canEditSensitive && (
            <>
              <p className="text-xs font-medium text-[var(--color-muted)] pt-2">Sensitive (restricted)</p>
              <Input label="Aadhaar number" {...register('aadhaarNumber')} />
              <Input label="Biometric reference" {...register('biometricRef')} placeholder="Device / template ID" />
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{student ? 'Save' : 'Add Student'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
