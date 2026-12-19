import type { ReactNode } from 'react'

export type ModalModule =
  | 'student'
  | 'class'
  | 'subject'
  | 'exam'
  | 'result'
  | 'staff'
  | 'admission'
  | 'finance'
  | 'timetable'
  | 'calendar'
  | 'attendance'
  | 'hr'
  | 'inventory'
  | 'parent'
  | 'admin'
  | 'school'
  | 'support'
  | 'warning'
  | 'confirm'

export function inferModalModule(titleText: string): ModalModule {
  const t = titleText.toLowerCase()
  if (/delete|remove|reject|reset|revoke|close|drop|withdraw|warning/.test(t)) return 'warning'
  if (/student/.test(t)) return 'student'
  if (/class|grade|section/.test(t)) return 'class'
  if (/subject|homework|assignment|course|curriculum|syllabus/.test(t)) return 'subject'
  if (/exam|test/.test(t)) return 'exam'
  if (/result|grade|mark|score|report/.test(t)) return 'result'
  if (/staff|teacher|employee|cover|substitute|document|lifecycle/.test(t)) return 'staff'
  if (/admission|enquiry|application|campus visit|tour|stage|revert/.test(t)) return 'admission'
  if (/fee|payment|transaction|account|payroll|plan|subscription|invoice/.test(t)) return 'finance'
  if (/timetable|slot|schedule|bell|break/.test(t)) return 'timetable'
  if (/calendar|event|holiday|academic year|term/.test(t)) return 'calendar'
  if (/attendance/.test(t)) return 'attendance'
  if (/leave|job|requisition|offer|hr|interview/.test(t)) return 'hr'
  if (/inventory|stock|item|asset/.test(t)) return 'inventory'
  if (/parent|guardian/.test(t)) return 'parent'
  if (/school|tenant|campus|import|setup/.test(t)) return 'school'
  if (/ticket|support|help|lead/.test(t)) return 'support'
  if (/user|role|permission|password|security/.test(t)) return 'admin'
  return 'confirm'
}

export function extractReactText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractReactText).join(' ')
  if (node && typeof node === 'object' && 'props' in node) {
    return extractReactText((node as { props?: { children?: ReactNode } }).props?.children)
  }
  return ''
}
