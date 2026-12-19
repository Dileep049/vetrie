import { useEffect, useState, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Check } from 'lucide-react'
import type { Admission, AdmissionSource } from '../types/admission'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  ConfirmDialog,
} from '@/components/ui'
import { cn } from '@/utils/cn'
import {
  academicYearField,
  emailField,
  pastDateField,
  phoneField,
  requiredText,
  todayDateInputMax,
} from '@/utils/formValidation'

const schema = z.object({
  enquiryId: requiredText('Enquiry ID'),
  applicantFullName: requiredText('Full name'),
  dateOfBirth: pastDateField(),
  gender: z.enum(['male', 'female', 'other']),
  applyingForClass: requiredText('Class', 1),
  preferredAcademicYear: academicYearField(),
  currentCity: requiredText('City'),
  state: requiredText('State'),
  country: requiredText('Country'),
  parentName: requiredText('Parent 1 name'),
  parentEmail: emailField('Parent 1 email'),
  parentPhone: phoneField('Parent 1 mobile'),
  parent1Qualification: requiredText('Parent 1 qualification'),
  parent1Occupation: requiredText('Parent 1 occupation'),
  parent2Name: requiredText('Parent 2 name'),
  parent2Email: emailField('Parent 2 email'),
  parent2Mobile: phoneField('Parent 2 mobile'),
  parent2Qualification: requiredText('Parent 2 qualification'),
  parent2Occupation: requiredText('Parent 2 occupation'),
  previousInstitution: requiredText('Current institution'),
  currentYearGroup: requiredText('Year group', 1),
  source: z.enum([
    'website', 'walk_in', 'phone', 'social', 'fair', 'referral', 'email', 'whatsapp', 'campaign', 'online',
  ]),
  campaignName: z.string().optional(),
  referralName: z.string().optional(),
  notes: z.string().optional(),
  remarks: z.string().optional(),
})

export type EnquiryFormData = z.infer<typeof schema>

export function splitApplicantFullName(fullName: string) {
  const normalized = fullName.trim().replace(/\s+/g, ' ')
  const spaceIndex = normalized.indexOf(' ')
  if (spaceIndex === -1) {
    return { applicantFirstName: normalized, applicantLastName: '-' }
  }
  return {
    applicantFirstName: normalized.slice(0, spaceIndex),
    applicantLastName: normalized.slice(spaceIndex + 1),
  }
}

export function joinApplicantFullName(firstName: string, lastName: string) {
  const last = lastName === '-' ? '' : lastName
  return `${firstName}${last ? ` ${last}` : ''}`.trim()
}

const STEPS = [
  { id: 'student', label: 'Student', description: 'Student information' },
  { id: 'parent', label: 'Parents', description: 'Parent / guardian details' },
  { id: 'academic', label: 'Academic', description: 'Academic interest' },
  { id: 'source', label: 'Source', description: 'Enquiry source & notes' },
] as const

type StepId = (typeof STEPS)[number]['id']

const STEP_FIELDS: Record<StepId, (keyof EnquiryFormData)[]> = {
  student: [
    'enquiryId', 'applicantFullName', 'dateOfBirth',
    'gender', 'applyingForClass', 'preferredAcademicYear', 'currentCity', 'state', 'country',
  ],
  parent: [
    'parentName', 'parentEmail', 'parentPhone', 'parent1Qualification', 'parent1Occupation',
    'parent2Name', 'parent2Email', 'parent2Mobile', 'parent2Qualification', 'parent2Occupation',
  ],
  academic: ['previousInstitution', 'currentYearGroup'],
  source: ['source', 'campaignName', 'referralName', 'remarks', 'notes'],
}

interface AdmissionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission?: Admission | null
  onSubmit: (data: EnquiryFormData) => void
  isLoading?: boolean
}

const SOURCES: { value: AdmissionSource; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'phone', label: 'Phone Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'social', label: 'Social Media' },
  { value: 'fair', label: 'Education Fair' },
  { value: 'referral', label: 'Referral' },
  { value: 'campaign', label: 'Admission Campaign' },
  { value: 'online', label: 'Online (Other)' },
]

