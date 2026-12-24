import { AlertTriangle, Eye, GraduationCap, Link2, ShieldAlert, UserPlus, Users } from 'lucide-react'
import type { DetectFamilyMatchesResponse, PossibleFamilyMatch } from '../types/parent'
import { APP_NAME } from '@/constants/app'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

interface PossibleFamilyMatchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  exactFamily?: DetectFamilyMatchesResponse['exactFamily']
  matches: PossibleFamilyMatch[]
  onViewFamily?: (familyId: string) => void
  onLinkExistingFamily: (parentId: string, familyId?: string) => void
  onCreateSeparateFamily: () => void
  isLoading?: boolean
}

export function PossibleFamilyMatchDialog({
  open,
  onOpenChange,
  exactFamily,
  matches,
  onViewFamily,
  onLinkExistingFamily,
  onCreateSeparateFamily,
  isLoading,
}: PossibleFamilyMatchDialogProps) {
  const topMatch = matches[0]
  const resolvedFamilyId = exactFamily?.familyId || topMatch?.familyId
  const resolvedParentId = exactFamily?.parentId || topMatch?.matchingParentId

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader icon={<Users className="h-5 w-5" />}>
          <DialogTitle>Possible Sibling / Family Match Found</DialogTitle>
          <DialogDescription>
            {exactFamily
              ? 'An existing family already matches this verified parent record. Confirm how you want to link.'
              : 'Existing parent or student records share matching details. Confirm before linking to avoid accidental merges.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Explicit Confirmation Required</p>
              <p className="text-amber-800 mt-0.5">
                {APP_NAME} never merges separate families automatically based only on shared phone numbers or names.
              </p>
            </div>
          </div>

          {exactFamily && (
            <div className="rounded-2xl border border-[#008C95]/40 bg-[#F3FAFD] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs uppercase font-semibold text-[#008C95]">Matched Verified Family</p>
                  <p className="text-sm font-bold text-[#082B4C]">{exactFamily.familyName}</p>
                  <p className="text-xs text-[#52677D]">Parent: {exactFamily.parentName}</p>
                </div>
                <Badge variant="outline" className="font-mono text-xs bg-white">
                  {exactFamily.familyCode}
                </Badge>
              </div>
              {exactFamily.children.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#082B4C]">Existing Children in Family:</p>
                  {exactFamily.children.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg border border-[#D5E6F2] bg-white px-3 py-1.5 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#082B4C]">
                        <GraduationCap className="h-3.5 w-3.5 text-[#008C95]" />
                        {c.firstName} {c.lastName}
                      </span>
                      <span className="text-[#52677D]">
                        Class {c.class}-{c.section} · {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {onViewFamily && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onViewFamily(exactFamily.familyId)}
                >
                  <Eye className="h-3.5 w-3.5 mr-1.5" /> View Family
                </Button>
              )}
            </div>
          )}

          {matches.map((match) => (
            <div
              key={`${match.matchingParentId}-${match.familyId || 'none'}`}
              className="rounded-2xl border border-[#D5E6F2] bg-white p-4 space-y-3 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#082B4C]">
                      {match.matchingParentName}
                    </span>
                    {match.familyCode && (
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {match.familyCode}
                      </Badge>
                    )}
                    <Badge variant={match.matchType === 'verified_contact' ? 'warning' : 'secondary'} className="text-[11px]">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      {match.matchReason}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#52677D] mt-1">
                    Contact: {match.maskedPhone || '—'} · {match.maskedEmail || '—'}
                  </p>
                </div>
                {match.familyId && onViewFamily && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onViewFamily(match.familyId!)}
                  >
                    <Eye className="h-3.5 w-3.5 mr-1" /> View Family
                  </Button>
                )}
              </div>

              {match.children.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#52677D]">Linked Children:</p>
                  <div className="grid gap-1.5">
                    {match.children.map((c) => (
                      <div
                        key={c.studentId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F5FAFD] border border-[#E2EFF7] px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-[#082B4C]">{c.name}</span>
                        <span className="text-[#52677D]">
                          {c.class}-{c.section} · <span className="capitalize">{c.relationship}</span> · {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1 border-t border-[#EDF4FA]">
                <Button
                  type="button"
                  size="sm"
                  disabled={isLoading}
                  onClick={() => onLinkExistingFamily(match.matchingParentId, match.familyId)}
                >
                  <Link2 className="h-3.5 w-3.5 mr-1.5" />
                  Link Existing Family
                </Button>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={isLoading}
            onClick={onCreateSeparateFamily}
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Create Separate Family
          </Button>
          {resolvedParentId && matches.length <= 1 && (
            <div className="flex gap-2">
              {resolvedFamilyId && onViewFamily && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onViewFamily(resolvedFamilyId)}
                >
                  <Eye className="h-3.5 w-3.5 mr-1.5" />
                  View Family
                </Button>
              )}
              <Button
                type="button"
                isLoading={isLoading}
                onClick={() => onLinkExistingFamily(resolvedParentId, resolvedFamilyId)}
              >
                <Link2 className="h-3.5 w-3.5 mr-1.5" />
                Link Existing Family
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
