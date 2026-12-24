import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Calendar, Check, GraduationCap } from 'lucide-react'
import type { Admission, AdmissionSource } from '../types/admission'
import { useTenantScope } from '../hooks/useTenantScope'
import { useEnquiryOptions } from '../hooks/useSchool'
import { LocationHierarchyFields } from './LocationHierarchyFields'
import { PreviousSchoolFields } from './PreviousSchoolFields'
import { joinApplicantFullName } from '../utils/applicantName'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Button, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  SearchableCombobox, type SearchableComboboxOption,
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

const schema = z
  .object({
    enquiryId: requiredText('Enquiry ID'),
    applicantFullName: requiredText('Full name'),
    dateOfBirth: pastDateField(),
    gender: z.enum(['male', 'female', 'other']),
    applyingForClass: requiredText('Class / Year Interested', 1),
    preferredAcademicYear: academicYearField(),
    country: requiredText('Country', 2),
    countryCode: z.string().optional(),
    state: z.string().trim().min(1, 'State / Province is required'),
    stateCode: z.string().optional(),
    currentCity: requiredText('City / Town', 2),
    cityId: z.string().optional(),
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
    previousSchoolId: z.string().optional(),
    previousInstitution: z.string().trim().optional(),
    previousSchoolLocality: z.string().optional(),
    previousBoard: requiredText('Previous School Board / Syllabus', 1),
    previousBoardOther: z.string().optional(),
    notPreviouslyEnrolled: z.boolean().optional(),
    previousClassCompleted: z.string().optional(),
    source: z.enum([
      'website', 'walk_in', 'phone', 'social', 'fair', 'referral', 'email', 'whatsapp', 'campaign', 'online',
    ]),
    campaignName: z.string().optional(),
    referralName: z.string().optional(),
    notes: z.string().optional(),
    remarks: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.notPreviouslyEnrolled && (data.previousInstitution ?? '').trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Previous / Current School is required (or choose Not Previously Enrolled)',
        path: ['previousInstitution'],
      })
    }
    if (data.previousBoard === 'Other' && !(data.previousBoardOther ?? '').trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please specify the board / syllabus',
        path: ['previousBoardOther'],
      })
    }
  })

export type EnquiryFormData = z.infer<typeof schema>

const STEPS = [
  { id: 'student', label: 'Student Info', description: 'Student details, target year, class & location' },
  { id: 'parent', label: 'Parents', description: 'Parent / guardian details' },
  { id: 'academic', label: 'Previous Academic', description: 'Previous school & curriculum details' },
  { id: 'source', label: 'Enquiry Source', description: 'Enquiry source & notes' },
] as const

type StepId = (typeof STEPS)[number]['id']

const STEP_FIELDS: Record<StepId, (keyof EnquiryFormData)[]> = {
  student: [
    'enquiryId',
    'applicantFullName',
    'preferredAcademicYear',
    'dateOfBirth',
    'gender',
    'applyingForClass',
    'country',
    'state',
    'currentCity',
  ],
  parent: [
    'parentName', 'parentEmail', 'parentPhone', 'parent1Qualification', 'parent1Occupation',
    'parent2Name', 'parent2Email', 'parent2Mobile', 'parent2Qualification', 'parent2Occupation',
  ],
  academic: [
    'previousInstitution',
    'previousBoard',
    'previousBoardOther',
    'notPreviouslyEnrolled',
    'previousClassCompleted',
  ],
  source: ['source', 'campaignName', 'referralName', 'remarks', 'notes'],
}

interface AdmissionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  admission?: Admission | null
  tenantId?: string
  schoolId?: string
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

