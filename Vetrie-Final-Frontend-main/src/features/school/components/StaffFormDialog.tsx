import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { StaffMember, StaffStatus } from '../types/staff'
import { useCatalog } from '@/features/setup/hooks/useSetupData'
import {
  DESIGNATION_RBAC_ROLES,
  getDesignationMeta,
  mergeDesignationOptions,
} from '@/features/setup/constants/designations'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectGroup, SelectLabel,
} from '@/components/ui'

const DEPARTMENTS = ['Academics', 'Administration', 'Human Resources', 'Sports', 'Finance', 'IT', 'Library']

import {
  dateField,
  emailField,
  phoneField,
  requiredText,
} from '@/utils/formValidation'

const schema = z.object({
  employeeId: requiredText('Employee ID'),
  firstName: requiredText('First name'),
  lastName: z.string().trim(),
  email: emailField(),
  phone: phoneField(),
  department: requiredText('Department', 1),
  designation: requiredText('Designation'),
  designationCategory: z.string().optional(),
  systemRole: z.string().optional(),
  joiningDate: dateField('Joining date'),
  qualification: z.string().optional(),
  status: z.enum(['active', 'on_leave', 'resigned', 'terminated']),
  staffCategory: z.enum(['academic', 'non_academic']),
  address: requiredText('Address', 3),
  city: requiredText('City'),
  state: requiredText('State'),
})

type FormData = z.infer<typeof schema>

const CUSTOM_DESIGNATION_VALUE = '__custom__'

interface StaffFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  staff?: StaffMember | null
  onSubmit: (data: FormData) => void
  onOpenAcademicAssignments?: (staff: StaffMember) => void
  isLoading?: boolean
}

