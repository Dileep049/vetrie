import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertTriangle } from 'lucide-react'
import type { DetectFamilyMatchesResponse, Parent, ParentRelation, ParentStatus, PossibleFamilyMatch } from '../types/parent'
import { schoolService } from '../services/schoolService'
import { PossibleFamilyMatchDialog } from './PossibleFamilyMatchDialog'
import { FamilyDetailDialog } from './FamilyDetailDialog'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

import {
  emailField,
  phoneField,
  pincodeField,
  requiredText,
} from '@/utils/formValidation'

const optionalPhoneField = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || (v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15),
    'Enter a valid phone number',
  )
  .optional()
  .or(z.literal(''))

const schema = z.object({
  firstName: requiredText('First name'),
  lastName: requiredText('Last name'),
  email: emailField(),
  phone: phoneField(),
  alternatePhone: optionalPhoneField,
  emergencyContact: optionalPhoneField,
  relation: z.enum(['father', 'mother', 'guardian', 'other']),
  occupation: requiredText('Occupation'),
  address: requiredText('Address', 3),
  city: requiredText('City'),
  state: requiredText('State'),
  pincode: pincodeField(),
  status: z.enum(['active', 'inactive']),
})

type FormData = z.infer<typeof schema>

interface ParentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parent?: Parent | null
  scope?: { tenantId?: string; schoolId?: string }
  onSubmit: (data: FormData) => void
  onSelectExistingParent?: (parent: Parent) => void
  isLoading?: boolean
}

