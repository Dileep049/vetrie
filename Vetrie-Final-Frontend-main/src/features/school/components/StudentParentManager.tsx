import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Mail,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import type { Parent, ParentRelation, PossibleFamilyMatch } from '../types/parent'
import type { DetectFamilyMatchesResponse } from '../types/parent'
import { PossibleFamilyMatchDialog } from './PossibleFamilyMatchDialog'
import { FamilyDetailDialog } from './FamilyDetailDialog'
import type { StudentParentDraft } from '../utils/studentParentUtils'
import { schoolService } from '../services/schoolService'
import {
  Badge,
  Button,
  Checkbox,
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
} from '@/components/ui'

export type { StudentParentDraft }

interface StudentParentManagerProps {
  value: StudentParentDraft[]
  onChange: (next: StudentParentDraft[]) => void
  tenantId?: string
  schoolId?: string
  studentAddress?: { address?: string; city?: string; state?: string; pincode?: string }
  error?: string | null
  initialSearchOpen?: boolean
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

const RELATION_OPTIONS: Array<{ value: ParentRelation; label: string }> = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'other', label: 'Other' },
]

export function StudentParentManager({
  value,
  onChange,
  tenantId,
  schoolId,
  studentAddress,
  error,
}: StudentParentManagerProps) {
  const [panelMode, setPanelMode] = useState<'none' | 'search' | 'create'>('none')

  // Search existing state
  const [searchBy, setSearchBy] = useState<'all' | 'id' | 'parentName' | 'phone' | 'email'>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState<Parent[]>([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [pendingRelationById, setPendingRelationById] = useState<Record<string, ParentRelation>>({})

  // Inline create state
  const [fullName, setFullName] = useState('')
  const [relationship, setRelationship] = useState<ParentRelation>('father')
  const [phone, setPhone] = useState('')
  const [alternatePhone, setAlternatePhone] = useState('')
  const [email, setEmail] = useState('')
  const [occupation, setOccupation] = useState('')
  const [address, setAddress] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [checkingDupes, setCheckingDupes] = useState(false)
  const [duplicateMatches, setDuplicateMatches] = useState<Parent[]>([])
  const [dupeDialogOpen, setDupeDialogOpen] = useState(false)
  const [familyMatches, setFamilyMatches] = useState<PossibleFamilyMatch[]>([])
  const [exactFamilyMatch, setExactFamilyMatch] = useState<DetectFamilyMatchesResponse['exactFamily']>(null)
  const [familyDialogOpen, setFamilyDialogOpen] = useState(false)
  const [viewFamilyId, setViewFamilyId] = useState<string | null>(null)

  useEffect(() => {
    if (panelMode === 'create' && !address && studentAddress?.address) {
      setAddress(studentAddress.address)
    }
  }, [panelMode, address, studentAddress?.address])

  const resetNewParentForm = () => {
    setFullName('')
    setRelationship('father')
    setPhone('')
    setAlternatePhone('')
    setEmail('')
    setOccupation('')
    setAddress(studentAddress?.address || '')
    setEmergencyContact('')
    setIsPrimary(value.length === 0)
    setFormErrors({})
    setDuplicateMatches([])
    setDupeDialogOpen(false)
  }

  const runParentSearch = async () => {
    setSearching(true)
    setHasSearched(true)
    try {
      const res = await schoolService.getParents({
        tenantId,
        schoolId,
        searchBy: searchTerm.trim() ? searchBy : undefined,
        search: searchTerm.trim() || undefined,
        limit: 20,
      })
      setSearchResults(res.data)
    } catch {
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }

  const linkExistingParent = (parent: Parent, relOverride?: ParentRelation) => {
    if (value.some((item) => item.parentId === parent.id)) {
      return
    }
    const chosenRel =
      relOverride || pendingRelationById[parent.id] || parent.relation || 'guardian'
    const shouldBePrimary = value.length === 0 || value.every((v) => !v.isPrimary)
    const nextItem: StudentParentDraft = {
      key: `existing-${parent.id}`,
      parentId: parent.id,
      existingParent: parent,
      relationship: chosenRel,
      isPrimary: shouldBePrimary,
    }
    onChange([...value, nextItem])
    setPanelMode('none')
  }

  const validateNewParent = () => {
    const errs: Record<string, string> = {}
    if (fullName.trim().length < 2) errs.fullName = 'Full name is required'
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) errs.phone = 'Enter a valid mobile number'
    if (alternatePhone.trim()) {
      const altDigits = alternatePhone.replace(/\D/g, '')
      if (altDigits.length < 7 || altDigits.length > 15) {
        errs.alternatePhone = 'Enter a valid alternate mobile number'
      }
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Valid email address is required'
    }
    if (address.trim().length < 3) errs.address = 'Address is required'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const appendNewParentDraft = () => {
    const { firstName, lastName } = splitFullName(fullName)
    const makePrimary = isPrimary || value.length === 0
    const nextBase = makePrimary
      ? value.map((item) => ({ ...item, isPrimary: false }))
      : value
    const newItem: StudentParentDraft = {
      key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      relationship,
      isPrimary: makePrimary,
      newParent: {
        firstName: firstName || fullName.trim(),
        lastName: lastName || '',
        fullName: fullName.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim() || undefined,
        email: email.trim(),
        occupation: occupation.trim() || undefined,
        address: address.trim(),
        city: studentAddress?.city || '',
        state: studentAddress?.state || '',
        pincode: studentAddress?.pincode || '',
        emergencyContact: emergencyContact.trim() || undefined,
      },
    }
    onChange([...nextBase, newItem])
    resetNewParentForm()
    setPanelMode('none')
  }

  const handleSaveAndLinkNew = async () => {
    if (!validateNewParent()) return
    try {
      setCheckingDupes(true)
      const res = await schoolService.checkParentDuplicates({
        tenantId,
        schoolId,
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim() || undefined,
        email: email.trim(),
      })
      if (res.matches.length > 0) {
        setDuplicateMatches(res.matches)
        setDupeDialogOpen(true)
        return
      }
      const famRes = await schoolService.detectFamilyMatches({
        parentFullName: fullName.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim() || undefined,
        email: email.trim(),
      })
      if (famRes.exactFamily || famRes.possibleMatches.length > 0) {
        setExactFamilyMatch(famRes.exactFamily)
        setFamilyMatches(famRes.possibleMatches)
        setFamilyDialogOpen(true)
        return
      }
      appendNewParentDraft()
    } catch {
      appendNewParentDraft()
    } finally {
      setCheckingDupes(false)
    }
  }

  const setPrimary = (targetKey: string) => {
    onChange(
      value.map((item) => ({
        ...item,
        isPrimary: item.key === targetKey,
      })),
    )
  }

  const updateRelationship = (targetKey: string, rel: ParentRelation) => {
    onChange(
      value.map((item) => (item.key === targetKey ? { ...item, relationship: rel } : item)),
    )
  }

  const removeParent = (targetKey: string) => {
    const remaining = value.filter((item) => item.key !== targetKey)
    if (remaining.length > 0 && !remaining.some((item) => item.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true }
    }
    onChange(remaining)
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#D5E5F1] bg-[#F8FCFF] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#082B4C] flex items-center gap-1.5">
            <Users className="h-4 w-4 text-teal-600" />
            Parents / Guardians <span className="text-rose-600">*</span>
          </p>
          <p className="text-xs text-[#52677D]">
            Link one or more existing parents/guardians or add a new parent record inline.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={panelMode === 'search' ? 'default' : 'outline'}
            onClick={() => {
              if (panelMode === 'search') {
                setPanelMode('none')
              } else {
                setPanelMode('search')
                if (!hasSearched) void runParentSearch()
              }
            }}
          >
            <Search className="h-3.5 w-3.5 mr-1.5" />
            Search Existing Parent
          </Button>
          <Button
            type="button"
            size="sm"
            variant={panelMode === 'create' ? 'default' : 'outline'}
            onClick={() => {
              if (panelMode === 'create') {
                setPanelMode('none')
              } else {
                resetNewParentForm()
                setPanelMode('create')
              }
            }}
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            + Add New Parent
          </Button>
        </div>
      </div>

      {/* Selected / Linked Parent Cards */}
      {value.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#BFD7E6] bg-white px-4 py-4 text-center text-xs text-[#52677D]">
          No parent/guardian linked yet. At least one valid parent or guardian is required.
        </div>
      ) : (
        <div className="space-y-2.5">
          {value.map((item) => {
            const name = item.existingParent
              ? `${item.existingParent.firstName ?? ''} ${item.existingParent.lastName ?? ''}`.trim()
              : item.newParent?.fullName || ''
            const pPhone = item.existingParent?.phone || item.newParent?.phone || '—'
            const pEmail = item.existingParent?.email || item.newParent?.email || '—'
            const pId = item.parentId

            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBE0EE] bg-white p-3 shadow-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-[#082B4C]">{name}</span>
                    {item.isPrimary && (
                      <Badge className="bg-teal-600 text-white text-[11px] gap-1">
                        <Star className="h-3 w-3" /> Primary Contact
                      </Badge>
                    )}
                    {pId ? (
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {pId}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[11px]">
                        New Parent
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[#52677D]">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3 text-teal-600" />
                      {pPhone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3 text-teal-600" />
                      {pEmail}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-32">
                    <Select
                      value={item.relationship}
                      onValueChange={(v) => updateRelationship(item.key, v as ParentRelation)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RELATION_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {!item.isPrimary && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs text-teal-700"
                      onClick={() => setPrimary(item.key)}
                    >
                      Set Primary
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-[#082B4C]"
                    onClick={() => setPanelMode('search')}
                  >
                    Change
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-rose-600 hover:bg-rose-50"
                    onClick={() => removeParent(item.key)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}

      {/* Panel A: Search Existing Parent */}
      {panelMode === 'search' && (
        <div className="rounded-xl border border-[#BFE0EE] bg-white p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Search Existing Parent
            </p>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanelMode('none')}>
              Close
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="w-40">
              <Select
                value={searchBy}
                onValueChange={(v) =>
                  setSearchBy(v as 'all' | 'id' | 'parentName' | 'phone' | 'email')
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Fields</SelectItem>
                  <SelectItem value="id">Parent ID</SelectItem>
                  <SelectItem value="parentName">Parent Name</SelectItem>
                  <SelectItem value="phone">Mobile Number</SelectItem>
                  <SelectItem value="email">Email Address</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[180px]">
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runParentSearch()
                  }
                }}
                placeholder="Enter Parent ID, name, mobile, or email..."
              />
            </div>
            <Button type="button" size="sm" onClick={() => void runParentSearch()} isLoading={searching}>
              <Search className="h-3.5 w-3.5 mr-1" />
              Search
            </Button>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {searching ? (
              <p className="text-xs text-[#52677D] py-3 text-center">Searching parent records...</p>
            ) : searchResults.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-[#52677D] space-y-2">
                <p>No matching parents found.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    resetNewParentForm()
                    setPanelMode('create')
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Create New Parent Instead
                </Button>
              </div>
            ) : (
              searchResults.map((p) => {
                const alreadyLinked = value.some((item) => item.parentId === p.id)
                const relVal = pendingRelationById[p.id] || p.relation || 'guardian'
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FAFDFF] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#082B4C]">
                        {p.firstName} {p.lastName}{' '}
                        <span className="font-normal text-[#52677D] capitalize">({p.relation})</span>
                      </p>
                      <p className="text-[#52677D]">
                        {p.id} · {p.phone} · {p.email}
                      </p>
                      {p.childrenNames?.length ? (
                        <p className="text-[11px] text-teal-700 mt-0.5">
                          Children: {p.childrenNames.join(', ')}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-28">
                        <Select
                          value={relVal}
                          onValueChange={(v) =>
                            setPendingRelationById((prev) => ({
                              ...prev,
                              [p.id]: v as ParentRelation,
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {RELATION_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={alreadyLinked}
                        onClick={() => linkExistingParent(p)}
                      >
                        {alreadyLinked ? (
                          <>
                            <Check className="h-3.5 w-3.5 mr-1" /> Linked
                          </>
                        ) : (
                          'Select'
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Panel B: Add New Parent Inline Form (non-nested div controls) */}
      {panelMode === 'create' && (
        <div className="rounded-xl border border-[#BFE0EE] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Add New Parent / Guardian
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={formErrors.fullName}
              placeholder="e.g., Rajesh Kumar"
              required
            />
            <div>
              <label className="block text-sm font-medium mb-1.5">Relationship</label>
              <Select
                value={relationship}
                onValueChange={(v) => setRelationship(v as ParentRelation)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RELATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Mobile Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={formErrors.phone}
              placeholder="+91 98765 43210"
              required
            />
            <Input
              label="Alternate Mobile Number"
              value={alternatePhone}
              onChange={(e) => setAlternatePhone(e.target.value)}
              error={formErrors.alternatePhone}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={formErrors.email}
              required
            />
            <Input
              label="Occupation"
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              error={formErrors.address}
              required
            />
            <Input
              label="Emergency Contact"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
            />
          </div>

          <Checkbox
            label="Primary Contact for this student"
            checked={isPrimary}
            onCheckedChange={(checked) => setIsPrimary(Boolean(checked))}
          />

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                resetNewParentForm()
                setPanelMode('none')
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={checkingDupes}
              onClick={() => void handleSaveAndLinkNew()}
            >
              <UserCheck className="h-3.5 w-3.5 mr-1.5" />
              Save &amp; Link Parent
            </Button>
          </div>
        </div>
      )}

      {/* Sibling / Family Match Confirmation Dialog */}
      <PossibleFamilyMatchDialog
        open={familyDialogOpen}
        onOpenChange={setFamilyDialogOpen}
        exactFamily={exactFamilyMatch}
        matches={familyMatches}
        onViewFamily={(famId) => setViewFamilyId(famId)}
        onLinkExistingFamily={async (matchedParentId) => {
          try {
            const prof = await schoolService.getParentProfile(matchedParentId)
            linkExistingParent(prof.parent, relationship)
            setFamilyDialogOpen(false)
            resetNewParentForm()
          } catch {
            setFamilyDialogOpen(false)
            appendNewParentDraft()
          }
        }}
        onCreateSeparateFamily={() => {
          setFamilyDialogOpen(false)
          appendNewParentDraft()
        }}
      />

      <FamilyDetailDialog
        familyId={viewFamilyId}
        onClose={() => setViewFamilyId(null)}
      />

      {/* Duplicate Parent Confirmation Dialog */}
      <Dialog open={dupeDialogOpen} onOpenChange={setDupeDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
              Possible Duplicate Parent Found
            </DialogTitle>
            <DialogDescription>
              An existing parent record matches this mobile number or email. Choose whether to link an existing parent record or explicitly create a separate person.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 max-h-64 overflow-y-auto py-2">
            {duplicateMatches.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#082B4C]">
                    {m.firstName} {m.lastName}{' '}
                    <span className="font-normal text-xs text-[#52677D] capitalize">
                      ({m.relation})
                    </span>
                  </p>
                  <p className="text-xs text-[#52677D]">
                    {m.id} · {m.phone} · {m.email}
                  </p>
                  {m.childrenNames?.length ? (
                    <p className="text-xs text-teal-700 mt-0.5">
                      Linked children: {m.childrenNames.join(', ')}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    linkExistingParent(m, relationship)
                    resetNewParentForm()
                  }}
                >
                  Link Existing Parent
                </Button>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDupeDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDupeDialogOpen(false)
                appendNewParentDraft()
              }}
            >
              Create New Separate Parent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
