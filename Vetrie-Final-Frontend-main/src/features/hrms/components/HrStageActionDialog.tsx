import { useEffect, useState } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea, Checkbox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import {
  HR_ACTION_LABELS,
  OFFER_DECLINE_REASONS,
  type HrCandidate,
  type HrOnboardingTask,
  type HrRequisition,
  type HrStageAction,
} from '../types/requisition'
import { hrRequisitionService } from '../services/hrRequisitionService'

interface Props {
  open: boolean
  action: HrStageAction | null
  requisition: HrRequisition | null
  actorName?: string
  onClose: () => void
  onConfirm: (payload: Record<string, unknown>) => void
  isLoading?: boolean
}

function emptyCandidate(): HrCandidate {
  return {
    id: `cand-${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    source: 'walk_in',
    shortlisted: true,
    documentChecklist: [
      { key: 'resume', label: 'Resume / CV', status: 'pending' },
      { key: 'id_proof', label: 'ID proof', status: 'pending' },
      { key: 'certificates', label: 'Certificates', status: 'pending' },
    ],
  }
}

function defaultOnboardingTasks(joiningDate: string): HrOnboardingTask[] {
  const mk = (title: string, assigneeRole: string): HrOnboardingTask => ({
    id: `task-${Math.random().toString(36).slice(2, 8)}`,
    title,
    assigneeRole,
    dueDate: joiningDate,
    completed: false,
  })
  return [
    mk('Create school email / login', 'it'),
    mk('Issue employee ID card', 'admin'),
    mk('Allocate assets / workstation', 'it'),
    mk('Collect joining documents', 'hr'),
    mk('Induction orientation', 'hr'),
  ]
}

export function HrStageActionDialog({ open, action, requisition, actorName, onClose, onConfirm, isLoading }: Props) {
  const [principalRemarks, setPrincipalRemarks] = useState('')
  const [recruiterName, setRecruiterName] = useState('')
  const [salaryBudget, setSalaryBudget] = useState('')
  const [hiringPriority, setHiringPriority] = useState('medium')
  const [hrNotes, setHrNotes] = useState('')
  const [postingChannel, setPostingChannel] = useState('website')
  const [jobDescription, setJobDescription] = useState('')
  const [closingDate, setClosingDate] = useState('')
  const [candidates, setCandidates] = useState<HrCandidate[]>([emptyCandidate()])
  const [selectedCandidateId, setSelectedCandidateId] = useState('')
  const [selectionRemarks, setSelectionRemarks] = useState('')
  const [offerCtc, setOfferCtc] = useState('')
  const [offerJoiningDate, setOfferJoiningDate] = useState('')
  const [offerNotes, setOfferNotes] = useState('')
  const [offerResponse, setOfferResponse] = useState<'accepted' | 'declined'>('accepted')
  const [offerDeclineReason, setOfferDeclineReason] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [onboardingDate, setOnboardingDate] = useState('')
  const [documentsVerified, setDocumentsVerified] = useState(false)
  const [onboardingChecklist, setOnboardingChecklist] = useState('')
  const [createUserAccount, setCreateUserAccount] = useState(true)
  const [onboardingTasks, setOnboardingTasks] = useState<HrOnboardingTask[]>([])
  const [offerEmailTo, setOfferEmailTo] = useState('')
  const [offerLetterSubject, setOfferLetterSubject] = useState('')
  const [offerLetterBody, setOfferLetterBody] = useState('')
  const [sendOfferEmail, setSendOfferEmail] = useState(true)
  const [letterLoading, setLetterLoading] = useState(false)

  useEffect(() => {
    if (!open || !requisition) return
    setPrincipalRemarks(requisition.principalRemarks ?? '')
    setRecruiterName(requisition.recruiterName ?? actorName ?? '')
    setSalaryBudget(requisition.salaryBudget != null ? String(requisition.salaryBudget) : '')
    setHiringPriority(requisition.hiringPriority ?? 'medium')
    setHrNotes(requisition.hrNotes ?? '')
    setPostingChannel(requisition.postingChannel ?? 'website')
    setJobDescription(requisition.jobDescription || requisition.justification)
    setClosingDate(requisition.closingDate?.slice(0, 10) ?? '')
    setCandidates(
      requisition.candidates?.length
        ? requisition.candidates.map((c) => ({
            ...c,
            documentChecklist: c.documentChecklist?.length
              ? c.documentChecklist.map((d) => ({ ...d }))
              : emptyCandidate().documentChecklist,
          }))
        : [emptyCandidate()],
    )
    setSelectedCandidateId(requisition.selectedCandidateId || requisition.candidates?.[0]?.id || '')
    setSelectionRemarks(requisition.selectionRemarks ?? '')
    setOfferCtc(requisition.offerCtc != null ? String(requisition.offerCtc) : '')
    setOfferJoiningDate(requisition.offerJoiningDate?.slice(0, 10) ?? '')
    setOfferNotes(requisition.offerNotes ?? '')
    setOfferResponse(requisition.offerResponse === 'declined' ? 'declined' : 'accepted')
    setOfferDeclineReason(requisition.offerDeclineReason ?? '')
    const parts = (requisition.selectedCandidateName ?? '').split(' ')
    setFirstName(parts[0] ?? '')
    setLastName(parts.slice(1).join(' '))
    const selected = requisition.candidates?.find((c) => c.id === requisition.selectedCandidateId)
    setEmail(selected?.email ?? '')
    setPhone(selected?.phone ?? '')
    setEmployeeId(requisition.employeeId ?? '')
    setOnboardingDate(requisition.onboardingDate?.slice(0, 10) || requisition.offerJoiningDate?.slice(0, 10) || '')
    setDocumentsVerified(Boolean(requisition.documentsVerified))
    setOnboardingChecklist(requisition.onboardingChecklist ?? '')
    setCreateUserAccount(true)
    const join = requisition.onboardingDate?.slice(0, 10) || requisition.offerJoiningDate?.slice(0, 10) || new Date().toISOString().slice(0, 10)
    setOnboardingTasks(
      requisition.onboardingTasks?.length
        ? requisition.onboardingTasks.map((t) => ({ ...t }))
        : defaultOnboardingTasks(join),
    )
    setOfferEmailTo(requisition.offerEmailTo || selected?.email || '')
    setOfferLetterSubject(requisition.offerLetterSubject ?? '')
    setOfferLetterBody(requisition.offerLetterBody ?? '')
    setSendOfferEmail(true)
  }, [open, requisition, actorName])

  const loadOfferPreview = async () => {
    if (!requisition) return
    setLetterLoading(true)
    try {
      const preview = await hrRequisitionService.previewOfferLetter(requisition.id, {
        ctc: offerCtc,
        joiningDate: offerJoiningDate,
        notes: offerNotes,
        tenantId: requisition.tenantId,
        schoolId: requisition.schoolId,
      })
      setOfferLetterSubject(preview.subject)
      setOfferLetterBody(preview.body)
    } catch {
      /* keep current draft */
    } finally {
      setLetterLoading(false)
    }
  }

  useEffect(() => {
    if (!open || action !== 'release_offer' || !requisition) return
    const current = requisition
    setLetterLoading(true)
    void hrRequisitionService.previewOfferLetter(current.id, {
      ctc: current.offerCtc != null ? String(current.offerCtc) : '',
      joiningDate: current.offerJoiningDate?.slice(0, 10) ?? '',
      notes: current.offerNotes ?? '',
      tenantId: current.tenantId,
      schoolId: current.schoolId,
    })
      .then((preview) => {
        setOfferLetterSubject(preview.subject)
        setOfferLetterBody(preview.body)
      })
      .catch(() => { /* keep current draft */ })
      .finally(() => setLetterLoading(false))
    // Load once when the offer dialog opens; use "Reload template" to refill after CTC/date/notes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, action, requisition?.id])

  if (!action || !requisition) return null

  const responseBlocked =
    action === 'record_offer_response'
    && offerResponse === 'declined'
    && (!offerDeclineReason || (offerDeclineReason === 'Other' && !offerNotes.trim()))

  const updateCandidate = (index: number, patch: Partial<HrCandidate>) => {
    setCandidates((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  const buildPayload = (): Record<string, unknown> => {
    switch (action) {
      case 'principal_approve':
      case 'principal_reject':
      case 'principal_hold':
        return { principalName: actorName, principalRemarks }
      case 'initiate_hiring':
        return { recruiterName, salaryBudget: Number(salaryBudget) || undefined, hiringPriority, hrNotes }
      case 'post_job':
        return { postingChannel, jobDescription, closingDate: closingDate || undefined }
      case 'shortlist_candidates':
        return { candidates }
      case 'record_interviews':
        return { candidates }
      case 'select_candidate':
        return { selectedCandidateId, selectionDecidedBy: actorName, selectionRemarks }
      case 'release_offer':
        return {
          offerCtc: Number(offerCtc),
          offerJoiningDate: offerJoiningDate || undefined,
          offerNotes,
          offerReleasedBy: actorName,
          offerLetterSubject,
          offerLetterBody,
          offerEmailTo,
          sendEmail: sendOfferEmail,
        }
      case 'record_offer_response':
        return {
          offerResponse,
          offerDeclineReason: offerResponse === 'declined' ? offerDeclineReason : undefined,
          offerResponseNotes: offerNotes,
        }
      case 'complete_onboarding':
        return {
          firstName,
          lastName,
          email,
          phone,
          employeeId,
          onboardingDate,
          documentsVerified,
          onboardingChecklist,
          createUserAccount,
          onboardingTasks,
        }
      default:
        return {}
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className={`max-h-[90vh] overflow-y-auto ${action === 'release_offer' ? 'max-w-2xl' : 'max-w-lg'}`}>
        <DialogHeader>
          <DialogTitle>{HR_ACTION_LABELS[action]}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-muted)]">
            {requisition.requisitionNumber} · {requisition.designation} · {requisition.department}
          </p>

          {(action === 'submit_to_principal' || action === 'withdraw') && (
            <p className="text-sm">Confirm this stage action.</p>
          )}

          {(action === 'principal_approve' || action === 'principal_reject' || action === 'principal_hold') && (
            <Textarea label="Principal remarks" value={principalRemarks} onChange={(e) => setPrincipalRemarks(e.target.value)} />
          )}

          {action === 'initiate_hiring' && (
            <>
              <Input label="Recruiter assigned (HR only)" value={recruiterName} onChange={(e) => setRecruiterName(e.target.value)} required />
              <Input label="Salary budget" type="number" value={salaryBudget} onChange={(e) => setSalaryBudget(e.target.value)} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Priority</label>
                <Select value={hiringPriority} onValueChange={setHiringPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea label="HR notes" value={hrNotes} onChange={(e) => setHrNotes(e.target.value)} />
            </>
          )}

          {action === 'post_job' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">Sourcing channel</label>
                <Select value={postingChannel} onValueChange={setPostingChannel}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="website">Website posting</SelectItem>
                    <SelectItem value="walk_in">Walk-in / dial only</SelectItem>
                    <SelectItem value="both">Website + walk-in</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(postingChannel === 'website' || postingChannel === 'both') && (
                <p className="text-xs text-[var(--color-muted)] rounded-lg border border-[var(--color-border)] p-3">
                  This role will appear on the school Website Careers board (same embed system as Student Enquiry).
                  After confirm you get a single-job apply link and the board URL if embed is enabled under Careers Form.
                </p>
              )}
              <Textarea label="Job description" value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} />
              <Input label="Closing date" type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} />
            </>
          )}

          {action === 'shortlist_candidates' && (
            <div className="space-y-3">
              {candidates.map((c, i) => (
                <div key={c.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
                  <Input label="Candidate name" value={c.name} onChange={(e) => updateCandidate(i, { name: e.target.value })} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input label="Phone" value={c.phone ?? ''} onChange={(e) => updateCandidate(i, { phone: e.target.value })} />
                    <Input label="Email" value={c.email ?? ''} onChange={(e) => updateCandidate(i, { email: e.target.value })} />
                  </div>
                  <Select value={c.source ?? 'walk_in'} onValueChange={(v) => updateCandidate(i, { source: v as HrCandidate['source'] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="website">Website</SelectItem>
                      <SelectItem value="walk_in">Walk-in / dial</SelectItem>
                      <SelectItem value="referral">Referral</SelectItem>
                      <SelectItem value="agency">Agency</SelectItem>
                      <SelectItem value="internal">Internal</SelectItem>
                    </SelectContent>
                  </Select>
                  <Textarea label="Screening notes" value={c.screeningNotes ?? ''} onChange={(e) => updateCandidate(i, { screeningNotes: e.target.value })} />
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--color-muted)]">Document checklist</p>
                    {(c.documentChecklist || emptyCandidate().documentChecklist || []).map((doc, di) => (
                      <div key={doc.key} className="flex flex-wrap items-center gap-2">
                        <span className="text-sm w-28 shrink-0">{doc.label}</span>
                        <Select
                          value={doc.status}
                          onValueChange={(v) => {
                            const next = [...(c.documentChecklist || emptyCandidate().documentChecklist || [])]
                            next[di] = { ...next[di], status: v as typeof doc.status }
                            updateCandidate(i, { documentChecklist: next })
                          }}
                        >
                          <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="received">Received</SelectItem>
                            <SelectItem value="verified">Verified</SelectItem>
                            <SelectItem value="rejected">Rejected</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" onClick={() => setCandidates((p) => [...p, emptyCandidate()])}>
                Add candidate
              </Button>
            </div>
          )}

          {action === 'record_interviews' && (
            <div className="space-y-3">
              {candidates.map((c, i) => (
                <div key={c.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
                  <p className="font-medium text-sm">{c.name || 'Candidate'}</p>
                  {(c.documentChecklist || []).length > 0 && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      {(c.documentChecklist || []).map((d) => (
                        <span key={d.key} className="rounded border border-[var(--color-border)] px-2 py-0.5 capitalize">
                          {d.label}: {d.status}
                        </span>
                      ))}
                    </div>
                  )}
                  <Select value={c.interviewType ?? 'hod'} onValueChange={(v) => updateCandidate(i, { interviewType: v as HrCandidate['interviewType'] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="demo_class">Demo class</SelectItem>
                      <SelectItem value="hod">HOD interview</SelectItem>
                      <SelectItem value="demo_and_hod">Demo + HOD</SelectItem>
                      <SelectItem value="hr">HR</SelectItem>
                      <SelectItem value="management">Management</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input label="Interview date" type="date" value={c.interviewDate?.slice(0, 10) ?? ''} onChange={(e) => updateCandidate(i, { interviewDate: e.target.value })} />
                  <Input label="Score (1–10)" type="number" value={c.interviewScore != null ? String(c.interviewScore) : ''} onChange={(e) => updateCandidate(i, { interviewScore: Number(e.target.value) })} />
                  <Textarea label="Notes" value={c.interviewNotes ?? ''} onChange={(e) => updateCandidate(i, { interviewNotes: e.target.value })} />
                </div>
              ))}
            </div>
          )}

          {action === 'select_candidate' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">Final select (HR / Management)</label>
                <Select value={selectedCandidateId} onValueChange={setSelectedCandidateId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {requisition.candidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Textarea label="Selection remarks" value={selectionRemarks} onChange={(e) => setSelectionRemarks(e.target.value)} />
            </>
          )}

          {action === 'release_offer' && (
            <>
              <Input label="Offer CTC / salary" type="number" value={offerCtc} onChange={(e) => setOfferCtc(e.target.value)} required />
              <Input label="Proposed joining date" type="date" value={offerJoiningDate} onChange={(e) => setOfferJoiningDate(e.target.value)} />
              <Textarea label="Offer notes (inserted as {{notes}})" value={offerNotes} onChange={(e) => setOfferNotes(e.target.value)} />
              <Input label="Candidate email" type="email" value={offerEmailTo} onChange={(e) => setOfferEmailTo(e.target.value)} />
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Offer letter</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void loadOfferPreview()} disabled={letterLoading}>
                  {letterLoading ? 'Loading…' : 'Reload template'}
                </Button>
              </div>
              <Input label="Email subject" value={offerLetterSubject} onChange={(e) => setOfferLetterSubject(e.target.value)} />
              <Textarea
                label="Letter body (editable)"
                value={offerLetterBody}
                onChange={(e) => setOfferLetterBody(e.target.value)}
                className="min-h-[220px] font-mono text-sm"
              />
              <Checkbox
                label="Email this letter to the candidate (uses Settings → Email SMTP)"
                checked={sendOfferEmail}
                onCheckedChange={(c) => setSendOfferEmail(!!c)}
              />
              <p className="text-xs text-[var(--color-muted)]">
                The email includes Accept and Reject buttons under the letter. Accept moves the candidate to Onboarding &amp; Joining. Reject asks for a reason and cancels the offer.
              </p>
            </>
          )}

          {action === 'record_offer_response' && (
            <>
              <p className="text-xs text-[var(--color-muted)]">
                Prefer the candidate to use Accept / Reject in the offer email. Use this only if you need to record the response here.
              </p>
              <Select value={offerResponse} onValueChange={(v) => setOfferResponse(v as 'accepted' | 'declined')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="accepted">Accepted — move to Onboarding &amp; Joining</SelectItem>
                  <SelectItem value="declined">Rejected — cancel offer</SelectItem>
                </SelectContent>
              </Select>
              {offerResponse === 'declined' && (
                <Select value={offerDeclineReason || undefined} onValueChange={setOfferDeclineReason}>
                  <SelectTrigger><SelectValue placeholder="Select rejection reason" /></SelectTrigger>
                  <SelectContent>
                    {OFFER_DECLINE_REASONS.map((reason) => (
                      <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Textarea
                label={offerResponse === 'declined' && offerDeclineReason === 'Other' ? 'Please specify' : 'Notes'}
                value={offerNotes}
                onChange={(e) => setOfferNotes(e.target.value)}
              />
            </>
          )}

          {action === 'complete_onboarding' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                <Input label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Employee ID" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="Auto if blank" />
                <Input label="Joining date" type="date" value={onboardingDate} onChange={(e) => setOnboardingDate(e.target.value)} />
              </div>
              <Checkbox label="Documents verified" checked={documentsVerified} onCheckedChange={(c) => setDocumentsVerified(!!c)} />
              <Checkbox
                label="Create user login (staff/teacher role)"
                checked={createUserAccount}
                onCheckedChange={(c) => setCreateUserAccount(!!c)}
              />
              <Textarea label="Onboarding checklist notes" value={onboardingChecklist} onChange={(e) => setOnboardingChecklist(e.target.value)} />

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Onboarding tasks</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setOnboardingTasks((prev) => [
                      ...prev,
                      {
                        id: `task-${Math.random().toString(36).slice(2, 8)}`,
                        title: '',
                        assigneeRole: 'hr',
                        dueDate: onboardingDate || new Date().toISOString().slice(0, 10),
                        completed: false,
                      },
                    ])}
                  >
                    Add task
                  </Button>
                </div>
                {onboardingTasks.map((task, i) => (
                  <div key={task.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2">
                    <Input
                      label="Task"
                      value={task.title}
                      onChange={(e) => setOnboardingTasks((prev) => prev.map((t, idx) => (
                        idx === i ? { ...t, title: e.target.value } : t
                      )))}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        label="Assignee role"
                        value={task.assigneeRole || ''}
                        onChange={(e) => setOnboardingTasks((prev) => prev.map((t, idx) => (
                          idx === i ? { ...t, assigneeRole: e.target.value } : t
                        )))}
                        placeholder="hr / it / admin"
                      />
                      <Input
                        label="Due date"
                        type="date"
                        value={task.dueDate?.slice(0, 10) || ''}
                        onChange={(e) => setOnboardingTasks((prev) => prev.map((t, idx) => (
                          idx === i ? { ...t, dueDate: e.target.value } : t
                        )))}
                      />
                    </div>
                    <Input
                      label="Assignee name"
                      value={task.assigneeName || ''}
                      onChange={(e) => setOnboardingTasks((prev) => prev.map((t, idx) => (
                        idx === i ? { ...t, assigneeName: e.target.value } : t
                      )))}
                    />
                  </div>
                ))}
              </div>

              <p className="text-xs text-[var(--color-muted)]">
                Completing onboarding creates Staff and seeds these tasks onto the induction checklist. Finish them in Staff before completing induction.
              </p>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={isLoading || responseBlocked} onClick={() => onConfirm(buildPayload())}>
            {isLoading ? 'Saving…' : 'Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
