import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarOff,
  Clock,
  ArrowRight,
  PlayCircle,
  Sparkles,
  Check,
  X,
  ClipboardCheck,
} from 'lucide-react'
import { useSubstitutionMutations, useTodaySchedule } from '../hooks/useAcademics'
import { DAY_LABELS, type TimetableSlot } from '../types/timetable'
import { CoverDeclineDialog, CoverDeliveryDialog } from './CoverDeliveryDialog'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui'

interface TodayScheduleCardProps {
  showTimetableLink?: boolean
  className?: string
}

export function TodayScheduleCard({ showTimetableLink = false, className }: TodayScheduleCardProps) {
  const { data, isLoading, isError } = useTodaySchedule()
  const { acknowledge } = useSubstitutionMutations()
  const [deliveryTarget, setDeliveryTarget] = useState<TimetableSlot | null>(null)
  const [declineTarget, setDeclineTarget] = useState<TimetableSlot | null>(null)

  if (isLoading) {
    return (
      <Card className={className}>
        <CardContent className="p-5">
          <Skeleton className="h-24 w-full rounded-xl" />
        </CardContent>
      </Card>
    )
  }

  if (isError || !data) return null

  const isTeacherLike = data.meta?.role !== 'student' && data.meta?.role !== 'parent'

  const renderLessonDetail = (lesson: TimetableSlot) => (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="text-sm font-semibold">{lesson.subject}</p>
        {lesson.isSubstitutionCover && (
          <Badge variant="warning" className="text-[10px]">
            Substitution Cover
          </Badge>
        )}
        {lesson.isSubstituted && (
          <Badge variant="secondary" className="text-[10px]">
            Sub: {lesson.substituteTeacherName}
          </Badge>
        )}
      </div>
      <p className="text-xs text-[var(--color-muted)]">
        {lesson.startTime} – {lesson.endTime}
        {isTeacherLike
          ? ` · Class ${lesson.class}-${lesson.section}`
          : ` · ${lesson.teacherName}`}
        {lesson.room ? ` · ${lesson.room}` : ''}
      </p>
      {lesson.isSubstitutionCover && lesson.absentTeacherName && (
        <p className="text-[11px] text-[var(--color-muted)]">
          Covering for {lesson.absentTeacherName}
        </p>
      )}
    </div>
  )

  return (
    <>
      <Card className={className}>
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--color-secondary)]" />
              Today&apos;s Schedule
              <Badge variant="outline" className="capitalize font-normal">
                {DAY_LABELS[data.dayOfWeek] ?? data.dayOfWeek} · {data.date}
              </Badge>
            </CardTitle>
            {data.meta?.label && (
              <p className="text-xs text-[var(--color-muted)] mt-0.5">{data.meta.label}</p>
            )}
          </div>
          {showTimetableLink && (
            <Button variant="ghost" size="sm" asChild>
              <Link to="/timetable">
                Full Timetable <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {data.isHoliday ? (
            <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 text-sm">
              <CalendarOff className="h-5 w-5 shrink-0 text-[var(--color-warning)]" />
              <div>
                <p className="font-medium">No classes scheduled today</p>
                <p className="text-xs text-[var(--color-muted)]">{data.reason || 'Holiday / Non-working day'}</p>
              </div>
            </div>
          ) : data.lessons.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)] py-2">
              No lessons assigned for today in the active timetable.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-secondary)] flex items-center gap-1.5">
                      <PlayCircle className="h-3.5 w-3.5" /> Current Class
                    </span>
                    {data.currentLesson && (
                      <Badge variant="success" className="text-[10px]">
                        P{data.currentLesson.period}
                      </Badge>
                    )}
                  </div>
                  {data.currentLesson ? (
                    renderLessonDetail(data.currentLesson)
                  ) : (
                    <p className="text-xs text-[var(--color-muted)]">No class running right now.</p>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" /> Next Class
                    </span>
                    {data.nextLesson && (
                      <Badge variant="outline" className="text-[10px]">
                        P{data.nextLesson.period}
                      </Badge>
                    )}
                  </div>
                  {data.nextLesson ? (
                    renderLessonDetail(data.nextLesson)
                  ) : (
                    <p className="text-xs text-[var(--color-muted)]">No upcoming classes remaining today.</p>
                  )}
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {data.lessons.map((lesson) => {
                  const isCurrent = data.currentLesson?.id === lesson.id
                  const isNext = data.nextLesson?.id === lesson.id
                  const subId = lesson.substitutionRequestId
                  return (
                    <div
                      key={lesson.id}
                      className={`min-w-[185px] shrink-0 rounded-xl border p-2.5 text-xs space-y-1.5 ${
                        lesson.isSubstitutionCover
                          ? 'border-[var(--color-warning)]/60 bg-[var(--color-warning)]/5'
                          : isCurrent
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                            : isNext
                              ? 'border-[var(--color-secondary)]/40 bg-[var(--color-card)]'
                              : 'border-[var(--color-border)] bg-[var(--color-card)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-[var(--color-muted)]">P{lesson.period}</span>
                        <span className="text-[10px] text-[var(--color-muted)]">
                          {lesson.startTime}–{lesson.endTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        <p className="font-semibold truncate">{lesson.subject}</p>
                        {lesson.isSubstitutionCover && (
                          <Badge variant="warning" className="text-[9px] px-1.5 py-0">
                            Cover
                          </Badge>
                        )}
                        {lesson.isSubstituted && (
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                            Sub
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--color-muted)] truncate">
                        {isTeacherLike
                          ? `Class ${lesson.class}-${lesson.section}`
                          : lesson.teacherName}
                      </p>
                      {lesson.room && (
                        <p className="text-[10px] text-[var(--color-muted)] truncate">{lesson.room}</p>
                      )}

                      {lesson.isSubstitutionCover && subId && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {lesson.substitutionStatus === 'assigned' && (
                            <>
                              <Button
                                size="sm"
                                className="h-6 px-2 text-[10px]"
                                isLoading={acknowledge.isPending}
                                onClick={() => acknowledge.mutate({ id: subId, action: 'accept' })}
                              >
                                <Check className="h-3 w-3 mr-1" /> Accept
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px]"
                                onClick={() => setDeclineTarget(lesson)}
                              >
                                <X className="h-3 w-3 mr-1" /> Decline
                              </Button>
                            </>
                          )}
                          {lesson.substitutionStatus === 'acknowledged' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-6 px-2 text-[10px] w-full"
                              onClick={() => setDeliveryTarget(lesson)}
                            >
                              <ClipboardCheck className="h-3 w-3 mr-1" /> Log Delivery
                            </Button>
                          )}
                          {lesson.substitutionStatus === 'completed' && (
                            <Badge variant="success" className="text-[9px]">
                              Delivery Logged
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <CoverDeliveryDialog
        open={Boolean(deliveryTarget)}
        onOpenChange={(open) => { if (!open) setDeliveryTarget(null) }}
        substitutionRequestId={deliveryTarget?.substitutionRequestId ?? null}
        subtitle={
          deliveryTarget
            ? `Class ${deliveryTarget.class}-${deliveryTarget.section} · ${deliveryTarget.subject} (P${deliveryTarget.period})`
            : undefined
        }
        initialValues={deliveryTarget?.deliveryRecord ?? undefined}
      />

      <CoverDeclineDialog
        open={Boolean(declineTarget)}
        onOpenChange={(open) => { if (!open) setDeclineTarget(null) }}
        substitutionRequestId={declineTarget?.substitutionRequestId ?? null}
        subtitle={
          declineTarget
            ? `Class ${declineTarget.class}-${declineTarget.section} · ${declineTarget.subject} (P${declineTarget.period})`
            : undefined
        }
      />
    </>
  )
}
