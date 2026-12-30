import { useEffect, useState } from 'react'
import { Building2, Globe, MapPin, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import type { LocationOption } from '../types/admission'
import { schoolService } from '../services/schoolService'
import { ApiError } from '@/lib/http'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  Button,
  Checkbox,
  Input,
  SearchableCombobox,
  type SearchableComboboxOption,
} from '@/components/ui'

export interface LocationHierarchyValue {
  country: string
  countryCode?: string
  state: string
  stateCode?: string
  currentCity: string
  cityId?: string
}

interface LocationHierarchyFieldsProps {
  value: LocationHierarchyValue
  onChange: (next: LocationHierarchyValue) => void
  tenantId?: string
  schoolId?: string
  errors?: {
    country?: string
    state?: string
    currentCity?: string
  }
  stateRequiredWhenAvailable?: boolean
  onHasStatesChange?: (hasStates: boolean) => void
  gridClassName?: string
}

function useDebounced<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

export function LocationHierarchyFields({
  value,
  onChange,
  tenantId,
  schoolId,
  errors,
  onHasStatesChange,
  gridClassName,
}: LocationHierarchyFieldsProps) {
  const { user } = useAuth()
  const canApproveGlobal = Boolean(
    user?.role && ['super_admin', 'admin', 'principal'].includes(user.role),
  )

  const [countrySearch, setCountrySearch] = useState('')
  const [stateSearch, setStateSearch] = useState('')
  const [citySearch, setCitySearch] = useState('')

  const debCountry = useDebounced(countrySearch)
  const debState = useDebounced(stateSearch)
  const debCity = useDebounced(citySearch)

  const [countries, setCountries] = useState<LocationOption[]>([])
  const [states, setStates] = useState<LocationOption[]>([])
  const [cities, setCities] = useState<LocationOption[]>([])
  const [hasStates, setHasStates] = useState(true)
  const [resolvedCountryCode, setResolvedCountryCode] = useState(value.countryCode || '')

  const [loadingCountries, setLoadingCountries] = useState(false)
  const [loadingStates, setLoadingStates] = useState(false)
  const [loadingCities, setLoadingCities] = useState(false)

  // Inline custom add mode
  const [addingType, setAddingType] = useState<'country' | 'state' | 'city' | null>(null)
  const [customName, setCustomName] = useState('')
  const [requestGlobal, setRequestGlobal] = useState(false)
  const [savingCustom, setSavingCustom] = useState(false)

  // Load countries
  useEffect(() => {
    let active = true
    setLoadingCountries(true)
    void schoolService
      .getLocationCountries({ tenantId, schoolId, search: debCountry, limit: 300 })
      .then((res) => {
        if (!active) return
        setCountries(res.data)
        if (value.country && !value.countryCode) {
          const match = res.data.find(
            (c) => c.name.toLowerCase() === value.country.trim().toLowerCase(),
          )
          if (match) setResolvedCountryCode(match.code)
        }
      })
      .catch(() => active && setCountries([]))
      .finally(() => active && setLoadingCountries(false))
    return () => {
      active = false
    }
  }, [tenantId, schoolId, debCountry, value.country, value.countryCode])

  const effectiveCountryCode = value.countryCode || resolvedCountryCode

  // Load states for selected country
  useEffect(() => {
    if (!value.country && !effectiveCountryCode) {
      setStates([])
      setHasStates(true)
      onHasStatesChange?.(true)
      return
    }
    let active = true
    setLoadingStates(true)
    void schoolService
      .getLocationStates({
        tenantId,
        schoolId,
        countryCode: effectiveCountryCode || undefined,
        country: value.country || undefined,
        search: debState,
        limit: 150,
      })
      .then((res) => {
        if (!active) return
        setStates(res.data)
        setHasStates(res.hasStates)
        onHasStatesChange?.(res.hasStates)
        if (res.countryCode && res.countryCode !== resolvedCountryCode) {
          setResolvedCountryCode(res.countryCode)
        }
        if (!res.hasStates && value.state !== 'Not Applicable') {
          onChange({
            ...value,
            countryCode: res.countryCode || effectiveCountryCode || value.countryCode,
            state: 'Not Applicable',
            stateCode: '',
          })
        }
      })
      .catch(() => active && setStates([]))
      .finally(() => active && setLoadingStates(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, schoolId, effectiveCountryCode, value.country, debState])

  // Load cities for selected country + state
  useEffect(() => {
    if (!value.country && !effectiveCountryCode) {
      setCities([])
      return
    }
    if (hasStates && !value.state && !value.stateCode) {
      setCities([])
      return
    }
    let active = true
    setLoadingCities(true)
    void schoolService
      .getLocationCities({
        tenantId,
        schoolId,
        countryCode: effectiveCountryCode || undefined,
        country: value.country || undefined,
        stateCode: value.stateCode || undefined,
        state: value.state && value.state !== 'Not Applicable' ? value.state : undefined,
        search: debCity,
        limit: 150,
      })
      .then((res) => {
        if (active) setCities(res.data)
      })
      .catch(() => active && setCities([]))
      .finally(() => active && setLoadingCities(false))
    return () => {
      active = false
    }
  }, [
    tenantId,
    schoolId,
    effectiveCountryCode,
    value.country,
    value.state,
    value.stateCode,
    hasStates,
    debCity,
  ])

  const openCustomAdder = (type: 'country' | 'state' | 'city') => {
    setAddingType(type)
    setCustomName('')
    setRequestGlobal(false)
  }

  const applySelectedLocation = (type: 'country' | 'state' | 'city', opt: LocationOption) => {
    if (type === 'country') {
      setResolvedCountryCode(opt.code)
      setStateSearch('')
      setCitySearch('')
      onChange({
        country: opt.name,
        countryCode: opt.code,
        state: '',
        stateCode: '',
        currentCity: '',
        cityId: '',
      })
    } else if (type === 'state') {
      setCitySearch('')
      onChange({
        ...value,
        countryCode: opt.countryCode || effectiveCountryCode || value.countryCode,
        state: opt.name,
        stateCode: opt.code,
        currentCity: '',
        cityId: '',
      })
    } else {
      onChange({
        ...value,
        countryCode: opt.countryCode || effectiveCountryCode || value.countryCode,
        stateCode: opt.stateCode || value.stateCode,
        currentCity: opt.name,
        cityId: opt.id,
      })
    }
  }

  const handleSaveCustom = async () => {
    if (!addingType || customName.trim().length < 2) {
      toast.error('Enter a valid location name')
      return
    }
    setSavingCustom(true)
    try {
      const created = await schoolService.createCustomLocation({
        tenantId,
        schoolId,
        type: addingType,
        name: customName.trim(),
        countryCode: effectiveCountryCode || undefined,
        countryName: value.country || undefined,
        stateCode: value.stateCode || undefined,
        stateName: value.state && value.state !== 'Not Applicable' ? value.state : undefined,
        requestGlobalApproval: canApproveGlobal ? requestGlobal : false,
      })
      applySelectedLocation(addingType, created)
      setAddingType(null)
      setCustomName('')
      toast.success(`Added and selected "${created.name}"`)
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.error(err.message)
      } else {
        toast.error(err instanceof Error ? err.message : 'Unable to save location')
      }
    } finally {
      setSavingCustom(false)
    }
  }

  const countryOptions: SearchableComboboxOption<LocationOption>[] = countries.map((c) => ({
    value: c.name,
    label: c.name,
    icon: c.flag ? <span className="text-base leading-none">{c.flag}</span> : undefined,
    badge: c.isCustom ? 'Custom' : c.code,
    data: c,
  }))

  const stateOptions: SearchableComboboxOption<LocationOption>[] = states.map((s) => ({
    value: s.name,
    label: s.name,
    badge: s.isCustom ? 'Custom' : s.code,
    data: s,
  }))

  const cityOptions: SearchableComboboxOption<LocationOption>[] = cities.map((c) => ({
    value: c.name,
    label: c.name,
    subtitle: c.type ? String(c.type) : undefined,
    badge: c.isCustom ? 'Custom' : undefined,
    data: c,
  }))

  return (
    <div className="space-y-3">
      <div className={gridClassName || 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3'}>
        {/* 1. Country */}
        <SearchableCombobox
          label="Country"
          labelIcon={<Globe className="h-3.5 w-3.5 text-teal-600" />}
          required
          value={value.country}
          placeholder="Select country"
          searchPlaceholder="Search country..."
          isLoading={loadingCountries}
          options={countryOptions}
          searchQuery={countrySearch}
          onSearchChange={setCountrySearch}
          error={errors?.country}
          onSelect={(opt) => {
            if (opt.data) applySelectedLocation('country', opt.data)
          }}
          pinnedFooter={
            <button
              type="button"
              onClick={() => openCustomAdder('country')}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-teal-700 hover:bg-[#E6F7F9]"
            >
              <Plus className="h-3.5 w-3.5" />
              Other / Add New Country
            </button>
          }
        />

        {/* 2. State / Province */}
        <SearchableCombobox
          label="State / Province"
          labelIcon={<MapPin className="h-3.5 w-3.5 text-teal-600" />}
          required={hasStates}
          disabled={!value.country}
          value={value.state}
          displayValue={
            !hasStates
              ? value.state || 'Not applicable for this country'
              : value.state
          }
          placeholder={
            !value.country
              ? 'Select country first'
              : hasStates
                ? 'Select state / province'
                : 'No states applicable'
          }
          searchPlaceholder="Search state / province..."
          emptyMessage={
            hasStates
              ? 'No matching state found'
              : 'No states/provinces applicable for this country'
          }
          isLoading={loadingStates}
          options={stateOptions}
          searchQuery={stateSearch}
          onSearchChange={setStateSearch}
          error={hasStates ? errors?.state : undefined}
          onSelect={(opt) => {
            if (opt.data) applySelectedLocation('state', opt.data)
          }}
          pinnedFooter={
            value.country ? (
              <button
                type="button"
                onClick={() => openCustomAdder('state')}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-teal-700 hover:bg-[#E6F7F9]"
              >
                <Plus className="h-3.5 w-3.5" />
                Other / Add New State
              </button>
            ) : undefined
          }
        />

        {/* 3. City / Town */}
        <SearchableCombobox
          label="City / Town"
          labelIcon={<Building2 className="h-3.5 w-3.5 text-teal-600" />}
          required
          disabled={!value.country || (hasStates && !value.state)}
          value={value.currentCity}
          placeholder={
            !value.country
              ? 'Select country first'
              : hasStates && !value.state
                ? 'Select state first'
                : 'Select city / town'
          }
          searchPlaceholder="Search city, town, or village..."
          emptyMessage="No matching city/town found — use Other / Add New City below"
          isLoading={loadingCities}
          options={cityOptions}
          searchQuery={citySearch}
          onSearchChange={setCitySearch}
          error={errors?.currentCity}
          onSelect={(opt) => {
            if (opt.data) applySelectedLocation('city', opt.data)
          }}
          pinnedFooter={
            value.country && (!hasStates || value.state) ? (
              <button
                type="button"
                onClick={() => openCustomAdder('city')}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-teal-700 hover:bg-[#E6F7F9]"
              >
                <Plus className="h-3.5 w-3.5" />
                Other / Add New City
              </button>
            ) : undefined
          }
        />
      </div>

      {/* Inline Add New Custom Location Panel */}
      {addingType && (
        <div className="rounded-2xl border border-[#BFE0EE] bg-[#F7FBFE] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#082B4C]">
              Add Custom {addingType === 'country' ? 'Country' : addingType === 'state' ? 'State / Province' : 'City / Town'}
            </p>
            <span className="text-[11px] text-[#52677D]">
              Saved for organization reuse; duplicates checked automatically.
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <Input
              label={`${addingType === 'country' ? 'Country' : addingType === 'state' ? 'State' : 'City / Town'} Name`}
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={`Enter missing ${addingType} name`}
              required
            />
            {canApproveGlobal && (
              <div className="pb-2">
                <Checkbox
                  label="Queue for shared global master approval"
                  checked={requestGlobal}
                  onCheckedChange={(c) => setRequestGlobal(Boolean(c))}
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAddingType(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={savingCustom}
              onClick={() => void handleSaveCustom()}
            >
              Save &amp; Select
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
