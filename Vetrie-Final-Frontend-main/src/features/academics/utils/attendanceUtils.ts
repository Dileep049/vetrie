import type { AttendanceHistoryReportResponse, AttendanceRecord } from '../types/attendance'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { APP_NAME } from '@/constants/app'

/** Removes accidental "Class " display prefix while preserving Preschool/Grade labels */
export function formatAttendanceGrade(grade?: string | null): string {
  const raw = String(grade ?? '').trim()
  if (!raw) return ''
  return raw.replace(/^class\s+/i, '').trim()
}

export function computeClientMinutesLate(scheduled?: string, actual?: string): number {
  const sm = /^(\d{1,2}):(\d{2})$/.exec(String(scheduled || '').trim())
  const am = /^(\d{1,2}):(\d{2})$/.exec(String(actual || '').trim())
  if (!sm || !am) return 0
  const sTot = Number(sm[1]) * 60 + Number(sm[2])
  const aTot = Number(am[1]) * 60 + Number(am[2])
  return Math.max(0, aTot - sTot)
}

export const ABSENCE_REASON_DEFAULTS = [
  'Medical / Illness',
  'Medical Appointment',
  'Family Emergency',
  'Personal Leave',
  'Authorized Sports Activity',
  'School Competition',
  'Educational Trip',
  'Cultural Activity',
  'Official School Duty',
  'Transportation Issue',
  'Unauthorized Absence',
  'Other',
] as const

export const LATE_REASON_DEFAULTS = [
  'Traffic Delay',
  'School Bus Delay',
  'Transportation Issue',
  'Medical Appointment',
  'Family Emergency',
  'Overslept',
  'Weather Conditions',
  'Authorized Permission',
  'Other',
] as const

