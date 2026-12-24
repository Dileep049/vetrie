import { ClipboardList, GraduationCap, UserPlus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'

export type StudentRegistrationModeChoice = 'enquiry' | 'admission' | 'direct'

interface StudentRegistrationChooserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectMode: (mode: StudentRegistrationModeChoice) => void
}

const CHOICES: Array<{
  mode: StudentRegistrationModeChoice
  title: string
  description: string
  badge: string
  icon: typeof ClipboardList
  accent: string
}> = [
  {
    mode: 'enquiry',
    title: 'Link Existing Enquiry',
    description:
      'Search unconverted admission enquiries, prefill student & parent data, and convert the enquiry once registered.',
    badge: 'From Enquiry',
    icon: ClipboardList,
    accent: 'from-sky-500/15 to-cyan-500/10 text-sky-700 border-sky-200',
  },
  {
    mode: 'admission',
    title: 'Import from Admission',
    description:
      'Import an approved or active admission/application with documents, class allocation, and linked enquiry history.',
    badge: 'From Admission',
    icon: GraduationCap,
    accent: 'from-teal-500/15 to-emerald-500/10 text-teal-700 border-teal-200',
  },
  {
    mode: 'direct',
    title: 'Direct Student Registration',
    description:
      'Register a walk-in or direct student while checking for matching enquiries and automatically recording a linked enquiry.',
    badge: 'Direct Mode',
    icon: UserPlus,
    accent: 'from-indigo-500/15 to-blue-500/10 text-indigo-700 border-indigo-200',
  },
]

export function StudentRegistrationChooserDialog({
  open,
  onOpenChange,
  onSelectMode,
}: StudentRegistrationChooserDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader module="student">
          <DialogTitle>Add Student</DialogTitle>
          <DialogDescription>
            Choose how you would like to register this student.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-2">
          {CHOICES.map((choice) => {
            const Icon = choice.icon
            return (
              <button
                key={choice.mode}
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onSelectMode(choice.mode)
                }}
                className="group flex flex-col justify-between rounded-2xl border border-[#D5E5F1] bg-white p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-br ${choice.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-[#EDF6FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#082B4C]">
                      {choice.badge}
                    </span>
                  </div>
                  <h3 className="font-semibold text-base text-[#082B4C] group-hover:text-teal-700">
                    {choice.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#52677D]">
                    {choice.description}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center text-xs font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
                  Select option &rarr;
                </span>
              </button>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
