export const FAQS = [
  { id: 'faq-1', category: 'Getting Started', question: 'How do I reset my password?', answer: 'Contact your school admin or raise a support ticket.' },
  { id: 'faq-2', category: 'Fees', question: 'How can parents view fee payment history?', answer: 'Navigate to Fee Management after logging in as a parent.' },
  { id: 'faq-3', category: 'Academics', question: 'Where do teachers mark attendance?', answer: 'Go to Attendance, select class/section, and mark each student.' },
  { id: 'faq-4', category: 'Technical', question: 'App not loading on mobile?', answer: 'Clear cache, check connection, or reinstall the PWA.' },
  { id: 'faq-5', category: 'Reports', question: 'How do I export reports?', answer: 'Go to Reports, generate, then click Export.' },
]

export const faqService = {
  list() {
    return FAQS
  },
}
