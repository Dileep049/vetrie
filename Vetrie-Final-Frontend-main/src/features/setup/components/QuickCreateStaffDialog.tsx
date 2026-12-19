import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { UserPlus } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui'
import { setupKeys } from '../hooks/useSetupData'
import { setupService } from '../services/setupService'
import { Field, NativeSelect, TextInput } from './fields'

interface QuickCreateStaffDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultDesignation?: string
  defaultDepartment?: string
  onCreated: (staffId: string) => void
}

export function QuickCreateStaffDialog({
  open,
  onOpenChange,
  defaultDesignation = 'Teacher',
  defaultDepartment = 'Academics',
  onCreated,
}: QuickCreateStaffDialogProps) {
  const qc = useQueryClient()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [department, setDepartment] = useState(defaultDepartment)
  const [designation, setDesignation] = useState(defaultDesignation)
  const [saving, setSaving] = useState(false)

  const reset = () => {
    setFirstName('')
    setLastName('')
    setEmail('')
    setPhone('')
    setDepartment(defaultDepartment)
    setDesignation(defaultDesignation)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      toast.error('First name, last name, and email are required.')
      return
    }
    setSaving(true)
    try {
      const created = await setupService.createStaff({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || '+91 90000 00000',
        department: department.trim() || 'Academics',
        designation: designation.trim() || 'Teacher',
        staffCategory: 'academic',
      })
      await qc.invalidateQueries({ queryKey: setupKeys.staff() })
      toast.success(`${created.name} added to Staff`)
      onCreated(created.id)
      reset()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create staff')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[var(--color-secondary)]" />
            Quick-create Staff Member
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="First Name">
              <TextInput value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="e.g. Dileep" required />
            </Field>
            <Field label="Last Name">
              <TextInput value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="e.g. Kumar" required />
            </Field>
          </div>
          <Field label="Email">
            <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="dileep.kumar@school.edu" required />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Phone">
              <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
            </Field>
            <Field label="Department">
              <NativeSelect
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                options={[
                  { value: 'Academics', label: 'Academics' },
                  { value: 'Administration', label: 'Administration' },
                  { value: 'English', label: 'English' },
                  { value: 'Mathematics', label: 'Mathematics' },
                  { value: 'Sciences', label: 'Sciences' },
                  { value: 'Humanities', label: 'Humanities' },
                  { value: 'Arts & PE', label: 'Arts & PE' },
                ]}
              />
            </Field>
          </div>
          <Field label="Designation">
            <TextInput value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Principal / Teacher" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Create &amp; Select
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
