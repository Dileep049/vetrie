import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Building2,
  Eye,
  EyeOff,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  School,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react'
import type {
  CreateTenantProvisionPayload,
  Tenant,
  UpdateTenantProvisionPayload,
} from '../types'
import { LocationHierarchyFields, type LocationHierarchyValue } from '@/features/school/components/LocationHierarchyFields'
import { IMAGE_INPUT_ACCEPT, readImageFileAsDataUrl } from '@/utils/fileToDataUrl'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { cn } from '@/utils/cn'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Switch,
  Textarea,
} from '@/components/ui'

const DIAL_CODES = [
  { code: '+91', label: '+91 (IN)', country: 'India' },
  { code: '+1', label: '+1 (US/CA)', country: 'United States' },
  { code: '+44', label: '+44 (UK)', country: 'United Kingdom' },
  { code: '+971', label: '+971 (AE)', country: 'United Arab Emirates' },
  { code: '+65', label: '+65 (SG)', country: 'Singapore' },
  { code: '+61', label: '+61 (AU)', country: 'Australia' },
  { code: '+49', label: '+49 (DE)', country: 'Germany' },
  { code: '+33', label: '+33 (FR)', country: 'France' },
  { code: '+81', label: '+81 (JP)', country: 'Japan' },
  { code: '+966', label: '+966 (SA)', country: 'Saudi Arabia' },
  { code: '+974', label: '+974 (QA)', country: 'Qatar' },
  { code: '+968', label: '+968 (OM)', country: 'Oman' },
  { code: '+973', label: '+973 (BH)', country: 'Bahrain' },
  { code: '+94', label: '+94 (LK)', country: 'Sri Lanka' },
  { code: '+977', label: '+977 (NP)', country: 'Nepal' },
  { code: '+880', label: '+880 (BD)', country: 'Bangladesh' },
  { code: '+60', label: '+60 (MY)', country: 'Malaysia' },
  { code: '+27', label: '+27 (ZA)', country: 'South Africa' },
]

function parseMobileWithCode(raw?: string): { dialCode: string; number: string } {
  const val = (raw || '').trim()
  if (!val) return { dialCode: '+91', number: '' }
  const match = /^(\+\d{1,4})[\s-]*(.+)$/.exec(val)
  if (match) {
    const known = DIAL_CODES.find((d) => d.code === match[1])
    if (known) {
      return { dialCode: known.code, number: match[2].trim() }
    }
  }
  return { dialCode: '+91', number: val.replace(/^\+\d{1,4}\s*/, '').trim() }
}

function validateStrongPassword(pw: string): string | null {
  if (pw.length < 10) return 'Password must be at least 10 characters'
  if (pw.length > 128) return 'Password must not exceed 128 characters'
  if (!/[a-z]/.test(pw)) return 'Include at least one lowercase letter'
  if (!/[A-Z]/.test(pw)) return 'Include at least one uppercase letter'
  if (!/\d/.test(pw)) return 'Include at least one number'
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Include at least one special character'
  return null
}

function createSchema(isEditing: boolean) {
  return z
    .object({
      organizationName: z.string().trim().min(2, 'Organization name is required'),
      schoolName: z.string().trim().min(2, 'School name is required'),
      schoolLoginEmail: z.string().trim().email('Valid school email address is required'),
      schoolPassword: z.string(),
      confirmSchoolPassword: z.string(),
      adminName: z.string().trim().min(2, 'School Admin full name is required'),
      adminEmail: z.string().trim().email('Valid admin email address is required'),
      temporaryPassword: z.string(),
      confirmPassword: z.string(),
      mobileCountryCode: z.string().min(1),
      mobileNumber: z
        .string()
        .trim()
        .min(6, 'Valid mobile number is required')
        .max(20, 'Mobile number is too long'),
      address: z.string().trim().min(3, 'School address is required'),
      pincode: z.string().trim().max(20, 'PIN / Postal code is too long').optional(),
      isActive: z.boolean(),
    })
    .superRefine((data, ctx) => {
      const sPw = data.schoolPassword
      const sConfirm = data.confirmSchoolPassword
      if (!isEditing) {
        if (!sPw) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'School password is required',
            path: ['schoolPassword'],
          })
        } else {
          const sErr = validateStrongPassword(sPw)
          if (sErr) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: sErr, path: ['schoolPassword'] })
          }
        }
        if (!sConfirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Confirm school password is required',
            path: ['confirmSchoolPassword'],
          })
        } else if (sPw && sPw !== sConfirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'School passwords do not match',
            path: ['confirmSchoolPassword'],
          })
        }
      } else if (sPw || sConfirm) {
        const sErr = validateStrongPassword(sPw)
        if (sErr) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: sErr, path: ['schoolPassword'] })
        }
        if (sPw !== sConfirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'School passwords do not match',
            path: ['confirmSchoolPassword'],
          })
        }
      }

      const pw = data.temporaryPassword
      const confirm = data.confirmPassword
      if (!isEditing) {
        if (!pw) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Admin password is required',
            path: ['temporaryPassword'],
          })
        } else {
          const pwErr = validateStrongPassword(pw)
          if (pwErr) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: pwErr,
              path: ['temporaryPassword'],
            })
          }
        }
        if (!confirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Confirm admin password is required',
            path: ['confirmPassword'],
          })
        } else if (pw && pw !== confirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Admin passwords do not match',
            path: ['confirmPassword'],
          })
        }
        return
      }

      if (pw || confirm) {
        const pwErr = validateStrongPassword(pw)
        if (pwErr) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: pwErr,
            path: ['temporaryPassword'],
          })
        }
        if (pw !== confirm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Admin passwords do not match',
            path: ['confirmPassword'],
          })
        }
      }
    })
}