export function AdmissionFormDialog({ open, onOpenChange, admission, onSubmit, isLoading }: AdmissionFormDialogProps) {
  const [step, setStep] = useState(0)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const { register, handleSubmit, reset, setValue, watch, trigger, formState: { errors } } = useForm<EnquiryFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      enquiryId: '', applicantFullName: '',
      gender: 'male', applyingForClass: '1', source: 'website',
      parentName: '', parentEmail: '', parentPhone: '',
      parent1Qualification: '', parent1Occupation: '',
      parent2Name: '', parent2Email: '', parent2Mobile: '',
      parent2Qualification: '', parent2Occupation: '', dateOfBirth: '',
      country: 'India', preferredAcademicYear: String(new Date().getFullYear()),
    },
  })

  const gender = watch('gender')
  const source = watch('source')
  const isLastStep = step === STEPS.length - 1
  const currentStep = STEPS[step]

  useEffect(() => {
    if (!open) setConfirmCloseOpen(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    setStep(0)
    if (admission) {
      reset({
        enquiryId: admission.enquiryId || admission.applicationNumber || '',
        applicantFullName: joinApplicantFullName(admission.applicantFirstName, admission.applicantLastName),
        dateOfBirth: admission.dateOfBirth.split('T')[0],
        gender: admission.gender,
        applyingForClass: admission.applyingForClass,
        preferredAcademicYear: admission.preferredAcademicYear ?? '',
        currentCity: admission.currentCity ?? admission.city ?? '',
        state: admission.state ?? '',
        country: admission.country ?? 'India',
        parentName: admission.parentName,
        parentEmail: admission.parentEmail,
        parentPhone: admission.parentPhone,
        parent2Name: admission.parents?.parent2Name ?? '',
        parent2Email: admission.parents?.parent2Email ?? '',
        parent2Mobile: admission.parents?.parent2Mobile ?? '',
        parent2Qualification: admission.parents?.parent2Qualification ?? '',
        parent2Occupation: admission.parents?.parent2Occupation ?? '',
        source: admission.source,
        campaignName: admission.campaignName ?? '',
        referralName: admission.referralName ?? '',
        previousInstitution: admission.academicHistory?.previousInstitution ?? '',
        currentYearGroup: admission.academicHistory?.qualification ?? '',
        notes: admission.notes ?? '',
        remarks: admission.remarks ?? '',
        parent1Qualification: admission.parents?.parent1Qualification ?? '',
        parent1Occupation: admission.parents?.parent1Occupation ?? '',
      })
    } else {
      const year = new Date().getFullYear()
      const num = String(Math.floor(Math.random() * 9000) + 1000)
      reset({
        enquiryId: `ENQ-${year}-${num}`,
        applicantFullName: '',
        gender: 'male', applyingForClass: '1', source: 'website',
        parentName: '', parentEmail: '', parentPhone: '',
        parent1Qualification: '', parent1Occupation: '',
        parent2Name: '', parent2Email: '', parent2Mobile: '',
        parent2Qualification: '', parent2Occupation: '',
        dateOfBirth: '', country: 'India',
        preferredAcademicYear: String(year),
      })
    }
  }, [admission, open, reset])

  const goNext = async () => {
    const valid = await trigger(STEP_FIELDS[currentStep.id])
    if (valid) setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  const goBack = () => setStep((s) => Math.max(s - 1, 0))

  const submitEnquiry = handleSubmit(onSubmit)

  const requestClose = () => setConfirmCloseOpen(true)

  const confirmClose = () => {
    setConfirmCloseOpen(false)
    onOpenChange(false)
  }

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true)
      return
    }
    requestClose()
  }

  const handleFormKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
    e.preventDefault()
    if (isLastStep) {
      void submitEnquiry()
    } else {
      void goNext()
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" preventOutsideClose>
        <DialogHeader>
          <DialogTitle>{admission ? 'Edit Enquiry / Application' : 'New Student Enquiry'}</DialogTitle>
        </DialogHeader>

        {/* Step indicator */}
        <nav aria-label="Enquiry form steps" className="mb-2">
          <ol className="flex items-center gap-1">
            {STEPS.map((s, i) => {
              const done = i < step
              const active = i === step
              return (
                <li key={s.id} className="flex flex-1 items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => { if (i < step) setStep(i) }}
                    className={cn(
                      'flex flex-col items-center gap-1.5 w-full rounded-lg px-1 py-1.5 transition-colors',
                      i < step && 'cursor-pointer hover:bg-[var(--color-border)]/30',
                      i > step && 'cursor-default',
                    )}
                    disabled={i > step}
                  >
                    <span
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold border transition-colors',
                        done && 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-primary-foreground)]',
                        active && 'border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--color-primary)]/10',
                        !done && !active && 'border-[var(--color-border)] text-[var(--color-muted)]',
                      )}
                    >
                      {done ? <Check className="h-4 w-4" strokeWidth={2.5} /> : i + 1}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] font-medium truncate w-full text-center',
                        active ? 'text-[var(--color-foreground)]' : 'text-[var(--color-muted)]',
                      )}
                    >
                      {s.label}
                    </span>
                  </button>
                  {i < STEPS.length - 1 && (
                    <div
                      className={cn(
                        'h-px flex-shrink-0 w-3 sm:w-6 -mt-4',
                        i < step ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]',
                      )}
                    />
                  )}
                </li>
              )
            })}
          </ol>
          <p className="mt-3 text-sm text-[var(--color-muted)]">
            Step {step + 1} of {STEPS.length}: {currentStep.description}
          </p>
        </nav>

        <form
          onSubmit={(e) => e.preventDefault()}
          onKeyDown={handleFormKeyDown}
          className="space-y-4"
        >
          {currentStep.id === 'student' && (
            <section className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Enquiry ID" error={errors.enquiryId?.message} {...register('enquiryId')} required />
                <Input label="Full Name" error={errors.applicantFullName?.message} {...register('applicantFullName')} required />
                <Input label="Preferred Academic Year" error={errors.preferredAcademicYear?.message} {...register('preferredAcademicYear')} required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Date of Birth"
                  type="date"
                  max={todayDateInputMax()}
                  error={errors.dateOfBirth?.message}
                  {...register('dateOfBirth')}
                  required
                />
                <div>
                  <label className="block text-sm font-medium mb-1.5">Gender</label>
                  <Select value={gender} onValueChange={(v) => setValue('gender', v as EnquiryFormData['gender'])}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Input label="Class / Year Interested" error={errors.applyingForClass?.message} {...register('applyingForClass')} required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Current City" error={errors.currentCity?.message} {...register('currentCity')} required />
                <Input label="State" error={errors.state?.message} {...register('state')} required />
                <Input label="Country" error={errors.country?.message} {...register('country')} required />
              </div>
            </section>
          )}

          {currentStep.id === 'parent' && (
            <section className="space-y-5">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Parent 1 Details</h3>
                <Input label="Name" error={errors.parentName?.message} {...register('parentName')} required />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Mobile" error={errors.parentPhone?.message} {...register('parentPhone')} required />
                  <Input label="Email" type="email" error={errors.parentEmail?.message} {...register('parentEmail')} required />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Qualification" error={errors.parent1Qualification?.message} {...register('parent1Qualification')} required />
                  <Input label="Occupation" error={errors.parent1Occupation?.message} {...register('parent1Occupation')} required />
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Parent 2 Details</h3>
                <Input label="Name" error={errors.parent2Name?.message} {...register('parent2Name')} required />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Mobile" error={errors.parent2Mobile?.message} {...register('parent2Mobile')} required />
                  <Input label="Email" type="email" error={errors.parent2Email?.message} {...register('parent2Email')} required />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Qualification" error={errors.parent2Qualification?.message} {...register('parent2Qualification')} required />
                  <Input label="Occupation" error={errors.parent2Occupation?.message} {...register('parent2Occupation')} required />
                </div>
              </div>
            </section>
          )}

          {currentStep.id === 'academic' && (
            <section className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Current Institution" error={errors.previousInstitution?.message} {...register('previousInstitution')} required />
                <Input label="Year Group" error={errors.currentYearGroup?.message} {...register('currentYearGroup')} required placeholder="e.g. Grade 8, Year 10" />
              </div>
            </section>
          )}

          {currentStep.id === 'source' && (
            <section className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-1.5">Enquiry Source</label>
                <Select value={source} onValueChange={(v) => setValue('source', v as AdmissionSource)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SOURCES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Campaign Name" {...register('campaignName')} />
                <Input label="Referral Name" {...register('referralName')} />
              </div>
              <Textarea label="Remarks" {...register('remarks')} />
              <Textarea label="Notes" {...register('notes')} />
            </section>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            <div className="flex-1" />
            {step > 0 && (
              <Button type="button" variant="outline" onClick={goBack}>
                Back
              </Button>
            )}
            {!isLastStep ? (
              <Button type="button" onClick={() => void goNext()}>
                Next
              </Button>
            ) : (
              <Button type="button" onClick={() => void submitEnquiry()} isLoading={isLoading}>
                {admission ? 'Save' : 'Register Enquiry'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

      <ConfirmDialog
        open={confirmCloseOpen}
        onOpenChange={setConfirmCloseOpen}
        title="Discard enquiry?"
        description="Any information you entered will be lost. Are you sure you want to close this form?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmClose}
      />
    </>
  )
}
