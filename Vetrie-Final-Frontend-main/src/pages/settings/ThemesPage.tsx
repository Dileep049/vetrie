import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import {
  resetThemeToDefault,
  selectActiveTheme,
  setPaletteColors,
} from '@/features/theme/store/themeSlice'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Button,
  Input,
} from '@/components/ui'
import { isValidHexColor, normalizeHexColor } from '@/utils/theme'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { BRANDING_MANAGER_ROLES, useUpdateBranding } from '@/features/setup/hooks/useSchoolBranding'

function ColorPickerField({
  label,
  description,
  value,
  onChange,
}: {
  label: string
  description: string
  value: string
  onChange: (value: string) => void
}) {
  const normalized = normalizeHexColor(value, '#000000')

  return (
    <div className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-[var(--color-muted)] mt-0.5">{description}</p>
      </div>
      <div className="flex items-center gap-3">
        <label className="relative shrink-0 cursor-pointer">
          <span
            className="block h-12 w-12 rounded-xl border border-[var(--color-border)] shadow-sm"
            style={{ backgroundColor: normalized }}
          />
          <input
            type="color"
            value={normalized}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`${label} color picker`}
          />
        </label>
        <Input
          label="Hex code"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => onChange(normalizeHexColor(e.target.value, normalized))}
          placeholder="#69F0EC"
          className="flex-1"
        />
      </div>
    </div>
  )
}

export default function ThemesPage() {
  const dispatch = useAppDispatch()
  const activeTheme = useAppSelector(selectActiveTheme)
  const { user } = useAuth()
  const canSaveForSchool = BRANDING_MANAGER_ROLES.includes(user?.role ?? '')
  const updateBranding = useUpdateBranding()

  const [primary, setPrimary] = useState(activeTheme.primaryColor)
  const [secondary, setSecondary] = useState(activeTheme.secondaryColor)
  const [tertiary, setTertiary] = useState(activeTheme.tertiaryColor)

  useEffect(() => {
    setPrimary(activeTheme.primaryColor)
    setSecondary(activeTheme.secondaryColor)
    setTertiary(activeTheme.tertiaryColor)
  }, [activeTheme.primaryColor, activeTheme.secondaryColor, activeTheme.tertiaryColor])

  const normalizedPrimary = normalizeHexColor(primary, activeTheme.primaryColor)
  const normalizedSecondary = normalizeHexColor(secondary, activeTheme.secondaryColor)
  const normalizedTertiary = normalizeHexColor(tertiary, activeTheme.tertiaryColor)

  const allValid =
    isValidHexColor(normalizedPrimary) &&
    isValidHexColor(normalizedSecondary) &&
    isValidHexColor(normalizedTertiary)

  useEffect(() => {
    if (!allValid) return
    const unchanged =
      normalizedPrimary === activeTheme.primaryColor &&
      normalizedSecondary === activeTheme.secondaryColor &&
      normalizedTertiary === activeTheme.tertiaryColor
    if (unchanged) return

    const timer = window.setTimeout(() => {
      dispatch(
        setPaletteColors({
          primary: normalizedPrimary,
          secondary: normalizedSecondary,
          tertiary: normalizedTertiary,
        }),
      )
    }, 200)
    return () => window.clearTimeout(timer)
  }, [
    allValid,
    normalizedPrimary,
    normalizedSecondary,
    normalizedTertiary,
    activeTheme.primaryColor,
    activeTheme.secondaryColor,
    activeTheme.tertiaryColor,
    dispatch,
  ])

  const applyColors = () => {
    if (!allValid) return
    dispatch(
      setPaletteColors({
        primary: normalizedPrimary,
        secondary: normalizedSecondary,
        tertiary: normalizedTertiary,
      }),
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Theme Settings</h1>
        <p className="text-[var(--color-muted)] mt-1">
          Set your brand colors. Changes preview instantly on this device; admins can save them for the whole school.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Brand Colors</CardTitle>
          <CardDescription>
            Pick primary, secondary, and tertiary colors. Buttons, sidebar, charts, and accents update automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <ColorPickerField
              label="Primary"
              description="Main buttons, links, and highlights"
              value={primary}
              onChange={setPrimary}
            />
            <ColorPickerField
              label="Secondary"
              description="Accents, badges, and sidebar highlights"
              value={secondary}
              onChange={setSecondary}
            />
            <ColorPickerField
              label="Tertiary"
              description="Sidebar background and deep brand surfaces"
              value={tertiary}
              onChange={setTertiary}
            />
          </div>

          <div className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
            <p className="text-sm font-semibold">Live Preview</p>
            <div className="flex gap-2">
              <div
                className="h-14 flex-1 rounded-lg border border-[var(--color-border)] flex items-center justify-center text-xs font-medium"
                style={{
                  backgroundColor: normalizedPrimary,
                  color: activeTheme.primaryForeground,
                }}
              >
                Primary
              </div>
              <div
                className="h-14 flex-1 rounded-lg border border-[var(--color-border)] flex items-center justify-center text-xs font-medium text-white"
                style={{ backgroundColor: normalizedSecondary }}
              >
                Secondary
              </div>
              <div
                className="h-14 flex-1 rounded-lg border border-[var(--color-border)] flex items-center justify-center text-xs font-medium text-white"
                style={{ backgroundColor: normalizedTertiary }}
              >
                Tertiary
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                style={{
                  backgroundColor: normalizedPrimary,
                  color: activeTheme.primaryForeground,
                  borderColor: normalizedPrimary,
                }}
              >
                Primary Button
              </Button>
              <Button
                size="sm"
                variant="outline"
                style={{
                  color: normalizedSecondary,
                  borderColor: normalizedSecondary,
                }}
              >
                Secondary Outline
              </Button>
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium text-white"
                style={{ backgroundColor: normalizedSecondary }}
              >
                Badge
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={applyColors} disabled={!allValid}>
              Apply Now
            </Button>
            {canSaveForSchool && (
              <Button
                variant="secondary"
                disabled={!allValid}
                isLoading={updateBranding.isPending}
                onClick={() => {
                  applyColors()
                  updateBranding.mutate({
                    palette: { primary: normalizedPrimary, secondary: normalizedSecondary, tertiary: normalizedTertiary },
                    themeId: activeTheme.id,
                  })
                }}
              >
                Save for whole school
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => dispatch(resetThemeToDefault())}
            >
              Reset to Default
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