type TenantAccountFormData = {
  organizationName: string
  schoolName: string
  schoolLoginEmail: string
  schoolPassword: string
  confirmSchoolPassword: string
  adminName: string
  adminEmail: string
  temporaryPassword: string
  confirmPassword: string
  mobileCountryCode: string
  mobileNumber: string
  address: string
  pincode?: string
  isActive: boolean
}

interface ImageDropCardProps {
  title: string
  subtitle: string
  previewUrl: string
  error?: string
  inputAriaLabel: string
  altText: string
  aspectClass: string
  placeholderIcon: 'logo' | 'banner'
  onSelectFile: (file: File) => Promise<void>
  onRemove: () => void
}

function ImageUploadDropCard({
  title,
  subtitle,
  previewUrl,
  error,
  inputAriaLabel,
  altText,
  aspectClass,
  placeholderIcon,
  onSelectFile,
  onRemove,
}: ImageDropCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (file) {
      void onSelectFile(file)
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragEnter={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        e.preventDefault()
        setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        handleFiles(e.dataTransfer.files)
      }}
      className={cn(
        'flex flex-col justify-between rounded-2xl border p-4 transition-colors',
        dragging
          ? 'border-[#008C95] bg-[#E8F8FA] ring-2 ring-[#008C95]/25'
          : 'border-[#D5E6F2] bg-[#F7FBFE]',
      )}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#082B4C]">{title}</p>
            <p className="text-[11px] text-[#52677D]">{subtitle}</p>
          </div>
          <span className="rounded-md bg-[#E6F4FA] px-2 py-0.5 text-[10px] font-semibold text-[#07547B]">
            Max 5 MB
          </span>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_INPUT_ACCEPT}
          onChange={(e) => {
            handleFiles(e.target.files)
            e.target.value = ''
          }}
          className="hidden"
          aria-label={inputAriaLabel}
        />

        {previewUrl ? (
          <div className="group relative overflow-hidden rounded-xl border border-[#CBE0EE] bg-white p-2">
            <img
              src={previewUrl}
              alt={altText}
              className={cn('mx-auto rounded-lg', aspectClass)}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#A8C9DF] bg-white/90 px-3 py-5 text-center transition hover:border-[#008C95] hover:bg-[#F1FAFC]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF5FA] text-[#008C95]">
              {placeholderIcon === 'logo' ? (
                <School className="h-4.5 w-4.5" />
              ) : (
                <ImageIcon className="h-4.5 w-4.5" />
              )}
            </span>
            <span className="text-xs font-semibold text-[#082B4C]">
              Click to upload or drag &amp; drop
            </span>
            <span className="text-[10.5px] text-[#647D98]">JPG, PNG, or WEBP (up to 5 MB)</span>
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          className="rounded-xl"
        >
          {previewUrl ? (
            <>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Replace Image
            </>
          ) : (
            <>
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Upload Image
            </>
          )}
        </Button>

        {previewUrl && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRemove}
            className="rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Remove Image
          </Button>
        )}
      </div>

      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  )
}

interface TenantFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenant?: Tenant | null
  onCreateAccount: (data: CreateTenantProvisionPayload) => void
  onUpdateTenant: (data: UpdateTenantProvisionPayload) => void
  isLoading?: boolean
}

