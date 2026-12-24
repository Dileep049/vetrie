import { useEffect, useMemo, useState } from 'react'
import {
  Ban,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  GraduationCap,
  Plus,
  School,
} from 'lucide-react'
import toast from 'react-hot-toast'
import type { EnquiryBoardOption, PreviousSchoolRecord } from '../types/admission'
import { schoolService } from '../services/schoolService'
import { ApiError } from '@/lib/http'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { PreviousSchoolDirectoryDialog } from './PreviousSchoolDirectoryDialog'
import {
  Badge,
  Button,
  Checkbox,
  Input,
  SearchableCombobox,
  type SearchableComboboxOption,
} from '@/components/ui'

export interface PreviousAcademicValue {
  previousSchoolId?: string
  previousInstitution: string
  previousSchoolLocality?: string
  previousBoard: string
  previousBoardOther?: string
  notPreviouslyEnrolled?: boolean
  previousClassCompleted?: string
}

interface PreviousSchoolFieldsProps {
  value: PreviousAcademicValue
  onChange: (next: PreviousAcademicValue) => void
  location: {
    country?: string
    countryCode?: string
    state?: string
    stateCode?: string
    currentCity?: string
    cityId?: string
  }
  boards: EnquiryBoardOption[]
  tenantId?: string
  schoolId?: string
  errors?: {
    previousInstitution?: string
    previousBoard?: string
    previousBoardOther?: string
  }
}

