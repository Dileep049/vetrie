import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { apiGet, apiPatch } from '@/lib/http'
import { Button, Card, CardContent, Input, Switch } from '@/components/ui'

interface ChannelFlags {
  inApp: boolean
  email: boolean
  sms: boolean
}

interface NotificationSettings {
  studentAbsent: ChannelFlags
  lowAttendance: ChannelFlags
  parentLeaveUpdates: ChannelFlags
  facultyReminders: ChannelFlags
  hrLeave: ChannelFlags
  hrExit: ChannelFlags
  hrHiring: ChannelFlags
  lowAttendanceThreshold: number
  facultyReminderHour: number
}

const CHANNEL_KEYS: Array<{ key: keyof NotificationSettings; label: string }> = [
  { key: 'studentAbsent', label: 'Student absent alerts' },
  { key: 'lowAttendance', label: 'Low attendance alerts' },
  { key: 'parentLeaveUpdates', label: 'Parent leave updates' },
  { key: 'facultyReminders', label: 'Faculty reminders' },
  { key: 'hrLeave', label: 'HR leave alerts' },
  { key: 'hrExit', label: 'HR exit alerts' },
  { key: 'hrHiring', label: 'HR hiring / payroll alerts' },
]

export default function NotificationSettingsPage() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const data = await apiGet<NotificationSettings>('/school/notification-settings')
        if (!cancelled) setSettings(data)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load settings')
      }
    })()
    return () => { cancelled = true }
  }, [])

  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      const data = await apiPatch<NotificationSettings>('/school/notification-settings', settings)
      setSettings(data)
      toast.success('Notification settings saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (!settings) return <p className="text-sm text-[var(--color-muted)]">Loading…</p>

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification settings"
        description="Configure in-app and email channels. SMS remains reserved for a future provider."
      />

      <Card>
        <CardContent className="p-4 space-y-4">
          {CHANNEL_KEYS.map(({ key, label }) => {
            const flags = settings[key] as ChannelFlags
            return (
              <div key={key} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
                <p className="text-sm font-medium">{label}</p>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={flags.inApp}
                      onCheckedChange={(checked) => setSettings({
                        ...settings,
                        [key]: { ...flags, inApp: checked, sms: false },
                      })}
                    />
                    In-app
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={flags.email}
                      onCheckedChange={(checked) => setSettings({
                        ...settings,
                        [key]: { ...flags, email: checked, sms: false },
                      })}
                    />
                    Email
                  </label>
                </div>
              </div>
            )
          })}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Low attendance threshold (%)"
              type="number"
              min={1}
              max={100}
              value={settings.lowAttendanceThreshold}
              onChange={(e) => setSettings({
                ...settings,
                lowAttendanceThreshold: Number(e.target.value) || 75,
              })}
            />
            <Input
              label="Faculty reminder hour (0–23)"
              type="number"
              min={0}
              max={23}
              value={settings.facultyReminderHour}
              onChange={(e) => setSettings({
                ...settings,
                facultyReminderHour: Number(e.target.value) || 10,
              })}
            />
          </div>

          <div className="flex justify-end">
            <Button onClick={save} isLoading={saving}>Save settings</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
