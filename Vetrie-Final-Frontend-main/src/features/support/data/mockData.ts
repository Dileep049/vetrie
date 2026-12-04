import type { SupportTicket, FaqItem } from '../types'

const TENANT = 'tenant-001'
const SCHOOL = 'school-001'
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString()

export const INITIAL_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Getting Started',
    question: 'How do I reset my password?',
    answer: 'Go to Profile → Security → Change Password. If you are locked out, contact your school admin or use the Help Desk to raise a ticket.',
  },
  {
    id: 'faq-2',
    category: 'Fees',
    question: 'How can parents view fee payment history?',
    answer: 'Parents can log in with their credentials and navigate to Fee Management to view pending dues and payment history.',
  },
  {
    id: 'faq-3',
    category: 'Academics',
    question: 'Where do teachers mark attendance?',
    answer: 'Teachers can mark daily attendance from Attendance → select class/section → mark present/absent/late for each student.',
  },
  {
    id: 'faq-4',
    category: 'Technical',
    question: 'The app is not loading on mobile. What should I do?',
    answer: 'Clear your browser cache, ensure you have a stable internet connection, and try reinstalling the PWA. If the issue persists, raise a support ticket.',
  },
  {
    id: 'faq-5',
    category: 'Reports',
    question: 'How do I export student reports?',
    answer: 'Navigate to Reports, select the report type, click Generate, then use the Export button to download CSV or PDF.',
  },
]

export const INITIAL_TICKETS: SupportTicket[] = [
  {
    id: 'tkt-001',
    tenantId: TENANT,
    schoolId: SCHOOL,
    userId: 'usr-admin',
    userName: 'Admin User',
    userEmail: 'admin@mbw.in',
    subject: 'Unable to export attendance report',
    description: 'When clicking Export on the attendance report, the download fails with a blank file.',
    category: 'technical',
    priority: 'high',
    status: 'in_progress',
    assignedTo: 'Support Team',
    createdAt: daysAgo(2),
    updatedAt: daysAgo(1),
  },
  {
    id: 'tkt-002',
    tenantId: TENANT,
    schoolId: SCHOOL,
    userId: 'usr-teacher',
    userName: 'Dileep Kumar',
    userEmail: 'dileep.kumar@school.edu',
    subject: 'Request: Bulk homework upload',
    description: 'It would be helpful to upload homework for multiple classes at once instead of one at a time.',
    category: 'feature_request',
    priority: 'low',
    status: 'open',
    createdAt: daysAgo(5),
    updatedAt: daysAgo(5),
  },
  {
    id: 'tkt-003',
    tenantId: TENANT,
    schoolId: SCHOOL,
    userId: 'usr-accounts',
    userName: 'Accounts User',
    userEmail: 'accounts@mbw.in',
    subject: 'Fee receipt not generating for UPI payments',
    description: 'UPI payments are recorded but the receipt PDF is not generated automatically.',
    category: 'billing',
    priority: 'medium',
    status: 'resolved',
    assignedTo: 'Support Team',
    resolution: 'Fixed in latest update. Please clear cache and retry.',
    createdAt: daysAgo(10),
    updatedAt: daysAgo(3),
  },
]