function xmlEscape(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildWorksheet(name: string, rows: Array<Array<string | number>>): string {
  const rowXml = rows
    .map(
      (cols) =>
        `<Row>${cols
          .map((c) => {
            const type = typeof c === 'number' && Number.isFinite(c) ? 'Number' : 'String'
            return `<Cell><Data ss:Type="${type}">${xmlEscape(c)}</Data></Cell>`
          })
          .join('')}</Row>`,
    )
    .join('')
  return `<Worksheet ss:Name="${xmlEscape(name.slice(0, 31))}"><Table>${rowXml}</Table></Worksheet>`
}

function recordReasonText(r: AttendanceRecord): string {
  if (r.reason) return r.reason
  if (r.status === 'absent') {
    return r.absenceReason === 'Other' && r.absenceReasonOther
      ? `Other: ${r.absenceReasonOther}`
      : r.absenceReason || ''
  }
  if (r.status === 'late') {
    return r.lateReason === 'Other' && r.lateReasonOther
      ? `Other: ${r.lateReasonOther}`
      : r.lateReason || ''
  }
  if (r.status === 'excused') return 'Historical Excused Absence'
  return ''
}

function recordStatusLabel(r: AttendanceRecord): string {
  if (r.displayBadge === 'excluded_absence' || r.status === 'excused' || (r.status === 'absent' && r.countInReport === false)) {
    return 'Excluded Absence'
  }
  return r.status.charAt(0).toUpperCase() + r.status.slice(1)
}

export interface ExportSchoolHeader {
  name?: string
  address?: string
  phone?: string
  email?: string
}

/** Downloads an Excel SpreadsheetML (.xls) workbook with Summary, Records, and Student Matrix sheets. */
export function exportAttendanceExcel(
  report: AttendanceHistoryReportResponse,
  filename = 'attendance-report',
  school?: ExportSchoolHeader,
) {
  const { summary, records, matrix, range, view } = report
  const headerName = school?.name?.trim() || APP_NAME
  const contactLine = [school?.address, school?.phone, school?.email].filter(Boolean).join(' | ')
  const summaryRows: Array<Array<string | number>> = [
    [`${headerName} — Attendance Report`],
    ...(contactLine ? [[contactLine]] : []),
    ['View', view.toUpperCase(), 'Range', `${range.startDate} to ${range.endDate}`],
    [],
    ['Metric', 'Value'],
    ['Total Students', summary.totalStudents],
    ['Present', summary.present],
    ['Absent (Counted)', summary.absent],
    ['Late', summary.late],
    ['Excluded Absences', summary.excludedAbsences],
    ['Total Working Days', summary.totalWorkingDays],
    ['Reportable Days', summary.reportableDays],
    ['Attended Days', summary.attendedDays],
    ['Attendance Percentage (%)', summary.attendancePercentage],
  ]

  const recordRows: Array<Array<string | number>> = [
    [
      'Date',
      'Student Name',
      'Grade',
      'Section',
      'Roll No.',
      'Status',
      'Reason',
      'Arrival Time',
      'Minutes Late',
      'Counted in Report',
      'Remarks',
      'Marked By',
      'Updated By',
    ],
    ...records.map((r) => [
      formatDate(r.date),
      r.studentName,
      formatAttendanceGrade(r.class),
      r.section,
      r.rollNumber || '-',
      recordStatusLabel(r),
      recordReasonText(r) || '-',
      r.actualArrivalTime || '-',
      r.minutesLate ?? '-',
      r.countInReport === false || r.status === 'excused' ? 'No (Excluded)' : 'Yes',
      r.remarks || '-',
      r.markedBy || '-',
      r.updatedBy || '-',
    ]),
  ]

  const matrixRows: Array<Array<string | number>> = [
    [
      'Student Name',
      'Grade',
      'Section',
      'Roll No.',
      'Present',
      'Absent (Counted)',
      'Excluded Absences',
      'Late',
      'Reportable Days',
      'Attended Days',
      'Attendance %',
      'Total Minutes Late',
    ],
    ...matrix.map((row) => [
      row.studentName,
      formatAttendanceGrade(row.class),
      row.section,
      row.rollNumber || '-',
      row.present,
      row.absent,
      row.excludedAbsences,
      row.late,
      row.reportableDays,
      row.attendedDays,
      row.percentage,
      row.totalMinutesLate,
    ]),
  ]

  const workbook = [
    '<?xml version="1.0"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    buildWorksheet('Summary', summaryRows),
    buildWorksheet('Attendance Records', recordRows),
    buildWorksheet('Student Summary', matrixRows),
    '</Workbook>',
  ].join('')

  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.xls`
  a.click()
  URL.revokeObjectURL(url)
}

function pdfEscape(str: string): string {
  return str
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

/** Generates a clean valid binary PDF 1.4 attendance report without external runtime dependencies. */
export function exportAttendancePdf(
  report: AttendanceHistoryReportResponse,
  filename = 'attendance-report',
  school?: ExportSchoolHeader,
) {
  const { summary, records, range, view } = report
  const headerName = school?.name?.trim() || APP_NAME
  const contactLine = [school?.address, school?.phone, school?.email].filter(Boolean).join(' | ')
  const lines: string[] = [
    `${headerName} - Attendance Report (${view.toUpperCase()})`,
    ...(contactLine ? [contactLine] : []),
    `Date Range: ${range.startDate} to ${range.endDate}`,
    `Students: ${summary.totalStudents} | Working Days: ${summary.totalWorkingDays} | Attendance: ${summary.attendancePercentage}%`,
    `Present: ${summary.present} | Absent: ${summary.absent} | Late: ${summary.late} | Excluded: ${summary.excludedAbsences}`,
    '----------------------------------------------------------------------------------------------------',
    'Date       | Student              | Grade    | Status           | Reason             | Late(m)',
    '----------------------------------------------------------------------------------------------------',
  ]

  for (const r of records.slice(0, 220)) {
    const line = [
      String(r.date).slice(0, 10).padEnd(10),
      String(r.studentName || '').slice(0, 20).padEnd(20),
      `${formatAttendanceGrade(r.class)}-${r.section}`.slice(0, 8).padEnd(8),
      recordStatusLabel(r).slice(0, 16).padEnd(16),
      (recordReasonText(r) || '-').slice(0, 18).padEnd(18),
      String(r.minutesLate ?? '-').padEnd(6),
    ].join(' | ')
    lines.push(line)
  }

  const linesPerPage = 44
  const pages: string[][] = []
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage))
  }
  if (pages.length === 0) pages.push(['No records'])

  const objects: string[] = []
  const addObj = (body: string) => {
    objects.push(body)
    return objects.length
  }

  const catalogId = addObj('') // 1 placeholder
  const pagesId = addObj('') // 2 placeholder
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>')

  const pageIds: number[] = []
  for (const pageLines of pages) {
    const streamCmds = [
      'BT',
      '/F1 9 Tf',
      '40 755 Td',
      '15 TL',
      ...pageLines.map((ln, idx) => (idx === 0 ? `(${pdfEscape(ln)}) Tj` : `T* (${pdfEscape(ln)}) Tj`)),
      'ET',
    ].join('\n')
    const contentId = addObj(`<< /Length ${streamCmds.length} >>\nstream\n${streamCmds}\nendstream`)
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    pageIds.push(pageId)
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  objects.forEach((obj, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })
  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}
