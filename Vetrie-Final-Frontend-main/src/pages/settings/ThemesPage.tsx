import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, Moon, Palette, RotateCcw, Sparkles, Sun } from 'lucide-react'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Button,
  Input,
  Badge,
} from '@/components/ui'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { useTheme } from '@/contexts/ThemeContext'
import { DEFAULT_THEME, THEME_PRESETS } from '@/constants/themes'
import { isValidHexColor, normalizeHexColor, pickForeground } from '@/utils/theme'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { APP_NAME } from '@/constants/app'
import {
  BRANDING_MANAGER_ROLES,
  useAppBranding,
  useUpdateBranding,
} from '@/features/setup/hooks/useSchoolBranding'
import { cn } from '@/utils/cn'

function ColorPickerField({
  label,
  description,
  value,
  fallback,
  onChange,
}: {
  label: string
  description: string
  value: string
  fallback: string
  onChange: (value: string) => void
}) {
  const valid = isValidHexColor(normalizeHexColor(value, ''))
  const pickerHex = valid ? normalizeHexColor(value, fallback) : fallback

  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 space-y-3 shadow-xs transition-colors">
      <div>
        <p className="text-sm font-bold text-[var(--color-foreground)]">{label}</p>
        <p className="text-xs text-[var(--color-muted)] mt-0.5">{description}</p>
      </div>
      <div className="flex items-start gap-3">
        <label className="relative mt-6 shrink-0 cursor-pointer" title={`Pick ${label} color`}>
          <span
            className="block h-11 w-11 rounded-xl border-2 border-[var(--color-border)] shadow-sm transition-transform hover:scale-105"
            style={{ backgroundColor: pickerHex }}
          />
          <input
            type="color"
            value={pickerHex}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`${label} color picker`}
          />
        </label>
        <Input
          label="Hex code"
          value={value}
          onChange={(e) => {
            const raw = e.target.value
            const sanitized = raw.startsWith('#') ? raw : `#${raw.replace(/^#+/, '')}`
            onChange(sanitized.slice(0, 7).toUpperCase())
          }}
          onBlur={(e) => {
            if (isValidHexColor(e.target.value)) {
              onChange(normalizeHexColor(e.target.value, fallback))
            }
          }}
          placeholder={fallback}
          maxLength={7}
          error={!valid ? 'Enter a valid 6-digit HEX code (e.g. #008C95)' : undefined}
          className="flex-1 font-mono"
        />
      </div>
    </div>
  )
}