export function AdmissionFormDialog({
  open,
  onOpenChange,
  admission,
  tenantId: propTenantId,
  schoolId: propSchoolId,
  onSubmit,
  isLoading,
}: AdmissionFormDialogProps) {
  const hookScope = useTenantScope()
  const scope = {
    tenantId: propTenantId ?? hookScope.tenantId,
    schoolId: propSchoolId ?? hookScope.schoolId,
  }

  const [step, setStep] = useState(0)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const { register, handleSubmit, reset, setValue, watch, trigger, formState: { errors } } = useForm<EnquiryFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      enquiryId: '',
      applicantFullName: '',
      gender: 'male',
      applyingForClass: '',
      preferredAcademicYear: '',
      country: 'India',
      countryCode: 'IN',
      state: '',
      stateCode: '',
      currentCity: '',
      cityId: '',
      source: 'website',
      parentName: '',
      parentEmail: '',
      parentPhone: '',
      parent1Qualification: '',
      parent1Occupation: '',
      parent2Name: '',
      parent2Email: '',
      parent2Mobile: '',
      parent2Qualification: '',
      parent2Occupation: '',
      dateOfBirth: '',
      previousInstitution: '',
      previousBoard: '',
      previousBoardOther: '',
      notPreviouslyEnrolled: false,
      previousClassCompleted: '',
    },
  })

  const preferredAcademicYear = watch('preferredAcademicYear')
  const applyingForClass = watch('applyingForClass')
  const gender = watch('gender')
  const source = watch('source')
  const country = watch('country')
  const countryCode = watch('countryCode')
  const state = watch('state')
  const stateCode = watch('stateCode')
  const currentCity = watch('currentCity')
  const cityId = watch('cityId')
  const previousSchoolId = watch('previousSchoolId')
  const previousInstitution = watch('previousInstitution')
  const previousSchoolLocality = watch('previousSchoolLocality')
  const previousBoard = watch('previousBoard')
  const previousBoardOther = watch('previousBoardOther')
  const notPreviouslyEnrolled = watch('notPreviouslyEnrolled')
  const previousClassCompleted = watch('previousClassCompleted')

  const { data: enquiryOptions, isLoading: loadingOptions } = useEnquiryOptions({
    ...scope,
    academicYear: preferredAcademicYear || undefined,
    includeHistoricalYear: admission?.preferredAcademicYear || undefined,
    includeHistoricalClass: admission?.applyingForClass || undefined,
    enabled: open,
  })

  const isLastStep = step === STEPS.length - 1
  const currentStep = STEPS[step]

  useEffect(() => {
    if (!open) setConfirmCloseOpen(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    setStep(0)
    if (admission) {
      const savedBoard = admission.academicHistory?.previousBoard ?? ''
      const savedOther = admission.academicHistory?.previousBoardOther ?? ''
      const notEnrolled =
        Boolean(admission.academicHistory?.notPreviouslyEnrolled) ||
        admission.academicHistory?.previousInstitution === 'Not Previously Enrolled'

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
        countryCode: admission.countryCode ?? '',
        stateCode: admission.stateCode ?? '',
        cityId: admission.cityId ?? '',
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
        previousSchoolId: admission.academicHistory?.previousSchoolId ?? '',
        previousInstitution:
          admission.academicHistory?.previousInstitution ??
          (notEnrolled ? 'Not Previously Enrolled' : ''),
        previousSchoolLocality: admission.academicHistory?.previousSchoolLocality ?? '',
        previousBoard: savedOther ? 'Other' : savedBoard,
        previousBoardOther: savedOther,
        notPreviouslyEnrolled: notEnrolled,
        previousClassCompleted:
          admission.academicHistory?.previousClassCompleted ??
          admission.academicHistory?.qualification ??
          '',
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
        gender: 'male',
        applyingForClass: '',
        preferredAcademicYear: '',
        source: 'website',
        parentName: '',
        parentEmail: '',
        parentPhone: '',
        parent1Qualification: '',
        parent1Occupation: '',
        parent2Name: '',
        parent2Email: '',
        parent2Mobile: '',
        parent2Qualification: '',
        parent2Occupation: '',
        dateOfBirth: '',
        country: 'India',
        countryCode: 'IN',
        state: '',
        stateCode: '',
        currentCity: '',
        cityId: '',
        previousSchoolId: '',
        previousInstitution: '',
        previousSchoolLocality: '',
        previousBoard: '',
        previousBoardOther: '',
        notPreviouslyEnrolled: false,
        previousClassCompleted: '',
      })
    }
  }, [admission, open, reset])

  // Auto-select configured current academic year for new enquiries once loaded
  useEffect(() => {
    if (!open || admission || preferredAcademicYear) return
    if (enquiryOptions?.defaultAcademicYear) {
      setValue('preferredAcademicYear', enquiryOptions.defaultAcademicYear, { shouldValidate: false })
    }
  }, [open, admission, preferredAcademicYear, enquiryOptions?.defaultAcademicYear, setValue])

  const academicYearOptions: SearchableComboboxOption[] = useMemo(() => {
    const list = enquiryOptions?.academicYears ?? []
    const mapped: SearchableComboboxOption[] = list.map((y) => ({
      value: y.label,
      label: y.label,
      badge: y.isHistorical ? 'Historical' : y.isCurrent ? 'Current' : 'Upcoming',
      icon: <Calendar className="h-3.5 w-3.5 text-teal-600" />,
      keywords: `${y.label} ${y.status}`,
    }))
    if (
      preferredAcademicYear &&
      !mapped.some((m) => m.value === preferredAcademicYear)
    ) {
      mapped.push({
        value: preferredAcademicYear,
        label: preferredAcademicYear,
        badge: admission ? 'Historical' : 'Saved',
      })
    }
    return mapped
  }, [enquiryOptions?.academicYears, preferredAcademicYear, admission])

  const classOptions: SearchableComboboxOption[] = useMemo(() => {
    const list = enquiryOptions?.classes ?? []
    const mapped: SearchableComboboxOption[] = list.map((c) => ({
      value: c.gradeLabel || c.name,
      label: c.gradeLabel || c.name,
      badge: c.isHistorical ? 'Historical' : c.academicYear,
      icon: <GraduationCap className="h-3.5 w-3.5 text-teal-600" />,
      keywords: `${c.name} ${c.gradeLabel} ${c.academicYear}`,
    }))
    if (
      applyingForClass &&
      admission &&
      !mapped.some((m) => m.value.toLowerCase() === applyingForClass.toLowerCase())
    ) {
      mapped.push({
        value: applyingForClass,
        label: applyingForClass,
        badge: 'Historical',
      })
    }
    return mapped
  }, [enquiryOptions?.classes, applyingForClass, admission])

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
    if ((e.target as HTMLElement).getAttribute('role') === 'combobox') return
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
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto" preventOutsideClose>
          <DialogHeader module="admission">
            <DialogTitle>{admission ? 'Edit Enquiry / Application' : 'New Student Enquiry'}</DialogTitle>
            <DialogDescription>
              Step {step + 1} of {STEPS.length}: {currentStep.description}
            </DialogDescription>
          </DialogHeader>

          {/* Step indicator */}
          <nav aria-label="Enquiry form steps" className="mb-1">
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
          </nav>

          <form
            onSubmit={(e) => e.preventDefault()}
            onKeyDown={handleFormKeyDown}
            className="space-y-4"
          >
            {currentStep.id === 'student' && (
              <section className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <Input label="Enquiry ID" error={errors.enquiryId?.message} {...register('enquiryId')} required />
                  <Input label="Full Name" error={errors.applicantFullName?.message} {...register('applicantFullName')} required />
                  <SearchableCombobox
                    label="Preferred Academic Year"
                    labelIcon={<Calendar className="h-3.5 w-3.5 text-teal-600" />}
                    required
                    value={preferredAcademicYear}
                    placeholder="Select academic year"
                    searchPlaceholder="Search academic years..."
                    emptyMessage="No active/future academic years configured"
                    isLoading={loadingOptions}
                    options={academicYearOptions}
                    error={errors.preferredAcademicYear?.message}
                    onSelect={(opt) => {
                      if (opt.value !== preferredAcademicYear) {
                        setValue('preferredAcademicYear', opt.value, { shouldValidate: true })
                        if (!admission) {
                          setValue('applyingForClass', '', { shouldValidate: false })
                        }
                      }
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <Input
                    label="Date of Birth"
                    type="date"
                    max={todayDateInputMax()}
                    error={errors.dateOfBirth?.message}
                    {...register('dateOfBirth')}
                    required
                  />
                  <div>
                    <Select value={gender} onValueChange={(v) => setValue('gender', v as EnquiryFormData['gender'])}>
                      <SelectTrigger label="Gender"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <SearchableCombobox
                    label="Class / Year Interested"
                    labelIcon={<GraduationCap className="h-3.5 w-3.5 text-teal-600" />}
                    required
                    disabled={!preferredAcademicYear}
                    value={applyingForClass}
                    placeholder={
                      preferredAcademicYear
                        ? 'Select class / year group'
                        : 'Select academic year first'
                    }
                    searchPlaceholder="Search classes / grades..."
                    emptyMessage={
                      preferredAcademicYear
                        ? `No active classes configured for ${preferredAcademicYear}`
                        : 'Select Preferred Academic Year first'
                    }
                    isLoading={loadingOptions}
                    options={classOptions}
                    error={errors.applyingForClass?.message}
                    onSelect={(opt) =>
                      setValue('applyingForClass', opt.value, { shouldValidate: true })
                    }
                  />
                </div>

                <LocationHierarchyFields
                  tenantId={scope.tenantId}
                  schoolId={scope.schoolId}
                  value={{
                    country: country || '',
                    countryCode: countryCode || '',
                    state: state || '',
                    stateCode: stateCode || '',
                    currentCity: currentCity || '',
                    cityId: cityId || '',
                  }}
                  onChange={(loc) => {
                    setValue('country', loc.country, { shouldValidate: Boolean(loc.country) })
                    setValue('countryCode', loc.countryCode || '')
                    setValue('state', loc.state, { shouldValidate: Boolean(loc.state) })
                    setValue('stateCode', loc.stateCode || '')
                    setValue('currentCity', loc.currentCity, { shouldValidate: Boolean(loc.currentCity) })
                    setValue('cityId', loc.cityId || '')
                  }}
                  errors={{
                    country: errors.country?.message,
                    state: errors.state?.message,
                    currentCity: errors.currentCity?.message,
                  }}
                />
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
                <PreviousSchoolFields
                  tenantId={scope.tenantId}
                  schoolId={scope.schoolId}
                  boards={enquiryOptions?.boards ?? []}
                  location={{
                    country,
                    countryCode,
                    state,
                    stateCode,
                    currentCity,
                    cityId,
                  }}
                  value={{
                    previousSchoolId: previousSchoolId || undefined,
                    previousInstitution: previousInstitution || '',
                    previousSchoolLocality: previousSchoolLocality || undefined,
                    previousBoard: previousBoard || '',
                    previousBoardOther: previousBoardOther || '',
                    notPreviouslyEnrolled: Boolean(notPreviouslyEnrolled),
                    previousClassCompleted: previousClassCompleted || '',
                  }}
                  onChange={(next) => {
                    setValue('previousSchoolId', next.previousSchoolId || '')
                    setValue('previousInstitution', next.previousInstitution, {
                      shouldValidate: Boolean(next.previousInstitution || next.notPreviouslyEnrolled),
                    })
                    setValue('previousSchoolLocality', next.previousSchoolLocality || '')
                    setValue('previousBoard', next.previousBoard, {
                      shouldValidate: Boolean(next.previousBoard),
                    })
                    setValue('previousBoardOther', next.previousBoardOther || '')
                    setValue('notPreviouslyEnrolled', Boolean(next.notPreviouslyEnrolled))
                    setValue('previousClassCompleted', next.previousClassCompleted || '')
                  }}
                  errors={{
                    previousInstitution: errors.previousInstitution?.message,
                    previousBoard: errors.previousBoard?.message,
                    previousBoardOther: errors.previousBoardOther?.message,
                  }}
                />
              </section>
            )}

            {currentStep.id === 'source' && (
              <section className="space-y-3">
                <div>
                  <Select value={source} onValueChange={(v) => setValue('source', v as AdmissionSource)}>
                    <SelectTrigger label="Enquiry Source"><SelectValue /></SelectTrigger>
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