export function PreviousSchoolFields({
  value,
  onChange,
  location,
  boards,
  tenantId,
  schoolId,
  errors,
}: PreviousSchoolFieldsProps) {
  const { user } = useAuth()
  const canVerifySchools = Boolean(
    user?.role && ['super_admin', 'admin', 'principal'].includes(user.role),
  )

  const [schoolSearch, setSchoolSearch] = useState('')
  const [searchAllLocations, setSearchAllLocations] = useState(false)
  const [schools, setSchools] = useState<PreviousSchoolRecord[]>([])
  const [loadingSchools, setLoadingSchools] = useState(false)
  const [selectedSchoolRecord, setSelectedSchoolRecord] = useState<PreviousSchoolRecord | null>(null)

  // Add new school inline modal/panel
  const [addingNewSchool, setAddingNewSchool] = useState(false)
  const [newSchoolName, setNewSchoolName] = useState('')
  const [newCountry, setNewCountry] = useState(location.country || 'India')
  const [newState, setNewState] = useState(location.state || '')
  const [newCity, setNewCity] = useState(location.currentCity || '')
  const [newLocality, setNewLocality] = useState('')
  const [newBoards, setNewBoards] = useState<string[]>([])
  const [savingSchool, setSavingSchool] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      setLoadingSchools(true)
      void schoolService
        .getPreviousSchools({
          tenantId,
          schoolId,
          search: schoolSearch.trim() || undefined,
          country: searchAllLocations ? undefined : location.country || undefined,
          countryCode: searchAllLocations ? undefined : location.countryCode || undefined,
          state: searchAllLocations ? undefined : location.state && location.state !== 'Not Applicable' ? location.state : undefined,
          stateCode: searchAllLocations ? undefined : location.stateCode || undefined,
          city: searchAllLocations ? undefined : location.currentCity || undefined,
          scopeAllLocations: searchAllLocations,
          limit: 50,
        })
        .then((res) => {
          if (active) setSchools(res.data)
        })
        .catch(() => active && setSchools([]))
        .finally(() => active && setLoadingSchools(false))
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    tenantId,
    schoolId,
    schoolSearch,
    searchAllLocations,
    location.country,
    location.countryCode,
    location.state,
    location.stateCode,
    location.currentCity,
    reloadTick,
  ])

  const openAddSchoolPanel = () => {
    setNewSchoolName('')
    setNewCountry(location.country || 'India')
    setNewState(location.state && location.state !== 'Not Applicable' ? location.state : '')
    setNewCity(location.currentCity || '')
    setNewLocality('')
    setNewBoards([])
    setAddingNewSchool(true)
  }

  const toggleNewBoard = (label: string) => {
    setNewBoards((prev) =>
      prev.includes(label) ? prev.filter((b) => b !== label) : [...prev, label],
    )
  }

  const applySchoolSelection = (rec: PreviousSchoolRecord) => {
    setSelectedSchoolRecord(rec)
    const schoolBoards = rec.boards?.length ? rec.boards : rec.board ? [rec.board] : []
    const autoBoard =
      schoolBoards.length === 1
        ? schoolBoards[0]
        : schoolBoards.includes(value.previousBoard)
          ? value.previousBoard
          : ''

    onChange({
      ...value,
      notPreviouslyEnrolled: false,
      previousSchoolId: rec.id,
      previousInstitution: rec.name,
      previousSchoolLocality: [rec.locality, rec.city].filter(Boolean).join(', '),
      previousBoard: autoBoard,
      previousBoardOther: autoBoard === 'Other' ? value.previousBoardOther : '',
    })
  }

  const handleSaveNewSchool = async () => {
    if (newSchoolName.trim().length < 2) {
      toast.error('School name is required')
      return
    }
    if (!newCountry.trim() || !newCity.trim()) {
      toast.error('Country and city are required for the school directory')
      return
    }
    if (newBoards.length === 0) {
      toast.error('Select at least one affiliated board / syllabus')
      return
    }
    setSavingSchool(true)
    try {
      const created = await schoolService.createPreviousSchool({
        tenantId,
        schoolId,
        name: newSchoolName.trim(),
        country: newCountry.trim(),
        countryCode:
          newCountry.trim().toLowerCase() === (location.country || '').toLowerCase()
            ? location.countryCode
            : undefined,
        state: newState.trim() || undefined,
        stateCode:
          newState.trim().toLowerCase() === (location.state || '').toLowerCase()
            ? location.stateCode
            : undefined,
        city: newCity.trim(),
        locality: newLocality.trim() || undefined,
        board: newBoards[0],
        boards: newBoards,
      })
      setSchools((prev) => [created, ...prev])
      applySchoolSelection(created)
      setAddingNewSchool(false)
      toast.success(
        created.isVerified
          ? `"${created.name}" verified & selected`
          : `"${created.name}" saved & selected (pending admin verification)`,
      )
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.error(err.message)
      } else {
        toast.error(err instanceof Error ? err.message : 'Unable to save school')
      }
    } finally {
      setSavingSchool(false)
    }
  }

  const schoolOptions: SearchableComboboxOption<PreviousSchoolRecord | 'not_enrolled'>[] = useMemo(() => {
    const list: SearchableComboboxOption<PreviousSchoolRecord | 'not_enrolled'>[] = schools.map((s) => {
      const boardText = (s.boards?.length ? s.boards : s.board ? [s.board] : []).join(', ')
      const subtitleParts = [
        [s.locality, s.city, s.state, s.country].filter(Boolean).join(', '),
        boardText ? `Boards: ${boardText}` : '',
      ].filter(Boolean)
      return {
        value: s.name,
        label: s.name,
        subtitle: subtitleParts.join(' · '),
        badge: s.isVerified ? 'Verified' : 'Pending Verification',
        icon: s.isVerified ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        ) : (
          <Clock className="h-4 w-4 text-amber-500" />
        ),
        keywords: `${s.name} ${s.locality ?? ''} ${s.city} ${boardText}`,
        data: s,
      }
    })

    if (
      value.previousInstitution &&
      value.previousInstitution !== 'Not Previously Enrolled' &&
      !list.some((o) => o.value.toLowerCase() === value.previousInstitution.toLowerCase())
    ) {
      list.unshift({
        value: value.previousInstitution,
        label: value.previousInstitution,
        subtitle: value.previousSchoolLocality || 'Saved school record',
        badge: 'Saved',
        icon: <School className="h-4 w-4 text-teal-600" />,
      })
    }

    return list
  }, [schools, value.previousInstitution, value.previousSchoolLocality])

  const boardOptions: SearchableComboboxOption<EnquiryBoardOption>[] = useMemo(() => {
    const schoolBoards = selectedSchoolRecord?.boards?.length
      ? selectedSchoolRecord.boards
      : selectedSchoolRecord?.board
        ? [selectedSchoolRecord.board]
        : []

    const list: SearchableComboboxOption<EnquiryBoardOption>[] = boards.map((b) => {
      const matchesSchool = schoolBoards.some(
        (sb) => sb.toLowerCase() === b.label.toLowerCase(),
      )
      return {
        value: b.label,
        label: b.label,
        badge: matchesSchool ? 'School Affiliation' : undefined,
        icon: <BookOpen className="h-3.5 w-3.5 text-teal-600" />,
        data: b,
      }
    })

    // Sort school's affiliated boards to the top if school offers multiple affiliations
    if (schoolBoards.length > 0) {
      list.sort((a, b) => {
        const aMatch = a.badge === 'School Affiliation' ? 0 : 1
        const bMatch = b.badge === 'School Affiliation' ? 0 : 1
        return aMatch - bMatch
      })
    }

    if (
      value.previousBoard &&
      !list.some((o) => o.value.toLowerCase() === value.previousBoard.toLowerCase())
    ) {
      list.push({
        value: value.previousBoard,
        label: value.previousBoard,
        badge: 'Saved',
      })
    }
    return list
  }, [boards, selectedSchoolRecord, value.previousBoard])

  const directoryBoardChoices = useMemo(
    () =>
      boards.filter(
        (b) => b.label !== 'Not Applicable' && b.label !== 'Other',
      ),
    [boards],
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
        {/* Previous / Current School */}
        <div className="lg:col-span-2">
          <SearchableCombobox
            label="Previous / Current School"
            labelIcon={<Building2 className="h-3.5 w-3.5 text-teal-600" />}
            required
            value={value.notPreviouslyEnrolled ? 'Not Previously Enrolled' : value.previousInstitution}
            placeholder={
              location.currentCity
                ? `Search schools in ${location.currentCity}...`
                : 'Select previous/current school or Not Previously Enrolled'
            }
            searchPlaceholder={
              searchAllLocations
                ? 'Search schools across all cities & countries...'
                : `Search schools in ${location.currentCity || 'selected location'}...`
            }
            emptyMessage={
              searchAllLocations
                ? 'No directory schools found — use Add New School below'
                : `No schools saved yet for ${location.currentCity || 'this location'} — toggle all locations or Add New School`
            }
            isLoading={loadingSchools}
            options={schoolOptions}
            searchQuery={schoolSearch}
            onSearchChange={setSchoolSearch}
            error={errors?.previousInstitution}
            onSelect={(opt) => {
              if (opt.data && opt.data !== 'not_enrolled') {
                applySchoolSelection(opt.data)
              } else {
                onChange({
                  ...value,
                  notPreviouslyEnrolled: false,
                  previousInstitution: opt.label,
                })
              }
            }}
            pinnedHeader={
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#52677D] truncate">
                  {searchAllLocations
                    ? 'Searching all cities & countries'
                    : location.currentCity
                      ? `Filtered by: ${location.currentCity}`
                      : 'Filtered by selected location'}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchAllLocations((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline shrink-0"
                >
                  <Globe className="h-3 w-3" />
                  {searchAllLocations ? 'Limit to Selected City' : 'Search All Cities / Countries'}
                </button>
              </div>
            }
            pinnedFooter={
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSchoolRecord(null)
                    onChange({
                      ...value,
                      notPreviouslyEnrolled: true,
                      previousSchoolId: undefined,
                      previousInstitution: 'Not Previously Enrolled',
                      previousSchoolLocality: undefined,
                      previousBoard: 'Not Applicable',
                      previousBoardOther: undefined,
                      previousClassCompleted: undefined,
                    })
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#082B4C] hover:bg-[#EFF7FC]"
                >
                  <Ban className="h-3.5 w-3.5 text-slate-500" />
                  Not Previously Enrolled (First-Time Admission)
                </button>
                <button
                  type="button"
                  onClick={openAddSchoolPanel}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-teal-700 hover:bg-[#E6F7F9]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Other / Add New School
                </button>
                {canVerifySchools && (
                  <button
                    type="button"
                    onClick={() => setDirectoryOpen(true)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#52677D] hover:bg-[#EFF7FC]"
                  >
                    <School className="h-3.5 w-3.5" />
                    Manage School Directory (Admin)
                  </button>
                )}
              </div>
            }
          />
          {selectedSchoolRecord && !selectedSchoolRecord.isVerified && canVerifySchools && (
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs">
              <span className="text-amber-900">
                Submitted school is pending directory verification.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void schoolService
                    .verifyPreviousSchool(selectedSchoolRecord.id, 'verified', false)
                    .then((verified) => {
                      setSelectedSchoolRecord(verified)
                      setSchools((prev) =>
                        prev.map((item) => (item.id === verified.id ? verified : item)),
                      )
                      toast.success(`"${verified.name}" marked verified`)
                    })
                    .catch((e) =>
                      toast.error(e instanceof Error ? e.message : 'Verification failed'),
                    )
                }}
              >
                Verify Now
              </Button>
            </div>
          )}
        </div>

        {/* Previous School Board / Syllabus */}
        <SearchableCombobox
          label="Previous School Board / Syllabus"
          labelIcon={<BookOpen className="h-3.5 w-3.5 text-teal-600" />}
          required
          value={value.previousBoard}
          placeholder="Select board / syllabus"
          searchPlaceholder="Search curriculum or board..."
          options={boardOptions}
          error={errors?.previousBoard}
          onSelect={(opt) =>
            onChange({
              ...value,
              previousBoard: opt.value,
              previousBoardOther: opt.value === 'Other' ? value.previousBoardOther : undefined,
            })
          }
        />
      </div>

      {/* Selected school multi-board hint or manual Other board input */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {value.previousBoard === 'Other' && (
          <Input
            label="Specify Previous Board / Syllabus"
            value={value.previousBoardOther || ''}
            onChange={(e) =>
              onChange({ ...value, previousBoardOther: e.target.value })
            }
            error={errors?.previousBoardOther}
            placeholder="Enter curriculum or board name"
            required
          />
        )}

        {!value.notPreviouslyEnrolled && (
          <Input
            label="Previous Class / Grade Completed (Optional)"
            value={value.previousClassCompleted || ''}
            onChange={(e) =>
              onChange({ ...value, previousClassCompleted: e.target.value })
            }
            placeholder="e.g., Grade 4 completed (leave blank if first-time admission)"
          />
        )}
      </div>

      {selectedSchoolRecord && (selectedSchoolRecord.boards?.length ?? 0) > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CBE0EE] bg-[#F8FCFF] px-3 py-2 text-xs text-[#082B4C]">
          <GraduationCap className="h-4 w-4 text-teal-600 shrink-0" />
          <span>{selectedSchoolRecord.name} offers multiple affiliations:</span>
          {selectedSchoolRecord.boards.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onChange({ ...value, previousBoard: b })}
              className="rounded-full transition-colors"
            >
              <Badge
                variant={value.previousBoard === b ? 'default' : 'outline'}
                className="cursor-pointer"
              >
                {b}
              </Badge>
            </button>
          ))}
        </div>
      )}

      {/* Inline Add New School Panel */}
      {addingNewSchool && (
        <div className="rounded-2xl border border-[#BFE0EE] bg-[#F7FBFE] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#082B4C]">
              Add New School to Directory
            </p>
            <span className="text-[11px] text-[#52677D]">
              {canVerifySchools
                ? 'Saved & verified by administrator'
                : 'Available immediately; queued for admin verification'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="School Name"
              value={newSchoolName}
              onChange={(e) => setNewSchoolName(e.target.value)}
              placeholder="Enter official school name"
              required
            />
            <Input
              label="Locality"
              value={newLocality}
              onChange={(e) => setNewLocality(e.target.value)}
              placeholder="e.g., Benz Circle / Whitefield"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Country"
              value={newCountry}
              onChange={(e) => setNewCountry(e.target.value)}
              required
            />
            <Input
              label="State"
              value={newState}
              onChange={(e) => setNewState(e.target.value)}
            />
            <Input
              label="City"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#082B4C]">
              Affiliated Board / Syllabus (select one or more) <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {directoryBoardChoices.map((b) => (
                <Checkbox
                  key={b.id}
                  label={b.label}
                  checked={newBoards.includes(b.label)}
                  onCheckedChange={() => toggleNewBoard(b.label)}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAddingNewSchool(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={savingSchool}
              onClick={() => void handleSaveNewSchool()}
            >
              Save &amp; Select
            </Button>
          </div>
        </div>
      )}

      <PreviousSchoolDirectoryDialog
        open={directoryOpen}
        onOpenChange={setDirectoryOpen}
        tenantId={tenantId}
        schoolId={schoolId}
        boards={boards}
        onDirectoryChanged={() => setReloadTick((t) => t + 1)}
      />
    </div>
  )
}
