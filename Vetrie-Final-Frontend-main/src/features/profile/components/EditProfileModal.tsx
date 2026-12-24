import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Calendar, Lock, Mail, MapPin, Phone, Shield, User } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui'
import type { RichProfileResponse, UpdateMyProfilePayload } from '@/types/auth'
import { APP_NAME } from '@/constants/app'

interface EditProfileModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: RichProfileResponse
  onSave: (payload: UpdateMyProfilePayload) => Promise<unknown>
}

export function EditProfileModal({ open, onOpenChange, profile, onSave }: EditProfileModalProps) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [alternatePhone, setAlternatePhone] = useState('')
  const [gender, setGender] = useState('none')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [pincode, setPincode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFirstName(profile.personal.firstName || '')
    setLastName(profile.personal.lastName || '')
    setPhone(profile.contact.phone || '')
    setAlternatePhone(profile.contact.alternatePhone || '')
    setGender(profile.personal.gender ? profile.personal.gender.toLowerCase() : 'none')
    setDateOfBirth(profile.personal.dateOfBirth ? profile.personal.dateOfBirth.slice(0, 10) : '')
    setAddress(profile.contact.address || '')
    setCity(profile.contact.city || '')
    setStateName(profile.contact.state || '')
    setPincode(profile.contact.pincode || '')
    setError(null)
  }, [open, profile])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName.trim()) {
      setError('First name is required')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSave({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        gender: gender === 'none' ? '' : gender,
        dateOfBirth: dateOfBirth.trim(),
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
      })
      toast.success('Profile updated successfully')
      onOpenChange(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update profile'
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader module="admin">
          <DialogTitle>Edit Profile Details</DialogTitle>
          <DialogDescription>
            Update your personal and contact information. Changes sync immediately across {APP_NAME}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-5">
            {/* Read-only System Governance Notice */}
            <div className="rounded-2xl border border-[var(--color-primary-border)] bg-[var(--color-surface-subtle)] p-3.5 text-xs text-[var(--color-muted)]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-foreground)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  Managed by administrator:
                </span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  Role: <strong className="text-[var(--color-foreground)]">{profile.personal.roleLabel}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  Email: <strong className="text-[var(--color-foreground)]">{profile.contact.email}</strong>
                </span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="First Name"
                labelIcon={<User className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Enter first name"
                required
              />
              <Input
                label="Last Name"
                labelIcon={<User className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Enter last name"
              />
              <Input
                label="Mobile Number"
                labelIcon={<Phone className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., +91 98765 43210"
              />
              <Input
                label="Alternate Number"
                labelIcon={<Phone className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
                placeholder="Optional alternate phone"
              />
              <Select value={gender} onValueChange={setGender}>
                <SelectTrigger label="Gender">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Prefer not to specify</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Input
                label="Date of Birth"
                type="date"
                labelIcon={<Calendar className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
            </div>

            <Textarea
              label="Address"
              labelIcon={<MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" />}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street address, building, or locality"
              className="min-h-[82px]"
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
              />
              <Input
                label="State"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="State"
              />
              <Input
                label="Pincode"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Postal / ZIP"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving Changes…' : 'Save Profile'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
