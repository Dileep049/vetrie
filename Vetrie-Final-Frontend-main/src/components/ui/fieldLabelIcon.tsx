import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  Clock,
  FileText,
  GraduationCap,
  Hash,
  IndianRupee,
  Layers,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Tag,
  User,
  UserCheck,
  Users,
} from 'lucide-react'

/** Picks an appropriate crisp teal icon for a form field label. */
export function FieldLabelIcon({ label }: { label?: string }) {
  if (!label) return null
  const l = label.toLowerCase()
  const cls = 'h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]'

  if (/email|smtp/.test(l)) return <Mail className={cls} />
  if (/phone|mobile|contact/.test(l)) return <Phone className={cls} />
  if (/password|pin|secret/.test(l)) return <Lock className={cls} />
  if (/date|dob|birth|year|month|term|session|deadline/.test(l)) return <Calendar className={cls} />
  if (/time|start|end|duration|hour|period|slot/.test(l)) return <Clock className={cls} />
  if (/amount|fee|salary|cost|price|pay|budget|revenue|allowance|deduction/.test(l)) return <IndianRupee className={cls} />
  if (/class|grade|program|degree|school|campus|academic/.test(l)) return <GraduationCap className={cls} />
  if (/section|division|department|category|type|batch|level|group|block/.test(l)) return <Layers className={cls} />
  if (/subject|course|homework|syllabus|book|topic|title/.test(l)) return <BookOpen className={cls} />
  if (/teacher|staff|coordinator|employee|faculty|hod|assigned/.test(l)) return <UserCheck className={cls} />
  if (/student|parent|guardian|applicant|child/.test(l)) return <Users className={cls} />
  if (/mark|score|grade|result|rank|weight|percent/.test(l)) return <Award className={cls} />
  if (/address|city|state|pincode|location|room|stop|route|hostel/.test(l)) return <MapPin className={cls} />
  if (/code|number|no\.|id|roll|admission|aadhaar|ref|quantity|capacity/.test(l)) return <Hash className={cls} />
  if (/role|permission|status|access/.test(l)) return <ShieldCheck className={cls} />
  if (/note|instruction|description|reason|remark|summary|bio|detail|comment|message/.test(l)) return <FileText className={cls} />
  if (/tenant|organization|supplier|vendor|company/.test(l)) return <Building2 className={cls} />
  if (/name|first|last/.test(l)) return <User className={cls} />
  return <Tag className={cls} />
}