export function StaffFormDialog({ open, onOpenChange, staff, onSubmit, onOpenAcademicAssignments, isLoading }: StaffFormDialogProps) {
  const { data: catalog } = useCatalog()
  const designationOptions = useMemo(
    () => mergeDesignationOptions(catalog?.designations),
    [catalog?.designations],
  )
  const groupedDesignations = useMemo(() => {
    const groups = new Map<string, typeof designationOptions>()
    for (const item of designationOptions) {
      const cat = String((item.meta as Record<string, unknown> | undefined)?.category ?? 'Other')
      const arr = groups.get(cat) ?? []
      arr.push(item)
      groups.set(cat, arr)
    }
    return [...groups.entries()]
  }, [designationOptions])

  const [useCustomDesignation, setUseCustomDesignation] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      employeeId: '', firstName: '', lastName: '', email: '', phone: '',
      department: 'Academics', designation: 'Subject Facilitator',
      designationCategory: 'Teaching & Specialists', systemRole: 'teacher',
      status: 'active', staffCategory: 'academic',
      address: '', city: 'Bangalore', state: 'Karnataka',
      joiningDate: new Date().toISOString().split('T')[0],
    },
  })

  const department = watch('department')
  const status = watch('status')
  const staffCategory = watch('staffCategory')
  const designation = watch('designation')
  const systemRole = watch('systemRole')

  useEffect(() => {
    if (staff) {
      const matchedMeta = getDesignationMeta(staff.designation, catalog?.designations)
      reset({
        employeeId: staff.employeeId,
        firstName: staff.firstName,
        lastName: staff.lastName ?? '',
        email: staff.email,
        phone: staff.phone,
        department: staff.department,
        designation: staff.designation,
        designationCategory: staff.designationCategory ?? matchedMeta?.category ?? '',
        systemRole: staff.systemRole ?? matchedMeta?.defaultRole ?? 'teacher',
        joiningDate: staff.joiningDate.split('T')[0],
        qualification: staff.qualification ?? '',
        status: staff.status,
        staffCategory: staff.staffCategory
          ?? (staff.department === 'Academics' ? 'academic' : 'non_academic'),
        address: staff.address,
        city: staff.city,
        state: staff.state,
      })
      setUseCustomDesignation(false)
    } else {
      reset({
        employeeId: '', firstName: '', lastName: '', email: '', phone: '',
        department: 'Academics', designation: 'Subject Facilitator',
        designationCategory: 'Teaching & Specialists', systemRole: 'teacher',
        status: 'active', staffCategory: 'academic',
        address: '', city: 'Bangalore', state: 'Karnataka',
        joiningDate: new Date().toISOString().split('T')[0],
      })
      setUseCustomDesignation(false)
    }
  }, [staff, open, reset, catalog?.designations])

  const isKnownDesignation = designationOptions.some(
    (d) => d.label.trim().toLowerCase() === (designation || '').trim().toLowerCase(),
  )

  const handleDesignationSelect = (value: string) => {
    if (value === CUSTOM_DESIGNATION_VALUE) {
      setUseCustomDesignation(true)
      return
    }
    setUseCustomDesignation(false)
    setValue('designation', value, { shouldValidate: true })
    const meta = getDesignationMeta(value, catalog?.designations)
    if (meta) {
      setValue('designationCategory', meta.category)
      setValue('systemRole', meta.defaultRole)
      if (!staff) {
        setValue('staffCategory', meta.staffCategory)
        if (meta.department && DEPARTMENTS.includes(meta.department)) {
          setValue('department', meta.department)
        }
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{staff ? 'Edit Staff Member' : 'Add Staff Member'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Employee ID" error={errors.employeeId?.message} {...register('employeeId')} required />
            <Input label="Joining Date" type="date" error={errors.joiningDate?.message} {...register('joiningDate')} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} required />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Department</label>
              <Select
                value={department}
                onValueChange={(v) => {
                  setValue('department', v)
                  if (!staff) {
                    setValue('staffCategory', v === 'Academics' ? 'academic' : 'non_academic')
                  }
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DEPARTMENTS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as StaffStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_leave">On Leave</SelectItem>
                  <SelectItem value="resigned">Resigned</SelectItem>
                  <SelectItem value="terminated">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Designation</label>
              {!useCustomDesignation ? (
                <Select value={designation || ''} onValueChange={handleDesignationSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select designation" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {designation && !isKnownDesignation && (
                      <SelectGroup>
                        <SelectLabel>Current</SelectLabel>
                        <SelectItem value={designation}>{designation}</SelectItem>
                      </SelectGroup>
                    )}
                    {groupedDesignations.map(([category, items]) => (
                      <SelectGroup key={category}>
                        <SelectLabel>{category}</SelectLabel>
                        {items.map((item) => {
                          const role = String((item.meta as Record<string, unknown> | undefined)?.defaultRole ?? '')
                          return (
                            <SelectItem key={item.id} value={item.label}>
                              {item.label}{role ? ` (${role})` : ''}
                            </SelectItem>
                          )
                        })}
                      </SelectGroup>
                    ))}
                    <SelectGroup>
                      <SelectLabel>Other</SelectLabel>
                      <SelectItem value={CUSTOM_DESIGNATION_VALUE}>Enter custom designation…</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              ) : (
                <div className="space-y-1.5">
                  <Input
                    placeholder="Custom designation title"
                    error={errors.designation?.message}
                    {...register('designation')}
                    required
                  />
                  <button
                    type="button"
                    className="text-xs text-[var(--color-primary)] hover:underline"
                    onClick={() => setUseCustomDesignation(false)}
                  >
                    Choose from Designation Master
                  </button>
                </div>
              )}
              {errors.designation?.message && !useCustomDesignation && (
                <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.designation.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Default RBAC Role</label>
              <Select
                value={systemRole || 'teacher'}
                onValueChange={(v) => setValue('systemRole', v)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DESIGNATION_RBAC_ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Staff category</label>
            <Select value={staffCategory} onValueChange={(v) => setValue('staffCategory', v as FormData['staffCategory'])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="academic">Academic (included in timetable &amp; substitution)</SelectItem>
                <SelectItem value="non_academic">Non-academic</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Input label="Qualification" {...register('qualification')} />
          <Input label="Address" error={errors.address?.message} {...register('address')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="City" error={errors.city?.message} {...register('city')} required />
            <Input label="State" error={errors.state?.message} {...register('state')} required />
          </div>
          <DialogFooter>
            {staff && onOpenAcademicAssignments && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onOpenChange(false)
                  onOpenAcademicAssignments(staff)
                }}
              >
                Academic Assignments
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{staff ? 'Save' : 'Add Staff'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