export default function ThemesPage() {
  const { theme, mode, isDark, applyPalette, setMode, resetToDefault } = useTheme()
  const { user } = useAuth()
  const canSaveForSchool = BRANDING_MANAGER_ROLES.includes(user?.role ?? '')
  const { branding } = useAppBranding()
  const updateBranding = useUpdateBranding()

  const [primary, setPrimary] = useState(theme.primaryColor)
  const [secondary, setSecondary] = useState(theme.secondaryColor)
  const [tertiary, setTertiary] = useState(theme.tertiaryColor)

  useEffect(() => {
    setPrimary(theme.primaryColor)
    setSecondary(theme.secondaryColor)
    setTertiary(theme.tertiaryColor)
  }, [theme.primaryColor, theme.secondaryColor, theme.tertiaryColor])

  const primaryValid = isValidHexColor(primary)
  const secondaryValid = isValidHexColor(secondary)
  const tertiaryValid = isValidHexColor(tertiary)
  const allValid = primaryValid && secondaryValid && tertiaryValid

  const normalizedPrimary = primaryValid ? normalizeHexColor(primary, theme.primaryColor) : theme.primaryColor
  const normalizedSecondary = secondaryValid ? normalizeHexColor(secondary, theme.secondaryColor) : theme.secondaryColor
  const normalizedTertiary = tertiaryValid ? normalizeHexColor(tertiary, theme.tertiaryColor) : theme.tertiaryColor

  // Live instant global preview while editing valid colors
  useEffect(() => {
    if (!allValid) return
    const unchanged =
      normalizedPrimary === theme.primaryColor &&
      normalizedSecondary === theme.secondaryColor &&
      normalizedTertiary === theme.tertiaryColor
    if (unchanged) return

    const timer = window.setTimeout(() => {
      applyPalette(
        {
          primary: normalizedPrimary,
          secondary: normalizedSecondary,
          tertiary: normalizedTertiary,
        },
        false,
      )
    }, 120)
    return () => window.clearTimeout(timer)
  }, [
    allValid,
    normalizedPrimary,
    normalizedSecondary,
    normalizedTertiary,
    theme.primaryColor,
    theme.secondaryColor,
    theme.tertiaryColor,
    applyPalette,
  ])

  const handleApplyNow = () => {
    if (!allValid) {
      toast.error('Please enter valid 6-digit HEX colors before applying')
      return
    }
    applyPalette(
      {
        primary: normalizedPrimary,
        secondary: normalizedSecondary,
        tertiary: normalizedTertiary,
      },
      true,
    )
    toast.success('Theme applied across your workspace')
  }

  const handleSaveForSchool = async () => {
    if (!allValid) {
      toast.error('Please enter valid 6-digit HEX colors')
      return
    }
    applyPalette(
      {
        primary: normalizedPrimary,
        secondary: normalizedSecondary,
        tertiary: normalizedTertiary,
      },
      true,
    )
    await updateBranding.mutateAsync({
      palette: {
        primary: normalizedPrimary,
        secondary: normalizedSecondary,
        tertiary: normalizedTertiary,
      },
      themeId: theme.id,
    })
  }

  const handleReset = () => {
    resetToDefault()
    setPrimary(DEFAULT_THEME.primaryColor)
    setSecondary(DEFAULT_THEME.secondaryColor)
    setTertiary(DEFAULT_THEME.tertiaryColor)
    if (canSaveForSchool && branding?.palette) {
      updateBranding.mutate({
        palette: {
          primary: DEFAULT_THEME.primaryColor,
          secondary: DEFAULT_THEME.secondaryColor,
          tertiary: DEFAULT_THEME.tertiaryColor,
        },
        themeId: DEFAULT_THEME.id,
      })
    } else {
      toast.success(`Theme reset to ${APP_NAME} default`)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Theme Settings"
        description="Customize brand colors and appearance mode across all modules, navigation, charts, modals, and forms."
        actions={
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1">
            <button
              type="button"
              aria-pressed={!isDark}
              onClick={() => setMode('light')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                !isDark
                  ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
              )}
            >
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Light
            </button>
            <button
              type="button"
              aria-pressed={isDark}
              onClick={() => setMode('dark')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                isDark
                  ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
              )}
            >
              <Moon className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              Dark
            </button>
          </div>
        }
      />

      {/* Preset Themes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-[var(--color-primary)]" />
            Curated Brand Presets
          </CardTitle>
          <CardDescription>
            Choose a ready-made palette or customize individual brand colors below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {THEME_PRESETS.map((preset) => {
              const selected =
                normalizedPrimary === preset.primary &&
                normalizedSecondary === preset.secondary &&
                normalizedTertiary === preset.tertiary

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPrimary(preset.primary)
                    setSecondary(preset.secondary)
                    setTertiary(preset.tertiary)
                    applyPalette(
                      {
                        primary: preset.primary,
                        secondary: preset.secondary,
                        tertiary: preset.tertiary,
                      },
                      true,
                    )
                    toast.success(`Applied ${preset.name} theme`)
                  }}
                  className={cn(
                    'flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5',
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-sm'
                      : 'border-[var(--color-border)] bg-[var(--color-card)] hover:border-[var(--color-primary-border)]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--color-foreground)]">{preset.name}</span>
                    {selected && <Check className="h-4 w-4 text-[var(--color-primary)]" />}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted)]">{preset.description}</p>
                  <div className="mt-3 flex items-center gap-1.5">
                    {[preset.tertiary, preset.secondary, preset.primary].map((hex) => (
                      <span
                        key={hex}
                        className="h-5 flex-1 rounded-md border border-black/10"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Custom Color Pickers + Live Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="h-4 w-4 text-[var(--color-primary)]" />
            Brand Colors
          </CardTitle>
          <CardDescription>
            Pick primary, secondary, and tertiary colors. Sidebar, headers, buttons, forms, charts, and modals update dynamically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            <ColorPickerField
              label="Primary"
              description="Main buttons, active highlights, links, and focus rings"
              value={primary}
              fallback={DEFAULT_THEME.primaryColor}
              onChange={setPrimary}
            />
            <ColorPickerField
              label="Secondary"
              description="Brand headers, gradient mid-tones, and secondary badges"
              value={secondary}
              fallback={DEFAULT_THEME.secondaryColor}
              onChange={setSecondary}
            />
            <ColorPickerField
              label="Tertiary"
              description="Sidebar background and deep brand surfaces"
              value={tertiary}
              fallback={DEFAULT_THEME.tertiaryColor}
              onChange={setTertiary}
            />
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[var(--color-foreground)]">Live Preview</p>
              <Badge variant="outline">Mode: {mode === 'dark' ? 'Dark' : 'Light'}</Badge>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { label: 'Primary', hex: normalizedPrimary },
                { label: 'Secondary', hex: normalizedSecondary },
                { label: 'Tertiary', hex: normalizedTertiary },
              ].map((swatch) => (
                <div
                  key={swatch.label}
                  className="flex h-14 items-center justify-between rounded-xl border border-black/10 px-4 text-xs font-bold shadow-xs"
                  style={{
                    backgroundColor: swatch.hex,
                    color: pickForeground(swatch.hex),
                  }}
                >
                  <span>{swatch.label}</span>
                  <span className="font-mono opacity-90">{swatch.hex}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button size="sm" type="button">
                Primary Button
              </Button>
              <Button size="sm" variant="secondary" type="button">
                Secondary Button
              </Button>
              <Button size="sm" variant="outline" type="button">
                Outline Action
              </Button>
              <Badge>Active Badge</Badge>
              <Badge variant="secondary">Secondary Tag</Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="button" onClick={handleApplyNow} disabled={!allValid}>
              Apply Now
            </Button>
            {canSaveForSchool && (
              <Button
                type="button"
                variant="secondary"
                disabled={!allValid}
                isLoading={updateBranding.isPending}
                onClick={() => void handleSaveForSchool()}
              >
                Save for whole school
              </Button>
            )}
            <Button type="button" variant="outline" onClick={handleReset} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Default
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