export function TenantFormDialog({
  open,
  onOpenChange,
  tenant,
  onCreateAccount,
  onUpdateTenant,
  isLoading,
}: TenantFormDialogProps) {
  const isEditing = Boolean(tenant)

  const form = useForm<TenantAccountFormData>({
    resolver: zodResolver(createSchema(isEditing)),
    defaultValues: {
      organizationName: '',
      schoolName: '',
      schoolLoginEmail: '',
      schoolPassword: '',
      confirmSchoolPassword: '',
      adminName: '',
      adminEmail: '',
      temporaryPassword: '',
      confirmPassword: '',
      mobileCountryCode: '+91',
      mobileNumber: '',
      address: '',
      pincode: '',
      isActive: true,
    },
  })

  const [showSchoolPassword, setShowSchoolPassword] = useState(false)
  const [showConfirmSchoolPassword, setShowConfirmSchoolPassword] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [logoDataUrl, setLogoDataUrl] = useState('')
  const [removeLogo, setRemoveLogo] = useState(false)
  const [logoError, setLogoError] = useState('')
  const [bannerDataUrl, setBannerDataUrl] = useState('')
  const [removeBanner, setRemoveBanner] = useState(false)
  const [bannerError, setBannerError] = useState('')

  const [location, setLocation] = useState<LocationHierarchyValue>({
    country: '',
    countryCode: '',
    state: '',
    stateCode: '',
    currentCity: '',
    cityId: '',
  })
  const [hasStates, setHasStates] = useState(true)
  const [locationErrors, setLocationErrors] = useState<{
    country?: string
    state?: string
    currentCity?: string
  }>({})

  const watchedIsActive = form.watch('isActive')

  useEffect(() => {
    if (!open) return
    setShowSchoolPassword(false)
    setShowConfirmSchoolPassword(false)
    setShowPassword(false)
    setShowConfirmPassword(false)
    setLogoDataUrl('')
    setBannerDataUrl('')
    setRemoveLogo(false)
    setRemoveBanner(false)
    setLogoError('')
    setBannerError('')
    setLocationErrors({})

    if (tenant) {
      const parsedPhone = parseMobileWithCode(tenant.mobileNumber || tenant.contactPhone)
      form.reset({
        organizationName: tenant.name || '',
        schoolName: tenant.schoolName || tenant.primarySchoolName || '',
        schoolLoginEmail: tenant.schoolLoginEmail || tenant.contactEmail || '',
        schoolPassword: '',
        confirmSchoolPassword: '',
        adminName: tenant.adminName || '',
        adminEmail: tenant.adminEmail || tenant.contactEmail || '',
        temporaryPassword: '',
        confirmPassword: '',
        mobileCountryCode: parsedPhone.dialCode,
        mobileNumber: parsedPhone.number,
        address: tenant.address || '',
        pincode: tenant.pincode || '',
        isActive: tenant.isActive,
      })
      setLocation({
        country: tenant.country || '',
        countryCode: tenant.countryCode || '',
        state: tenant.state || '',
        stateCode: tenant.stateCode || '',
        currentCity: tenant.city || '',
        cityId: tenant.cityId || '',
      })
    } else {
      form.reset({
        organizationName: '',
        schoolName: '',
        schoolLoginEmail: '',
        schoolPassword: '',
        confirmSchoolPassword: '',
        adminName: '',
        adminEmail: '',
        temporaryPassword: '',
        confirmPassword: '',
        mobileCountryCode: '+91',
        mobileNumber: '',
        address: '',
        pincode: '',
        isActive: true,
      })
      setLocation({
        country: '',
        countryCode: '',
        state: '',
        stateCode: '',
        currentCity: '',
        cityId: '',
      })
    }
  }, [tenant, open, form])

  const handleLogoFile = async (file: File) => {
    try {
      const uploaded = await readImageFileAsDataUrl(file, { maxDimension: 512, quality: 0.9 })
      setLogoDataUrl(uploaded.imageBase64)
      setRemoveLogo(false)
      setLogoError('')
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Unable to upload school logo')
    }
  }

  const handleBannerFile = async (file: File) => {
    try {
      const uploaded = await readImageFileAsDataUrl(file, { maxDimension: 1920, quality: 0.86 })
      setBannerDataUrl(uploaded.imageBase64)
      setRemoveBanner(false)
      setBannerError('')
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to upload background image')
    }
  }

  const existingLogoUrl = !removeLogo && tenant?.logoUrl ? resolveUploadUrl(tenant.logoUrl) : ''
  const existingBannerUrl =
    !removeBanner && tenant?.bannerImageUrl ? resolveUploadUrl(tenant.bannerImageUrl) : ''
  const logoPreviewSrc = logoDataUrl || existingLogoUrl || ''
  const bannerPreviewSrc = bannerDataUrl || existingBannerUrl || ''

  const handleSubmit = form.handleSubmit((data) => {
    const nextLocErr: { country?: string; state?: string; currentCity?: string } = {}
    if (!location.country.trim()) nextLocErr.country = 'Country is required'
    if (hasStates && !location.state.trim()) nextLocErr.state = 'State is required'
    if (!location.currentCity.trim()) nextLocErr.currentCity = 'City is required'
    setLocationErrors(nextLocErr)
    if (nextLocErr.country || nextLocErr.state || nextLocErr.currentCity) return

    const trimmedNumber = data.mobileNumber.trim().replace(/^\+\d{1,4}\s*/, '')
    const formattedPhone = `${data.mobileCountryCode} ${trimmedNumber}`.trim()

    if (isEditing) {
      onUpdateTenant({
        organizationName: data.organizationName.trim(),
        schoolName: data.schoolName.trim(),
        ...(logoDataUrl ? { logoBase64: logoDataUrl } : {}),
        ...(removeLogo && !logoDataUrl ? { removeLogo: true } : {}),
        ...(bannerDataUrl ? { bannerImageBase64: bannerDataUrl } : {}),
        ...(removeBanner && !bannerDataUrl ? { removeBanner: true } : {}),
        schoolLoginEmail: data.schoolLoginEmail.trim().toLowerCase(),
        ...(data.schoolPassword.trim()
          ? {
              schoolPassword: data.schoolPassword,
              confirmSchoolPassword: data.confirmSchoolPassword,
            }
          : {}),
        adminName: data.adminName.trim(),
        adminEmail: data.adminEmail.trim().toLowerCase(),
        ...(data.temporaryPassword.trim()
          ? {
              adminPassword: data.temporaryPassword,
              temporaryPassword: data.temporaryPassword,
              confirmPassword: data.confirmPassword,
            }
          : {}),
        mobileNumber: formattedPhone,
        country: location.country.trim(),
        countryCode: location.countryCode || undefined,
        state: hasStates ? location.state.trim() : location.state || 'Not Applicable',
        stateCode: location.stateCode || undefined,
        city: location.currentCity.trim(),
        cityId: location.cityId || undefined,
        address: data.address.trim(),
        pincode: data.pincode?.trim() || '',
        isActive: data.isActive,
      })
      return
    }

    onCreateAccount({
      organizationName: data.organizationName.trim(),
      schoolName: data.schoolName.trim(),
      ...(logoDataUrl ? { logoBase64: logoDataUrl } : {}),
      ...(bannerDataUrl ? { bannerImageBase64: bannerDataUrl } : {}),
      schoolLoginEmail: data.schoolLoginEmail.trim().toLowerCase(),
      schoolPassword: data.schoolPassword,
      confirmSchoolPassword: data.confirmSchoolPassword,
      adminName: data.adminName.trim(),
      adminEmail: data.adminEmail.trim().toLowerCase(),
      adminPassword: data.temporaryPassword,
      temporaryPassword: data.temporaryPassword,
      confirmPassword: data.confirmPassword,
      mobileNumber: formattedPhone,
      country: location.country.trim(),
      countryCode: location.countryCode || undefined,
      state: hasStates ? location.state.trim() : location.state || 'Not Applicable',
      stateCode: location.stateCode || undefined,
      city: location.currentCity.trim(),
      cityId: location.cityId || undefined,
      address: data.address.trim(),
      pincode: data.pincode?.trim() || '',
      isActive: data.isActive,
    })
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-3xl flex-col overflow-hidden p-0">
        <DialogHeader module="admin" className="shrink-0">
          <DialogTitle className="text-white">
            {isEditing ? 'Edit School Account' : 'Create School Account'}
          </DialogTitle>
          <DialogDescription className="text-white/85">
            {isEditing
              ? 'Update organization details, school branding images, administrator credentials, and campus location.'
              : 'Create an independent school account, upload school branding, and set up the School Admin login.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Section 1: Organization & School Details */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[#DCEAF4] pb-2">
                <Building2 className="h-4 w-4 text-[#008C95]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                  Organization &amp; School Details
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Building2 className="h-3.5 w-3.5 text-[#008C95]" />
                    Organization Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Greenfield Educational Trust"
                    className="rounded-xl"
                    error={form.formState.errors.organizationName?.message}
                    {...form.register('organizationName')}
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <School className="h-3.5 w-3.5 text-[#008C95]" />
                    School Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Greenfield International School"
                    className="rounded-xl"
                    error={form.formState.errors.schoolName?.message}
                    {...form.register('schoolName')}
                  />
                </div>
              </div>
            </section>

            {/* Section 2: School Branding (Side-by-side Drag & Drop Cards) */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[#DCEAF4] pb-2">
                <ImageIcon className="h-4 w-4 text-[#008C95]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                  School Branding
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <ImageUploadDropCard
                  title="School Logo Upload"
                  subtitle="Shown on login portal, sidebar, header, receipts & reports"
                  previewUrl={logoPreviewSrc}
                  error={logoError}
                  inputAriaLabel="Upload school logo"
                  altText="School logo preview"
                  aspectClass="h-24 w-24 object-contain"
                  placeholderIcon="logo"
                  onSelectFile={handleLogoFile}
                  onRemove={() => {
                    setLogoDataUrl('')
                    setRemoveLogo(true)
                    setLogoError('')
                  }}
                />

                <ImageUploadDropCard
                  title="School Background Image Upload"
                  subtitle="Displayed on your school-specific login banner"
                  previewUrl={bannerPreviewSrc}
                  error={bannerError}
                  inputAriaLabel="Upload school background image"
                  altText="School background preview"
                  aspectClass="h-24 w-full object-cover"
                  placeholderIcon="banner"
                  onSelectFile={handleBannerFile}
                  onRemove={() => {
                    setBannerDataUrl('')
                    setRemoveBanner(true)
                    setBannerError('')
                  }}
                />
              </div>
            </section>

            {/* Section 1: School Login Details (Portal Access Only) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#DCEAF4] pb-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#008C95]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                    Section 1 – School Login Details
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-[#52677D]">
                  Used on School Login to open the school portal only
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1 md:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Mail className="h-3.5 w-3.5 text-[#008C95]" />
                    School Email Address <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="email"
                    placeholder="portal@greenfieldschool.edu"
                    className="rounded-xl"
                    error={form.formState.errors.schoolLoginEmail?.message}
                    {...form.register('schoolLoginEmail')}
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <KeyRound className="h-3.5 w-3.5 text-[#008C95]" />
                    {isEditing ? 'School Password (Optional to change)' : 'School Password'}{' '}
                    {!isEditing && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Input
                      type={showSchoolPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={
                        isEditing
                          ? 'Leave blank to keep existing school password'
                          : 'Min 10 chars, upper, lower, digit, symbol'
                      }
                      className="rounded-xl pr-10"
                      error={form.formState.errors.schoolPassword?.message}
                      {...form.register('schoolPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSchoolPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                      aria-label={showSchoolPassword ? 'Hide school password' : 'Show school password'}
                    >
                      {showSchoolPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Lock className="h-3.5 w-3.5 text-[#008C95]" />
                    Confirm School Password {!isEditing && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Input
                      type={showConfirmSchoolPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={
                        isEditing ? 'Confirm new school password if changing' : 'Re-enter school password'
                      }
                      className="rounded-xl pr-10"
                      error={form.formState.errors.confirmSchoolPassword?.message}
                      {...form.register('confirmSchoolPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmSchoolPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                      aria-label={
                        showConfirmSchoolPassword ? 'Hide confirm school password' : 'Show confirm school password'
                      }
                    >
                      {showConfirmSchoolPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: School Admin Login Details */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#DCEAF4] pb-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#008C95]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                    Section 2 – School Admin Login Details
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-[#52677D]">
                  Used inside the school login page to open the School Admin workspace
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <UserCheck className="h-3.5 w-3.5 text-[#008C95]" />
                    School Admin Full Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Priya Sharma"
                    className="rounded-xl"
                    error={form.formState.errors.adminName?.message}
                    {...form.register('adminName')}
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Mail className="h-3.5 w-3.5 text-[#008C95]" />
                    Admin Email Address <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="email"
                    placeholder="admin@greenfieldschool.edu"
                    className="rounded-xl"
                    error={form.formState.errors.adminEmail?.message}
                    {...form.register('adminEmail')}
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <KeyRound className="h-3.5 w-3.5 text-[#008C95]" />
                    {isEditing ? 'Admin Password (Optional to change)' : 'Admin Password'}{' '}
                    {!isEditing && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={
                        isEditing
                          ? 'Leave blank to keep existing admin password'
                          : 'Min 10 chars, upper, lower, digit, symbol'
                      }
                      className="rounded-xl pr-10"
                      error={form.formState.errors.temporaryPassword?.message}
                      {...form.register('temporaryPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Lock className="h-3.5 w-3.5 text-[#008C95]" />
                    Confirm Admin Password {!isEditing && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Input
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={
                        isEditing ? 'Confirm new password if changing' : 'Re-enter password'
                      }
                      className="rounded-xl pr-10"
                      error={form.formState.errors.confirmPassword?.message}
                      {...form.register('confirmPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#5C7691] hover:bg-[#EAF3F8]"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1 md:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                    <Phone className="h-3.5 w-3.5 text-[#008C95]" />
                    Mobile Number with Country Code <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country calling code"
                      className="h-10 shrink-0 rounded-xl border border-[#CBDCE9] bg-[#F7FBFE] px-2.5 text-xs font-semibold text-[#082B4C] focus:border-[#008C95] focus:outline-none focus:ring-2 focus:ring-[#008C95]/20"
                      {...form.register('mobileCountryCode')}
                    >
                      {DIAL_CODES.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <div className="min-w-0 flex-1">
                      <Input
                        type="tel"
                        placeholder="98765 43210"
                        className="rounded-xl"
                        error={form.formState.errors.mobileNumber?.message}
                        {...form.register('mobileNumber')}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: School Address Details */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[#DCEAF4] pb-2">
                <MapPin className="h-4 w-4 text-[#008C95]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                  School Address Details
                </h3>
              </div>

              <div className="rounded-2xl border border-[#D5E6F2] bg-[#F7FBFE] p-4 space-y-4">
                <LocationHierarchyFields
                  value={location}
                  onChange={(next) => {
                    setLocation(next)
                    if (next.country && next.country !== location.country) {
                      const dialMatch = DIAL_CODES.find(
                        (d) => d.country.toLowerCase() === next.country.trim().toLowerCase(),
                      )
                      if (dialMatch) {
                        form.setValue('mobileCountryCode', dialMatch.code)
                      }
                    }
                    setLocationErrors((prev) => ({
                      ...prev,
                      ...(next.country ? { country: undefined } : {}),
                      ...(next.state ? { state: undefined } : {}),
                      ...(next.currentCity ? { currentCity: undefined } : {}),
                    }))
                  }}
                  onHasStatesChange={setHasStates}
                  errors={locationErrors}
                  gridClassName="grid grid-cols-1 md:grid-cols-3 gap-3.5"
                />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-start">
                  <div className="space-y-1 md:col-span-2">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                      <MapPin className="h-3.5 w-3.5 text-[#008C95]" />
                      School Address <span className="text-rose-500">*</span>
                    </label>
                    <Textarea
                      rows={2}
                      placeholder="Campus street, locality, landmark..."
                      className="rounded-xl bg-white"
                      error={form.formState.errors.address?.message}
                      {...form.register('address')}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#082B4C]">
                      <Hash className="h-3.5 w-3.5 text-[#008C95]" />
                      PIN Code / Postal Code
                    </label>
                    <Input
                      placeholder="e.g. 560001"
                      className="rounded-xl bg-white"
                      error={form.formState.errors.pincode?.message}
                      {...form.register('pincode')}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 5: Account Status */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[#DCEAF4] pb-2">
                <ShieldCheck className="h-4 w-4 text-[#008C95]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#082B4C]">
                  Account Status
                </h3>
              </div>

              <div className="rounded-2xl border border-[#D5E6F2] bg-[#F7FBFE] p-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#082B4C]">
                    {watchedIsActive ? 'Active Account' : 'Inactive Account'}
                  </p>
                  <p className="text-[11px] text-[#52677D]">
                    {watchedIsActive
                      ? 'School portal login and all workspace modules are enabled.'
                      : 'School portal login is blocked and existing sessions are revoked.'}
                  </p>
                </div>
                <Switch
                  label={watchedIsActive ? 'Active' : 'Inactive'}
                  checked={watchedIsActive}
                  onCheckedChange={(v) => form.setValue('isActive', v)}
                />
              </div>
            </section>
          </div>

          <DialogFooter className="shrink-0 border-t border-[#D5E6F2] bg-white px-6 py-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              {isEditing ? 'Save Changes' : 'Create School Account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