export function ParentFormDialog({
  open,
  onOpenChange,
  parent,
  scope,
  onSubmit,
  onSelectExistingParent,
  isLoading,
}: ParentFormDialogProps) {
  const [duplicateMatches, setDuplicateMatches] = useState<Parent[]>([])
  const [familyMatches, setFamilyMatches] = useState<PossibleFamilyMatch[]>([])
  const [exactFamilyMatch, setExactFamilyMatch] = useState<DetectFamilyMatchesResponse['exactFamily']>(null)
  const [familyDialogOpen, setFamilyDialogOpen] = useState(false)
  const [viewFamilyId, setViewFamilyId] = useState<string | null>(null)
  const [pendingSubmitData, setPendingSubmitData] = useState<FormData | null>(null)
  const [checkingDupes, setCheckingDupes] = useState(false)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: '', lastName: '', email: '', phone: '',
      alternatePhone: '', emergencyContact: '',
      relation: 'father', status: 'active',
      address: '', city: 'Bangalore', state: 'Karnataka', pincode: '',
    },
  })

  const relation = watch('relation')
  const status = watch('status')

  useEffect(() => {
    setDuplicateMatches([])
    setPendingSubmitData(null)
    if (parent) {
      reset({
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email,
        phone: parent.phone,
        alternatePhone: parent.alternatePhone ?? '',
        emergencyContact: parent.emergencyContact ?? '',
        relation: parent.relation,
        occupation: parent.occupation ?? '',
        address: parent.address,
        city: parent.city,
        state: parent.state,
        pincode: parent.pincode,
        status: parent.status,
      })
    } else {
      reset({
        firstName: '', lastName: '', email: '', phone: '',
        alternatePhone: '', emergencyContact: '',
        relation: 'father', status: 'active',
        address: '', city: 'Bangalore', state: 'Karnataka', pincode: '',
      })
    }
  }, [parent, open, reset])

  const handleValidatedSubmit = async (data: FormData) => {
    if (parent) {
      onSubmit(data)
      return
    }
    try {
      setCheckingDupes(true)
      const res = await schoolService.checkParentDuplicates({
        tenantId: scope?.tenantId,
        schoolId: scope?.schoolId,
        phone: data.phone,
        alternatePhone: data.alternatePhone || undefined,
        email: data.email,
      })
      if (res.matches.length > 0) {
        setDuplicateMatches(res.matches)
        setPendingSubmitData(data)
        return
      }
      const famRes = await schoolService.detectFamilyMatches({
        parentFirstName: data.firstName,
        parentLastName: data.lastName,
        phone: data.phone,
        alternatePhone: data.alternatePhone || undefined,
        email: data.email,
      })
      if (famRes.exactFamily || famRes.possibleMatches.length > 0) {
        setExactFamilyMatch(famRes.exactFamily)
        setFamilyMatches(famRes.possibleMatches)
        setPendingSubmitData(data)
        setFamilyDialogOpen(true)
        return
      }
      onSubmit(data)
    } catch {
      onSubmit(data)
    } finally {
      setCheckingDupes(false)
    }
  }

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{parent ? 'Edit Parent' : 'Add Parent'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleValidatedSubmit)} className="space-y-4">
          {duplicateMatches.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-semibold">Possible duplicate parent record found</p>
                  <p className="text-xs text-amber-800">
                    An existing parent matches the entered mobile number or email. Existing records are never auto-merged.
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                {duplicateMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {m.firstName} {m.lastName}{' '}
                        <span className="font-normal text-slate-500 capitalize">({m.relation})</span>
                      </p>
                      <p className="text-slate-600">
                        {m.phone} · {m.email}
                      </p>
                    </div>
                    {onSelectExistingParent && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onSelectExistingParent(m)
                          onOpenChange(false)
                        }}
                      >
                        Open Existing
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDuplicateMatches([])
                    setPendingSubmitData(null)
                  }}
                >
                  Edit Details
                </Button>
                {pendingSubmitData && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const dataToSave = pendingSubmitData
                      setDuplicateMatches([])
                      setPendingSubmitData(null)
                      onSubmit(dataToSave)
                    }}
                  >
                    Save as Separate Parent
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} required />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} required />
          </div>
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Mobile Number" error={errors.phone?.message} {...register('phone')} required />
            <Input label="Alternate Mobile" error={errors.alternatePhone?.message} {...register('alternatePhone')} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Relation</label>
              <Select value={relation} onValueChange={(v) => setValue('relation', v as ParentRelation)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="father">Father</SelectItem>
                  <SelectItem value="mother">Mother</SelectItem>
                  <SelectItem value="guardian">Guardian</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setValue('status', v as ParentStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Occupation" error={errors.occupation?.message} {...register('occupation')} required />
            <Input label="Emergency Contact" error={errors.emergencyContact?.message} {...register('emergencyContact')} />
          </div>
          <Input label="Address" error={errors.address?.message} {...register('address')} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="City" error={errors.city?.message} {...register('city')} required />
            <Input label="State" error={errors.state?.message} {...register('state')} required />
            <Input label="Pincode" error={errors.pincode?.message} {...register('pincode')} required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={Boolean(isLoading || checkingDupes)}>
              {parent ? 'Save Changes' : 'Add Parent'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <PossibleFamilyMatchDialog
      open={familyDialogOpen}
      onOpenChange={setFamilyDialogOpen}
      exactFamily={exactFamilyMatch}
      matches={familyMatches}
      onViewFamily={(famId) => setViewFamilyId(famId)}
      onLinkExistingFamily={async (matchedParentId) => {
        setFamilyDialogOpen(false)
        if (onSelectExistingParent) {
          try {
            const prof = await schoolService.getParentProfile(matchedParentId)
            onSelectExistingParent(prof.parent)
            onOpenChange(false)
            return
          } catch {
            /* fall through */
          }
        }
        if (pendingSubmitData) onSubmit(pendingSubmitData)
      }}
      onCreateSeparateFamily={() => {
        setFamilyDialogOpen(false)
        if (pendingSubmitData) {
          const dataToSave = pendingSubmitData
          setPendingSubmitData(null)
          onSubmit(dataToSave)
        }
      }}
    />

    <FamilyDetailDialog
      familyId={viewFamilyId}
      onClose={() => setViewFamilyId(null)}
    />
    </>
  )
}
