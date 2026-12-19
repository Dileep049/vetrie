
/**
 * Builds the Vetrie school-setup workbook.
 * Run: node templates/generate-school-setup-template.mjs
 * ExcelJS is loaded from %TEMP%/vetrie-xlsx (installed separately).
 */
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(path.join(os.tmpdir(), 'vetrie-xlsx', 'package.json'))
const ExcelJS = require('exceljs')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, 'Vetrie-School-Setup-Template.xlsx')

const DATA = 3
const LAST = 400
const YEAR = '2026-27'

const NAVY = 'FF1F4E79'
const TEAL = 'FF0F6E6B'
const CREAM = 'FFFFF8EB'
const AMBER = 'FFFFF4D6'
const SLATE = 'FFF4F7FA'
const LINE = 'FFD0D7DE'
const GREEN = 'FFE5F6EE'
const ROSE = 'FFFDECEC'
const WHITE = 'FFFFFFFF'
const INK = 'FF1C2833'
const MUTED = 'FF5C6B7A'

const font = (size, extra = {}) => ({ name: 'Calibri', size, color: { argb: INK }, ...extra })
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const border = {
  top: { style: 'thin', color: { argb: LINE } },
  left: { style: 'thin', color: { argb: LINE } },
  bottom: { style: 'thin', color: { argb: LINE } },
  right: { style: 'thin', color: { argb: LINE } },
}

function colLetter(n) {
  let s = ''
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

function sectionName(grade, index) {
  const letter = index === 0 ? 'A' : 'B'
  if (grade === 'Pre-K') return `Pre-K ${letter}`
  if (/^K\d$/.test(grade)) return `${grade}${letter}`
  const num = grade.match(/(\d+)/)
  return `${num[1]}${letter}`
}

const ladder = [
  { code: 'PP', grades: ['Pre-K', 'K1', 'K2'], seats: 24, gradeCap: 48, block: 'Block A', building: 'Wing 1' },
  { code: 'PY', grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'], seats: 32, gradeCap: 64, block: 'Primary Block', building: 'Main' },
  { code: 'MS', grades: ['Grade 6', 'Grade 7', 'Grade 8'], seats: 32, gradeCap: 64, block: 'Middle Block', building: 'Main' },
  { code: 'SS', grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'], seats: 32, gradeCap: 64, block: 'Senior Block', building: 'Main' },
]

function floorFor(division, grade) {
  const n = Number((grade.match(/(\d+)/) || [])[1] || 0)
  if (division === 'PP') return 'Ground floor'
  if (division === 'PY') return n <= 3 ? 'Ground floor' : '1st floor'
  if (division === 'MS') return n <= 7 ? 'Ground floor' : '1st floor'
  return n <= 10 ? 'Ground floor' : '1st floor'
}

const roomSeq = {}
function roomNo(block, floor) {
  const key = `${block}|${floor}`
  roomSeq[key] = (roomSeq[key] || 0) + 1
  const prefix = { 'Block A': 'A', 'Primary Block': 'P', 'Middle Block': 'M', 'Senior Block': 'S' }[block]
  const base = floor === 'Ground floor' ? 100 : 200
  return `${prefix}-${base + roomSeq[key]}`
}

const gradesFor = (code) => ladder.find((d) => d.code === code).grades.join(', ')

const staff = [
  ['EMP001', 'Ananya', 'Rao', 'ananya.rao@greenwood.edu', '9845000001', 'Leadership', 'Principal', 'Non-academic', '2012-06-01', 'M.Ed.', 'Active', '12 Lake Road', 'Bengaluru', 'Karnataka', ''],
  ['EMP002', 'Vikram', 'Shah', 'vikram.shah@greenwood.edu', '9845000002', 'Leadership', 'Vice Principal', 'Non-academic', '2014-06-01', 'M.A.', 'Active', '18 Palm Avenue', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP003', 'Meera', 'Iyer', 'meera.iyer@greenwood.edu', '9845000003', 'Pre-Primary', 'Head of Section', 'Academic', '2015-06-01', 'B.Ed.', 'Active', '4 Orchard Lane', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP004', 'Rohan', 'Kapoor', 'rohan.kapoor@greenwood.edu', '9845000004', 'Leadership', 'Academic Coordinator', 'Non-academic', '2016-06-01', 'M.Ed.', 'Active', '9 Cedar Street', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP005', 'Leela', 'Nair', 'leela.nair@greenwood.edu', '9845000005', 'English', 'Head of Department', 'Academic', '2013-06-01', 'M.A. English', 'Active', '21 Hill Road', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP006', 'Arjun', 'Menon', 'arjun.menon@greenwood.edu', '9845000006', 'Mathematics', 'Head of Department', 'Academic', '2011-06-01', 'M.Sc.', 'Active', '7 River View', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP007', 'Sara', 'Joseph', 'sara.joseph@greenwood.edu', '9845000007', 'Primary', 'Class Teacher', 'Academic', '2018-06-01', 'B.Ed.', 'Active', '15 Church Street', 'Bengaluru', 'Karnataka', 'EMP003'],
  ['EMP008', 'Kabir', 'Das', 'kabir.das@greenwood.edu', '9845000008', 'Middle School', 'Class Teacher', 'Academic', '2019-06-01', 'B.Ed.', 'Active', '2 Park Lane', 'Bengaluru', 'Karnataka', 'EMP004'],
  ['EMP009', 'Nina', 'Paul', 'nina.paul@greenwood.edu', '9845000009', 'Sciences', 'Head of Department', 'Academic', '2010-06-01', 'M.Sc. Physics', 'Active', '30 Lake Drive', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP010', 'Dev', 'Krishnan', 'dev.krishnan@greenwood.edu', '9845000010', 'Sciences', 'Lab Assistant', 'Non-academic', '2020-06-01', 'B.Sc.', 'Active', '8 Station Road', 'Bengaluru', 'Karnataka', 'EMP009'],
  ['EMP011', 'Hassan', 'Qureshi', 'hassan.qureshi@greenwood.edu', '9845000011', 'Humanities', 'Head of Department', 'Academic', '2012-06-01', 'M.A. History', 'Active', '19 Mosque Road', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP012', 'Priya', 'Menon', 'priya.menon@greenwood.edu', '9845000012', 'Languages', 'Head of Department', 'Academic', '2017-06-01', 'M.A. Hindi', 'Active', '6 Temple Street', 'Bengaluru', 'Karnataka', 'EMP001'],
  ['EMP013', 'John', "D'Souza", 'john.dsouza@greenwood.edu', '9845000013', 'Arts & PE', 'Physical Education Teacher', 'Academic', '2016-06-01', 'B.P.Ed.', 'Active', '11 Sports Layout', 'Bengaluru', 'Karnataka', 'EMP001'],
]

const staffKeys = ['employeeId', 'firstName', 'lastName', 'email', 'phone', 'department', 'designation', 'category', 'joiningDate', 'qualification', 'status', 'address', 'city', 'state', 'managerId']

function date(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const schoolFields = [
  ['Identity', 'School name', 'Greenwood International School', 'Required', 'The name parents and staff see. This is also the name used in the setup wizard.'],
  ['Identity', 'School code', 'GWI', 'Required', 'Short unique code for this school. Letters and numbers, no spaces.'],
  ['Identity', 'Organisation name', 'Greenwood Education Trust', 'Optional', 'The trust or group this school belongs to. A platform admin selects that organisation in Vetrie.'],
  ['Identity', 'Board', 'CBSE', 'Optional', 'Main board printed on the school record. A school can still offer more than one syllabus; those are listed on each division.'],
  ['Identity', 'Established year', 1998, 'Optional', 'Four-digit year the school opened.'],
  ['Identity', 'Status', 'Active', 'Required', 'Active, Pending, Inactive, or Suspended.'],
  ['Contact', 'Email', 'office@greenwood.edu', 'Required', 'Main office email.'],
  ['Contact', 'Phone', '08041234567', 'Required', 'Digits, including the area code. Store it as text so a leading zero is kept.'],
  ['Contact', 'Address', '48 Lakeview Road, Whitefield', 'Required', 'Street address.'],
  ['Contact', 'City', 'Bengaluru', 'Required', ''],
  ['Contact', 'State', 'Karnataka', 'Required', ''],
  ['Contact', 'Country', 'India', 'Required', ''],
  ['Contact', 'Pincode', '560066', 'Required', 'At least 4 characters. Keep this as text.'],
  ['Leadership', 'Principal name', 'Dr Ananya Rao', 'Required', 'Name stored on the school record. It should match the principal on the Staff sheet.'],
  ['Leadership', 'Principal employee id', 'EMP001', 'Required', 'Must match an Employee id on the Staff sheet. The setup wizard assigns this person as principal.'],
  ['Leadership', 'Vice principal employee id', 'EMP002', 'Optional', 'Leave blank if there is no vice principal. Must match Staff when filled.'],
  ['Leadership', 'Head of Pre-Primary and Primary employee id', 'EMP003', 'Optional', 'Used when the school has a Pre-Primary or Primary division.'],
  ['Leadership', 'Head of Pre-Primary and Primary title', 'Head of Pre-Primary', 'Optional', 'Vice Principal or Head of Pre-Primary, or your own title.'],
  ['Leadership', 'Coordinator for Middle and Senior employee id', 'EMP004', 'Optional', 'Used when the school has a Middle School or Senior School division.'],
  ['Branding', 'App display name', 'Greenwood', 'Optional', 'Short name shown in the app header. Leave blank to use the school name.'],
  ['Branding', 'Primary colour', '#1F4E79', 'Optional', 'Buttons and highlights. Six-digit hex, such as #1F4E79.'],
  ['Branding', 'Secondary colour', '#0F6E6B', 'Optional', 'Accents and badges. Six-digit hex.'],
  ['Branding', 'Tertiary colour', '#0F172A', 'Optional', 'Sidebar and dark surfaces. Six-digit hex.'],
  ['Branding', 'Logo file name', 'greenwood-logo.png', 'Optional', 'File name only. Upload the image in Vetrie. Maximum size 2 MB.'],
  ['Branding', 'Favicon file name', 'greenwood-favicon.png', 'Optional', 'File name only. Upload the image in Vetrie. Maximum size 2 MB.'],
]

const lists = {
  YesNo: ['Yes', 'No'],
  SchoolStatus: ['Active', 'Pending', 'Inactive', 'Suspended'],
  YearStatus: ['Draft', 'Active', 'Closed'],
  Board: ['CBSE', 'ICSE', 'IGCSE', 'IB', 'State Board', 'National', 'Other'],
  Syllabus: ['CBSE', 'ICSE', 'IGCSE', 'IBDP', 'National'],
  HeadTitle: ['Vice Principal', 'Head of Pre-Primary'],
  DivisionKind: ['Pre-Primary', 'Primary', 'Middle School', 'Senior School'],
  SeniorSpan: ['Up to Grade 10', 'Up to Grade 12'],
  CapacityMode: ['Fixed', 'Dynamic'],
  GradeStatus: ['Active', 'Archived'],
  RoomKind: ['Classroom', 'Lab', 'Library', 'Art', 'Music & Dance', 'Craft', 'ICT', 'Sports', 'Other'],
  StaffCategory: ['Academic', 'Non-academic'],
  StaffStatus: ['Active', 'On leave', 'Resigned', 'Terminated'],
  Designation: ['Head of Section', 'Coordinator', 'Supervisor', 'Admin Officer'],
}

function listValidation(name, strict) {
  return {
    type: 'list',
    allowBlank: true,
    formulae: [`=${name}`],
    showErrorMessage: true,
    errorStyle: strict ? 'stop' : 'warning',
    errorTitle: strict ? 'Choose from the list' : 'Not in the suggested list',
    error: strict
      ? 'Choose one of the values in the dropdown. Those are the values Vetrie accepts.'
      : 'The dropdown lists the usual choices. You can keep a value you typed if this school uses different wording.',
    showInputMessage: true,
    promptTitle: 'Choices',
    prompt: strict ? 'Choose a value.' : 'Choose a suggested value, or type your own.',
  }
}

function applyTable(wb, spec) {
  const ws = wb.addWorksheet(spec.name, {
    views: [{ state: 'frozen', ySplit: 2, activeCell: 'A3' }],
    properties: { tabColor: { argb: spec.color }, defaultRowHeight: 18 },
  })
  const columns = [
    ...spec.columns,
    { header: 'Sample row', key: 'sampleRow', width: 14, list: 'YesNo', strict: false, hint: 'Yes means this row is part of the Greenwood sample. Delete it, or replace it and clear this cell, when you enter the real school.' },
  ]
  const lastCol = colLetter(columns.length)

  ws.mergeCells(`A1:${lastCol}1`)
  const banner = ws.getCell('A1')
  banner.value = spec.banner
  banner.font = font(11, { italic: true, color: { argb: 'FF243140' } })
  banner.alignment = { vertical: 'middle', wrapText: true }
  banner.fill = fill(SLATE)
  ws.getRow(1).height = 36

  columns.forEach((col, i) => {
    const cell = ws.getRow(2).getCell(i + 1)
    cell.value = col.required ? `${col.header} *` : col.header
    cell.font = font(11, { bold: true, color: { argb: WHITE } })
    cell.fill = fill(spec.color)
    cell.alignment = { vertical: 'middle', wrapText: true }
    cell.border = border
    if (col.hint) cell.note = col.hint
    const column = ws.getColumn(i + 1)
    column.width = col.width || Math.min(42, Math.max(14, col.header.length + 4))
    if (col.type === 'text' || col.type === 'time') column.numFmt = '@'
    if (col.type === 'date') column.numFmt = 'yyyy-mm-dd'
    if (col.type === 'number') column.numFmt = '0'
  })
  ws.getRow(2).height = 30

  const writeRow = (rowNumber, values, sample) => {
    const row = ws.getRow(rowNumber)
    columns.forEach((col, i) => {
      const cell = row.getCell(i + 1)
      let value = values[col.key]
      if (col.key === 'sampleRow') value = sample ? 'Yes' : values.sampleRow ?? null
      if (value === undefined || value === '') value = null
      if (col.type === 'date' && typeof value === 'string') value = date(value)
      cell.value = value
      cell.font = font(11, sample ? { color: { argb: 'FF6B5420' } } : {})
      cell.border = border
      cell.alignment = { vertical: 'middle', wrapText: col.wrap || false }
      if (sample) cell.fill = fill(AMBER)
      if (col.list) cell.dataValidation = listValidation(col.list, col.strict !== false)
    })
    row.height = 20
  }

  spec.rows.forEach((values, i) => writeRow(DATA + i, values, true))
  for (let r = DATA + spec.rows.length; r < DATA + spec.rows.length + spec.blank; r += 1) {
    writeRow(r, {}, false)
  }

  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: columns.length } }
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  ws.headerFooter.oddFooter = '&LVetrie school setup&CReplace the amber sample&RPage &P'
  ws.pageSetup.horizontalCentered = true

  const map = {}
  columns.forEach((col, i) => { map[col.key] = colLetter(i + 1) })
  return map
}

function rng(sheet, col) {
  return `'${sheet}'!$${col}$${DATA}:$${col}$${LAST}`
}

const schoolRows = {}
schoolFields.forEach((field, i) => { schoolRows[field[1]] = 6 + i })
const schoolCell = (label) => `School!$C$${schoolRows[label]}`

function filled(label) {
  return `TRIM(${schoolCell(label)}&"")<>""`
}
function staffHas(label) {
  return `COUNTIF(${rng('Staff', 'A')},${schoolCell(label)})>0`
}

async function main() {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Vetrie'
  wb.created = new Date()
  wb.title = 'Vetrie school setup template'
  wb.subject = 'Fields required to set up a school in Vetrie'
  wb.views = [{ activeTab: 0, firstSheet: 0, visibility: 'visible' }]

  const start = wb.addWorksheet('Start here', {
    views: [{ showGridLines: false, activeCell: 'A1' }],
    properties: { tabColor: { argb: NAVY }, defaultRowHeight: 18 },
  })

  const yearRows = [{ yearLabel: YEAR, status: 'Active', isCurrent: 'Yes', mon: 'No', tue: 'No', wed: 'No', thu: 'No', fri: 'No', sat: 'Yes', sun: 'Yes' }]
  const termRows = [
    [YEAR, 'Term 1', '2026-06-01', '2026-09-30'],
    [YEAR, 'Term 2', '2026-10-12', '2026-12-18'],
    [YEAR, 'Term 3', '2027-01-04', '2027-03-31'],
  ].map(([yearLabel, name, startDate, endDate]) => ({ yearLabel, name, startDate, endDate }))
  const holidayRows = [
    [YEAR, '2026-08-15', 'Independence Day'],
    [YEAR, '2026-10-02', 'Gandhi Jayanti'],
    [YEAR, '2026-11-01', 'Karnataka Rajyotsava'],
    [YEAR, '2026-12-25', 'Christmas'],
  ].map(([yearLabel, holidayDate, name]) => ({ yearLabel, holidayDate, name }))

  const divisionRows = [
    ['PP', 'Pre-Primary', 'Pre-Primary', 'CBSE', '', 1],
    ['PY', 'Primary', 'Primary', 'CBSE', '', 2],
    ['MS', 'Middle School', 'Middle School', 'CBSE', '', 3],
    ['SS', 'Senior School', 'Senior School', 'CBSE', 'Up to Grade 12', 4],
  ].map(([code, kind, name, syllabuses, seniorSpan, order]) => ({ code, kind, name, syllabuses, seniorSpan, order }))

  const leadRows = [
    ['PP', 'EMP003', 'Head of Section'],
    ['PY', 'EMP003', 'Head of Section'],
    ['MS', 'EMP004', 'Coordinator'],
    ['SS', 'EMP004', 'Coordinator'],
  ].map(([code, employeeId, designation]) => ({ code, employeeId, designation }))

  const gradeRows = []
  const sectionRows = []
  const roomRows = []
  const coordinator = { PP: 'EMP003', PY: 'EMP007', MS: 'EMP004', SS: 'EMP004' }
  const classTeacher = { PP: 'EMP003', PY: 'EMP007', MS: 'EMP008', SS: 'EMP009' }
  ladder.forEach((division) => {
    division.grades.forEach((grade, index) => {
      gradeRows.push({
        code: division.code,
        grade,
        yearLabel: YEAR,
        capacityMode: 'Fixed',
        capacity: division.gradeCap,
        coordinatorId: index === 0 ? coordinator[division.code] : '',
        order: index + 1,
        status: 'Active',
      })
      ;[0, 1].forEach((sectionIndex) => {
        const name = sectionName(grade, sectionIndex)
        sectionRows.push({
          code: division.code,
          grade,
          section: name,
          capacityMode: 'Fixed',
          seats: division.seats,
          teachers: sectionIndex === 0 ? classTeacher[division.code] : '',
        })
        const floor = floorFor(division.code, grade)
        roomRows.push({
          number: roomNo(division.block, floor),
          name: `${grade} ${name}`,
          kind: 'Classroom',
          special: 'No',
          block: division.block,
          building: division.building,
          floor,
          code: division.code,
          grade,
          section: name,
          seats: division.seats,
        })
      })
    })
  })
  ;[
    ['S-LAB1', 'Science Lab', 'Lab', 'Senior Block', 'Lab Wing', '1st floor', 30],
    ['S-LAB2', 'Chemistry Lab', 'Lab', 'Senior Block', 'Lab Wing', '1st floor', 30],
    ['S-ICT', 'ICT Lab', 'ICT', 'Senior Block', 'Main', '1st floor', 32],
    ['P-ART', 'Art Room', 'Art', 'Primary Block', 'Main', '1st floor', 30],
    ['C-LIB', 'Library', 'Library', 'Activity Block', 'Commons', 'Ground floor', 80],
    ['C-MUS', 'Music and Dance Room', 'Music & Dance', 'Activity Block', 'Commons', 'Ground floor', 40],
    ['C-SPT', 'Sports Hall', 'Sports', 'Activity Block', 'Commons', 'Ground floor', 200],
  ].forEach(([number, name, kind, block, building, floor, seats]) => {
    roomRows.push({ number, name, kind, special: 'Yes', block, building, floor, code: '', grade: '', section: '', seats })
  })

  const campusRows = [
    ['Block A', 'PP', 'Wing 1', 'Ground floor', 0],
    ['Block A', 'PP', 'Wing 1', '1st floor', 1],
    ['Primary Block', 'PY', 'Main', 'Ground floor', 0],
    ['Primary Block', 'PY', 'Main', '1st floor', 1],
    ['Middle Block', 'MS', 'Main', 'Ground floor', 0],
    ['Middle Block', 'MS', 'Main', '1st floor', 1],
    ['Senior Block', 'SS', 'Main', 'Ground floor', 0],
    ['Senior Block', 'SS', 'Main', '1st floor', 1],
    ['Senior Block', 'SS', 'Lab Wing', '1st floor', 1],
    ['Activity Block', 'School-wide', 'Commons', 'Ground floor', 0],
  ].map(([block, code, building, floor, level]) => ({ block, code, building, floor, level }))

  const departmentRows = [
    ['Pre-Primary', 'EMP003'],
    ['English', 'EMP005'],
    ['Mathematics', 'EMP006'],
    ['Sciences', 'EMP009'],
    ['Languages', 'EMP012'],
    ['Humanities', 'EMP011'],
    ['Arts & PE', 'EMP013'],
  ].map(([name, hodId]) => ({ name, hodId, active: 'Yes' }))

  const subjectDefs = [
    ['PP-ENG', 'English', 'PP', 'Pre-Primary', 5, 'EMP003'],
    ['PP-NUM', 'Numeracy', 'PP', 'Mathematics', 5, 'EMP003'],
    ['PP-EVS', 'Environmental Studies', 'PP', 'Sciences', 3, 'EMP003'],
    ['PP-RHY', 'Rhymes and Movement', 'PP', 'Arts & PE', 3, 'EMP013'],
    ['PY-ENG', 'English Language', 'PY', 'English', 5, 'EMP005'],
    ['PY-MTH', 'Mathematics', 'PY', 'Mathematics', 6, 'EMP006'],
    ['PY-EVS', 'Environmental Studies', 'PY', 'Sciences', 4, 'EMP009'],
    ['PY-HIN', 'Hindi', 'PY', 'Languages', 4, 'EMP012'],
    ['PY-ART', 'Visual Arts', 'PY', 'Arts & PE', 2, 'EMP013'],
    ['PY-PE', 'Physical Education', 'PY', 'Arts & PE', 2, 'EMP013'],
    ['MS-ENG', 'English Language', 'MS', 'English', 5, 'EMP005'],
    ['MS-MTH', 'Mathematics', 'MS', 'Mathematics', 6, 'EMP006'],
    ['MS-SCI', 'Science', 'MS', 'Sciences', 5, 'EMP009'],
    ['MS-SST', 'Social Studies', 'MS', 'Humanities', 4, 'EMP011'],
    ['MS-HIN', 'Hindi', 'MS', 'Languages', 3, 'EMP012'],
    ['MS-ICT', 'Computer Studies', 'MS', 'Sciences', 2, 'EMP009'],
    ['MS-PE', 'Physical Education', 'MS', 'Arts & PE', 2, 'EMP013'],
    ['SS-ENG', 'English Language', 'SS', 'English', 5, 'EMP005'],
    ['SS-MTH', 'Mathematics', 'SS', 'Mathematics', 6, 'EMP006'],
    ['SS-PHY', 'Physics', 'SS', 'Sciences', 4, 'EMP009'],
    ['SS-CHE', 'Chemistry', 'SS', 'Sciences', 4, 'EMP009'],
    ['SS-BIO', 'Biology', 'SS', 'Sciences', 3, 'EMP009'],
    ['SS-HIS', 'History', 'SS', 'Humanities', 3, 'EMP011'],
    ['SS-GEO', 'Geography', 'SS', 'Humanities', 3, 'EMP011'],
    ['SS-PE', 'Physical Education', 'SS', 'Arts & PE', 2, 'EMP013'],
  ]
  const subjectRows = subjectDefs.map(([code, name, division, department, lessons, leadId]) => ({
    code, name, division, department, syllabus: 'CBSE', lessons, leadId, grades: gradesFor(division),
  }))
  const workloadRows = subjectRows.map((s) => ({ code: s.code, teacherId: s.leadId, hours: s.lessons }))
  const paperRows = ['SS-PHY', 'SS-CHE', 'SS-BIO'].flatMap((code) => [
    { code, paperCode: 'P1', paperName: 'Theory', grades: 'Grade 11, Grade 12' },
    { code, paperCode: 'P2', paperName: 'Practical', grades: 'Grade 11, Grade 12' },
  ])

  const bellRows = [
    { yearLabel: YEAR, code: 'School-wide', name: 'Default day', dayStart: '08:00', dayEnd: '14:20', lessons: 8, minutes: 40, assembly: 'Assembly', assemblyMinutes: 15 },
    { yearLabel: YEAR, code: 'PP', name: 'Pre-Primary day', dayStart: '08:30', dayEnd: '12:30', lessons: 6, minutes: 30, assembly: 'Circle time', assemblyMinutes: 15 },
  ]
  const breakRows = [
    { yearLabel: YEAR, code: 'School-wide', schedule: 'Default day', name: 'Morning break', start: '10:20', end: '10:35' },
    { yearLabel: YEAR, code: 'School-wide', schedule: 'Default day', name: 'Lunch', start: '12:20', end: '12:50' },
    { yearLabel: YEAR, code: 'PP', schedule: 'Pre-Primary day', name: 'Snack', start: '10:30', end: '10:45' },
    { yearLabel: YEAR, code: 'PP', schedule: 'Pre-Primary day', name: 'Lunch', start: '12:00', end: '12:30' },
  ]

  const blank = 25
  const tableSpecs = []

  // Sheets are created after Start here, in fill order. Maps are filled as we go.
  const maps = {}

  // Placeholder so Start here can be first. Data sheets follow immediately.
  // The Start here content is written at the end of this function, before save,
  // but the worksheet was already added, so it stays first.

  const add = (spec) => {
    maps[spec.name] = applyTable(wb, { blank, ...spec })
    tableSpecs.push(spec)
  }

  add({
    name: 'Staff',
    color: 'FF315F8A',
    banner: 'People who can be assigned as principal, heads, class teachers, HODs, and subject teachers. Add staff before the setup wizard, because those steps pick from this list. Amber rows are the Greenwood sample.',
    columns: [
      { header: 'Employee id', key: 'employeeId', required: true, type: 'text', width: 16, hint: 'Your own staff code. Every other sheet refers to people by this id.' },
      { header: 'First name', key: 'firstName', required: true, width: 16 },
      { header: 'Last name', key: 'lastName', required: true, width: 16 },
      { header: 'Email', key: 'email', required: true, width: 36 },
      { header: 'Phone', key: 'phone', required: true, type: 'text', width: 16 },
      { header: 'Department', key: 'department', required: true, width: 18, hint: 'For teachers, use a department name from the Departments sheet. Leadership and admin staff can use their own department name.' },
      { header: 'Designation', key: 'designation', required: true, width: 28 },
      { header: 'Category', key: 'category', required: true, list: 'StaffCategory', width: 16 },
      { header: 'Joining date', key: 'joiningDate', required: true, type: 'date', width: 16 },
      { header: 'Qualification', key: 'qualification', width: 20 },
      { header: 'Status', key: 'status', required: true, list: 'StaffStatus', width: 14 },
      { header: 'Address', key: 'address', required: true, width: 24 },
      { header: 'City', key: 'city', required: true, width: 16 },
      { header: 'State', key: 'state', required: true, width: 16 },
      { header: 'Reporting manager employee id', key: 'managerId', type: 'text', width: 32, hint: 'Employee id of the manager. Leave blank for the principal.' },
    ],
    rows: staff.map((values) => Object.fromEntries(staffKeys.map((key, i) => [key, key === 'joiningDate' ? values[i] : values[i]]))),
  })

  add({
    name: 'Academic year',
    color: TEAL,
    banner: 'One row per academic year. Mark exactly one row as the current year. Yes in a day column means the school is closed that day. Monday is the first day, matching Vetrie. Amber rows are the sample.',
    columns: [
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18, hint: 'Use the same label on Terms, Holidays, Grades, and Bell schedule. Example: 2026-27.' },
      { header: 'Status', key: 'status', required: true, list: 'YearStatus', width: 14 },
      { header: 'Current year', key: 'isCurrent', required: true, list: 'YesNo', width: 16, hint: 'Yes on exactly one year. Saving a current year in Vetrie clears the flag on the others.' },
      { header: 'Monday closed', key: 'mon', required: true, list: 'YesNo', width: 16 },
      { header: 'Tuesday closed', key: 'tue', required: true, list: 'YesNo', width: 16 },
      { header: 'Wednesday closed', key: 'wed', required: true, list: 'YesNo', width: 18 },
      { header: 'Thursday closed', key: 'thu', required: true, list: 'YesNo', width: 16 },
      { header: 'Friday closed', key: 'fri', required: true, list: 'YesNo', width: 16 },
      { header: 'Saturday closed', key: 'sat', required: true, list: 'YesNo', width: 18 },
      { header: 'Sunday closed', key: 'sun', required: true, list: 'YesNo', width: 16 },
    ],
    rows: yearRows,
  })

  add({
    name: 'Terms',
    color: TEAL,
    banner: 'Terms belong to an academic year. The year start and end in Vetrie are taken from the earliest term start and the latest term end. Amber rows are the sample.',
    columns: [
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18 },
      { header: 'Term name', key: 'name', required: true, width: 16 },
      { header: 'Start date', key: 'startDate', required: true, type: 'date', width: 16 },
      { header: 'End date', key: 'endDate', required: true, type: 'date', width: 16 },
    ],
    rows: termRows,
  })

  add({
    name: 'Holidays',
    color: TEAL,
    banner: 'One row per holiday date. A holiday sits inside an academic year. Amber rows are the sample.',
    columns: [
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18 },
      { header: 'Date', key: 'holidayDate', required: true, type: 'date', width: 16 },
      { header: 'Holiday name', key: 'name', required: true, width: 28 },
    ],
    rows: holidayRows,
  })

  add({
    name: 'Divisions',
    color: 'FF3D6B4F',
    banner: 'A division is a stage of the school, such as Primary or Senior School. The code is what every later sheet uses. Amber rows are the sample.',
    columns: [
      { header: 'Division code', key: 'code', required: true, type: 'text', width: 16, hint: 'Short code. Grades, rooms, subjects, and the bell schedule refer to this.' },
      { header: 'Division kind', key: 'kind', required: true, list: 'DivisionKind', width: 20, hint: 'Pre-Primary and Primary unlock the lower-school head. Middle School and Senior School unlock the upper-school coordinator.' },
      { header: 'Display name', key: 'name', required: true, width: 20, hint: 'Name shown in the app. It can differ from the kind, for example Early Years instead of Pre-Primary.' },
      { header: 'Syllabuses', key: 'syllabuses', required: true, width: 28, hint: 'One or more values from the Syllabus list on the Lists sheet, separated by commas. Example: CBSE, IGCSE.' },
      { header: 'Senior span', key: 'seniorSpan', list: 'SeniorSpan', strict: false, width: 18, hint: 'Only for Senior School. Up to Grade 10 stops at Grade 10. Up to Grade 12 includes Grade 11 and 12. Leave blank for every other kind.' },
      { header: 'Sort order', key: 'order', required: true, type: 'number', width: 14 },
    ],
    rows: divisionRows,
  })

  add({
    name: 'Division leads',
    color: 'FF3D6B4F',
    banner: 'Leadership team inside each division, in addition to the school principal and the shared lower and upper heads. Amber rows are the sample.',
    columns: [
      { header: 'Division code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Employee id', key: 'employeeId', required: true, type: 'text', width: 16 },
      { header: 'Designation', key: 'designation', required: true, list: 'Designation', strict: false, width: 22, hint: 'Usual titles are Head of Section, Coordinator, Supervisor, and Admin Officer. You can type another title.' },
    ],
    rows: leadRows,
  })

  add({
    name: 'Grades',
    color: 'FF3D6B4F',
    banner: 'One row per grade inside a division, for one academic year. The grade name is the label used on Sections, Rooms, and Subjects. Amber rows are a full Pre-K to Grade 12 sample. Delete the grades this school does not run.',
    columns: [
      { header: 'Division code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Grade name', key: 'grade', required: true, width: 16, hint: 'This is the name used everywhere else. Examples that match the usual catalogue: Pre-K, K1, K2, Grade 1 … Grade 12.' },
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18 },
      { header: 'Capacity mode', key: 'capacityMode', required: true, list: 'CapacityMode', width: 16, hint: 'Fixed: you set a number. Dynamic: capacity is not stored on the grade.' },
      { header: 'Capacity', key: 'capacity', type: 'number', width: 14, hint: 'Required when capacity mode is Fixed. Leave blank when it is Dynamic.' },
      { header: 'Year coordinator employee id', key: 'coordinatorId', type: 'text', width: 32 },
      { header: 'Sort order', key: 'order', required: true, type: 'number', width: 14 },
      { header: 'Status', key: 'status', required: true, list: 'GradeStatus', width: 14 },
    ],
    rows: gradeRows,
  })

  add({
    name: 'Sections',
    color: 'FF3D6B4F',
    banner: 'One row per section. Names follow the labels Vetrie suggests: Pre-K A, K1A, 1A, 12B. A grade needs at least one section. Amber rows are the sample, two sections per grade.',
    columns: [
      { header: 'Division code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Grade name', key: 'grade', required: true, width: 16 },
      { header: 'Section', key: 'section', required: true, width: 16, hint: 'Must match the section name you use on the Rooms sheet.' },
      { header: 'Capacity mode', key: 'capacityMode', required: true, list: 'CapacityMode', width: 16 },
      { header: 'Seats', key: 'seats', type: 'number', width: 12, hint: 'Required when capacity mode is Fixed.' },
      { header: 'Class teacher employee ids', key: 'teachers', type: 'text', width: 32, hint: 'One employee id, or several separated by commas. Leave blank if the teacher is not decided yet.' },
    ],
    rows: sectionRows,
  })

  add({
    name: 'Campus',
    color: 'FF8A5A2B',
    banner: 'One row per floor. Repeat the block and building on every floor. Type School-wide when the block is shared by the whole school (leave the division empty when you enter it in Vetrie). Campus is optional in the wizard, but a complete school usually fills it in. Amber rows are the sample.',
    columns: [
      { header: 'Block name', key: 'block', required: true, width: 20 },
      { header: 'Division code', key: 'code', type: 'text', width: 16, hint: 'Type School-wide when every division uses the block. In Vetrie, leave the division empty for that block.' },
      { header: 'Building', key: 'building', required: true, width: 16 },
      { header: 'Floor', key: 'floor', required: true, width: 16, hint: 'Ground floor is level 0. Then 1st floor, 2nd floor, and so on.' },
      { header: 'Level', key: 'level', required: true, type: 'number', width: 12, hint: '0 for the ground floor, 1 for the first floor.' },
    ],
    rows: campusRows,
  })

  add({
    name: 'Rooms',
    color: 'FF8A5A2B',
    banner: 'Classrooms and special rooms. A home room should point at the division, grade, and section that use it. Labs, the library, and halls are special rooms and can leave the class blank. Amber rows are the sample: a home room for every section, plus labs and shared rooms.',
    columns: [
      { header: 'Room number', key: 'number', required: true, type: 'text', width: 16 },
      { header: 'Room name', key: 'name', width: 28 },
      { header: 'Room type', key: 'kind', required: true, list: 'RoomKind', strict: false, width: 18 },
      { header: 'Special room', key: 'special', required: true, list: 'YesNo', width: 16, hint: 'Yes for labs, library, art, music, ICT, sports, and other rooms that are not a class home room.' },
      { header: 'Block name', key: 'block', required: true, width: 18 },
      { header: 'Building', key: 'building', width: 16 },
      { header: 'Floor', key: 'floor', width: 16 },
      { header: 'Division code', key: 'code', type: 'text', width: 16 },
      { header: 'Grade name', key: 'grade', width: 16 },
      { header: 'Section', key: 'section', width: 16 },
      { header: 'Seats', key: 'seats', type: 'number', width: 12 },
    ],
    rows: roomRows,
  })

  add({
    name: 'Departments',
    color: 'FF5C4D7A',
    banner: 'Academic departments. A subject either sits in one of these or directly under its division. Amber rows are the sample.',
    columns: [
      { header: 'Department name', key: 'name', required: true, width: 22 },
      { header: 'HOD employee id', key: 'hodId', type: 'text', width: 20, hint: 'Head of department. Leave blank if the post is vacant.' },
      { header: 'Active', key: 'active', required: true, list: 'YesNo', width: 12 },
    ],
    rows: departmentRows,
  })

  add({
    name: 'Subjects',
    color: 'FF5C4D7A',
    banner: 'One row per subject. Subject codes are unique across the whole school, so the sample prefixes them with the division code. The same subject name in two divisions needs two rows. Amber rows are a CBSE curriculum for every division.',
    columns: [
      { header: 'Subject code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Subject name', key: 'name', required: true, width: 26 },
      { header: 'Division code', key: 'division', required: true, type: 'text', width: 16 },
      { header: 'Department', key: 'department', width: 18, hint: 'Leave blank to place the subject directly under the division, with no department.' },
      { header: 'Syllabus', key: 'syllabus', list: 'Syllabus', strict: false, width: 14 },
      { header: 'Lessons per week', key: 'lessons', required: true, type: 'number', width: 18 },
      { header: 'Lead employee id', key: 'leadId', type: 'text', width: 20 },
      { header: 'Grades', key: 'grades', required: true, width: 52, wrap: true, hint: 'Grade names from the Grades sheet, separated by commas. Every grade must belong to this division.' },
    ],
    rows: subjectRows,
  })

  add({
    name: 'Papers',
    color: 'FF5C4D7A',
    banner: 'Exam papers or components of a subject, such as Theory and Practical. Leave this sheet empty if subjects are not split into papers. A paper can apply to only some of the subject grades. Amber rows split the senior science subjects for Grade 11 and 12.',
    columns: [
      { header: 'Subject code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Paper code', key: 'paperCode', required: true, type: 'text', width: 14 },
      { header: 'Paper name', key: 'paperName', required: true, width: 20 },
      { header: 'Grades', key: 'grades', width: 28, hint: 'Grade names, separated by commas. Leave blank to use every grade already listed on the subject.' },
    ],
    rows: paperRows,
  })

  add({
    name: 'Workload',
    color: 'FF5C4D7A',
    banner: 'One row per subject: the teacher who owns it during setup, and their weekly hours. Vetrie creates a workload row for every subject and then records HOD and principal sign-off in the app. Amber rows copy the lessons per week from Subjects.',
    columns: [
      { header: 'Subject code', key: 'code', required: true, type: 'text', width: 16 },
      { header: 'Teacher employee id', key: 'teacherId', type: 'text', width: 22 },
      { header: 'Hours per week', key: 'hours', required: true, type: 'number', width: 18 },
    ],
    rows: workloadRows,
  })

  add({
    name: 'Bell schedule',
    color: 'FF7A4E2D',
    banner: 'The shape of the school day. One row with division code School-wide is the timetable for the whole school. Add another row to give a division its own day. In Vetrie, leave the division empty for the school-wide row. Amber rows are a senior-style default day and a shorter Pre-Primary day.',
    columns: [
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18 },
      { header: 'Division code', key: 'code', type: 'text', width: 16, hint: 'Type School-wide for the default day. Use a division code only when that division runs a different day. In Vetrie, leave the division empty for the school-wide row.' },
      { header: 'Schedule name', key: 'name', required: true, width: 20 },
      { header: 'Day start', key: 'dayStart', required: true, type: 'time', width: 14, hint: '24-hour time, HH:MM.' },
      { header: 'Day end', key: 'dayEnd', required: true, type: 'time', width: 14, hint: 'Should agree with the start, the lessons, the assembly, and the breaks.' },
      { header: 'Lessons per day', key: 'lessons', required: true, type: 'number', width: 18 },
      { header: 'Lesson minutes', key: 'minutes', required: true, type: 'number', width: 16 },
      { header: 'Assembly label', key: 'assembly', width: 18, hint: 'Leave blank if the day has no assembly.' },
      { header: 'Assembly minutes', key: 'assemblyMinutes', type: 'number', width: 18 },
    ],
    rows: bellRows,
  })

  add({
    name: 'Breaks',
    color: 'FF7A4E2D',
    banner: 'Breaks belong to one bell schedule. Repeat the academic year, division code, and schedule name from that row, including School-wide. Amber rows are the sample.',
    columns: [
      { header: 'Academic year', key: 'yearLabel', required: true, type: 'text', width: 18 },
      { header: 'Division code', key: 'code', type: 'text', width: 16 },
      { header: 'Schedule name', key: 'schedule', required: true, width: 20 },
      { header: 'Break name', key: 'name', required: true, width: 18 },
      { header: 'Start', key: 'start', required: true, type: 'time', width: 12 },
      { header: 'End', key: 'end', required: true, type: 'time', width: 12 },
    ],
    rows: breakRows,
  })

  // School form sits in position 1 after we reorder... ExcelJS has no move API that is reliable.
  // Create School now, then rebuild sheet order by copying? Easier: create School immediately
  // after Start here by using workbook worksheet order. We already added Staff first.
  // ExcelJS worksheets stay in creation order. Start here is first, then data sheets.
  // Insert the School sheet by creating it next and then reordering _worksheets.
  buildSchoolSheet(wb)
  buildReview(wb, maps)
  buildFieldGuide(wb, tableSpecs)
  buildLists(wb)
  writeStart(start, tableSpecs)

  const order = ['Start here', 'School', 'Staff', 'Academic year', 'Terms', 'Holidays', 'Divisions', 'Division leads', 'Grades', 'Sections', 'Campus', 'Rooms', 'Departments', 'Subjects', 'Papers', 'Workload', 'Bell schedule', 'Breaks', 'Review', 'Field guide', 'Lists']
  reorderWorksheets(wb, order)

  await wb.xlsx.writeFile(OUT)
  console.log(`Wrote ${OUT}`)
  console.log(`Sheets: ${wb.worksheets.map((w) => w.name).join(', ')}`)
  console.log(`Sample counts: staff ${staff.length}, grades ${gradeRows.length}, sections ${sectionRows.length}, rooms ${roomRows.length}, subjects ${subjectRows.length}`)
}

function reorderWorksheets(wb, names) {
  names.forEach((name, index) => {
    const sheet = wb.getWorksheet(name)
    if (!sheet) throw new Error(`Missing sheet: ${name}`)
    sheet.orderNo = index + 1
  })
}

function buildSchoolSheet(wb) {
  const ws = wb.addWorksheet('School', {
    views: [{ state: 'frozen', ySplit: 5, activeCell: 'C6' }],
    properties: { tabColor: { argb: NAVY }, defaultRowHeight: 20 },
  })
  ws.mergeCells('A1:E1')
  ws.getCell('A1').value = 'School record, leadership, and branding'
  ws.getCell('A1').font = font(20, { bold: true, color: { argb: NAVY } })
  ws.getRow(1).height = 30
  ws.mergeCells('A2:E2')
  ws.getCell('A2').value = 'Column C is the sample school, Greenwood International. Replace each value with the real school. Do not insert or delete rows on this sheet; the Review checks read these exact cells.'
  ws.getCell('A2').font = font(11, { color: { argb: MUTED } })
  ws.getCell('A2').alignment = { wrapText: true, vertical: 'middle' }
  ws.getRow(2).height = 32
  ws.mergeCells('A3:E3')
  ws.getCell('A3').value = 'Logos and favicons are files. This sheet only records the file name and the colours. Upload the images in Vetrie. Extra custom fields can be added later in the app and are not listed here.'
  ws.getCell('A3').font = font(11, { italic: true, color: { argb: MUTED } })
  ws.getCell('A3').alignment = { wrapText: true }
  ws.getRow(3).height = 32

  const headers = ['Section', 'Field', 'Your value', 'Required', 'How to fill it']
  const widths = [16, 52, 40, 14, 78]
  headers.forEach((header, i) => {
    const cell = ws.getRow(5).getCell(i + 1)
    cell.value = header
    cell.font = font(11, { bold: true, color: { argb: WHITE } })
    cell.fill = fill(NAVY)
    cell.alignment = { vertical: 'middle' }
    cell.border = border
    ws.getColumn(i + 1).width = widths[i]
  })
  ws.getRow(5).height = 22

  schoolFields.forEach((field, index) => {
    const row = ws.getRow(6 + index)
    const [section, label, value, required, note] = field
    const values = [section, label, value, required, note]
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1)
      cell.value = value
      cell.font = font(11, { bold: i === 1, color: { argb: i === 3 && required === 'Optional' ? MUTED : INK } })
      cell.border = border
      cell.alignment = { vertical: 'middle', wrapText: i === 4 }
      if (i === 2) cell.fill = fill(CREAM)
      if (i === 0) cell.fill = fill(SLATE)
    })
    if (label === 'Status') row.getCell(3).dataValidation = listValidation('SchoolStatus', true)
    if (label === 'Board') row.getCell(3).dataValidation = listValidation('Board', false)
    if (label === 'Head of Pre-Primary and Primary title') row.getCell(3).dataValidation = listValidation('HeadTitle', false)
    if (label === 'Phone' || label === 'Pincode' || label === 'School code') row.getCell(3).numFmt = '@'
    if (label === 'Established year') row.getCell(3).numFmt = '0'
    row.height = note.length > 90 ? 32 : 22
  })

  ws.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9, orientation: 'landscape' }
  ws.headerFooter.oddFooter = '&LVetrie school setup&CSchool record&RPage &P'
  ws.pageSetup.horizontalCentered = true
}

function buildReview(wb, maps) {
  const ws = wb.addWorksheet('Review', {
    views: [{ state: 'frozen', ySplit: 6, activeCell: 'B7' }],
    properties: { tabColor: { argb: 'FF1E7A46' }, defaultRowHeight: 20 },
  })
  ws.mergeCells('A1:C1')
  ws.getCell('A1').value = 'Setup checklist'
  ws.getCell('A1').font = font(20, { bold: true, color: { argb: NAVY } })
  ws.getRow(1).height = 30
  ws.mergeCells('A2:C2')
  ws.getCell('A2').value = 'This page checks that the sheets agree with each other. With the Greenwood sample still in place, every row should say OK. After you replace the sample, come back here and fix anything that says Fix.'
  ws.getCell('A2').font = font(11, { color: { argb: MUTED } })
  ws.getCell('A2').alignment = { wrapText: true }
  ws.getRow(2).height = 32

  const m = maps
  const col = (sheet, key) => m[sheet][key]
  const zero = (expr) => `${expr}=0`
  const grades = rng('Grades', col('Grades', 'grade'))
  const gradeDiv = rng('Grades', col('Grades', 'code'))
  const sectionGrade = rng('Sections', col('Sections', 'grade'))
  const sectionDiv = rng('Sections', col('Sections', 'code'))

  const staffRequired = ['firstName', 'lastName', 'email', 'phone', 'department', 'designation', 'joiningDate', 'address', 'city', 'state']
    .map((key) => `SUMPRODUCT((${rng('Staff', 'A')}<>"")*(${rng('Staff', col('Staff', key))}=""))`)
    .join('+')

  const checks = [
    ['School', 'School name, code, and principal name are filled in', `AND(${filled('School name')},${filled('School code')},${filled('Principal name')})`, 'Fill the identity block on the School sheet.'],
    ['School', 'Email looks like an email address', `AND(${filled('Email')},ISNUMBER(SEARCH("@",${schoolCell('Email')})))`, 'Use an address that contains @.'],
    ['School', 'Phone, address, city, state, country, and pincode are filled in', `AND(${filled('Phone')},LEN(${schoolCell('Phone')}&"")>=10,${filled('Address')},${filled('City')},${filled('State')},${filled('Country')},${filled('Pincode')},LEN(${schoolCell('Pincode')}&"")>=4)`, 'Complete the contact block. Phone needs at least 10 characters and pincode at least 4.'],
    ['School', 'Status is one of the supported values', `COUNTIF(SchoolStatus,${schoolCell('Status')})>0`, 'Use Active, Pending, Inactive, or Suspended.'],
    ['School', 'Brand colours are blank or # plus six digits', `AND(${['Primary colour', 'Secondary colour', 'Tertiary colour'].map((label) => `OR(${schoolCell(label)}="",AND(LEFT(${schoolCell(label)}&"",1)="#",LEN(${schoolCell(label)}&"")=7))`).join(',')})`, 'Example: #1F4E79. Leave a colour blank if you have not chosen it.'],
    ['School', 'Principal is a person on the Staff sheet', `AND(${filled('Principal employee id')},${staffHas('Principal employee id')})`, 'The principal employee id must exist in Staff column A.'],
    ['School', 'Other leadership ids are blank or exist on Staff', `AND(${['Vice principal employee id', 'Head of Pre-Primary and Primary employee id', 'Coordinator for Middle and Senior employee id'].map((label) => `OR(${schoolCell(label)}="",${staffHas(label)})`).join(',')})`, 'Blank is allowed. A filled id must match Staff.'],
    ['Staff', 'At least one staff member is listed', `COUNTA(${rng('Staff', 'A')})>0`, 'Add the people who will hold leadership and teaching posts.'],
    ['Staff', 'Employee ids are unique', zero(`SUMPRODUCT((${rng('Staff', 'A')}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Staff', 'A')})>1))`), 'Two staff rows are using the same employee id.'],
    ['Staff', 'Every staff row has the required details', zero(staffRequired), 'Each staff row needs a name, email, phone, department, designation, joining date, and address.'],
    ['Staff', 'Reporting managers exist on the Staff sheet', zero(`SUMPRODUCT((${rng('Staff', col('Staff', 'managerId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Staff', col('Staff', 'managerId'))})=0))`), 'The reporting manager employee id has to match a staff row.'],
    ['Year', 'At least one academic year exists', `COUNTA(${rng('Academic year', 'A')})>0`, 'Add the year the school is about to run.'],
    ['Year', 'Exactly one year is marked current', `COUNTIF(${rng('Academic year', col('Academic year', 'isCurrent'))},"Yes")=1`, 'Set Current year to Yes on one row and No on the others.'],
    ['Year', 'Every year has at least one term', zero(`SUMPRODUCT((${rng('Academic year', 'A')}<>"")*(COUNTIF(${rng('Terms', 'A')},${rng('Academic year', 'A')})=0))`), 'Add terms whose Academic year matches the year label exactly.'],
    ['Year', 'Every term has a start and an end', zero(`SUMPRODUCT((${rng('Terms', col('Terms', 'name'))}<>"")*(${rng('Terms', col('Terms', 'startDate'))}="")+(${rng('Terms', col('Terms', 'name'))}<>"")*(${rng('Terms', col('Terms', 'endDate'))}=""))`), 'Fill both dates on every term.'],
    ['Year', 'Term years exist on the Academic year sheet', zero(`SUMPRODUCT((${rng('Terms', 'A')}<>"")*(COUNTIF(${rng('Academic year', 'A')},${rng('Terms', 'A')})=0))`), 'Use the same year label, including hyphens.'],
    ['Year', 'Holidays point at a real year and have a name and a date', `AND(${zero(`SUMPRODUCT((${rng('Holidays', 'A')}<>"")*(COUNTIF(${rng('Academic year', 'A')},${rng('Holidays', 'A')})=0))`)},${zero(`SUMPRODUCT((${rng('Holidays', 'A')}<>"")*((${rng('Holidays', col('Holidays', 'name'))}="")+(${rng('Holidays', col('Holidays', 'holidayDate'))}="")))`)})`, 'Holiday rows need a known year, a date, and a name. No holiday rows is also fine.'],
    ['Structure', 'At least one division exists', `COUNTA(${rng('Divisions', 'A')})>0`, 'Include each stage the school runs.'],
    ['Structure', 'Division codes are unique', zero(`SUMPRODUCT((${rng('Divisions', 'A')}<>"")*(COUNTIF(${rng('Divisions', 'A')},${rng('Divisions', 'A')})>1))`), 'Codes such as PP and PY must not repeat.'],
    ['Structure', 'Senior span is set only on Senior School, and is set there', `AND(${zero(`SUMPRODUCT((${rng('Divisions', col('Divisions', 'kind'))}="Senior School")*(${rng('Divisions', col('Divisions', 'seniorSpan'))}=""))`)},${zero(`SUMPRODUCT((${rng('Divisions', col('Divisions', 'kind'))}<>"Senior School")*(${rng('Divisions', col('Divisions', 'kind'))}<>"")*(${rng('Divisions', col('Divisions', 'seniorSpan'))}<>""))`)})`, 'Choose Up to Grade 10 or Up to Grade 12 for Senior School. Leave it blank for other divisions.'],
    ['Structure', 'Division leads point at a real division and a real person', `AND(${zero(`SUMPRODUCT((${rng('Division leads', 'A')}<>"")*(COUNTIF(${rng('Divisions', 'A')},${rng('Division leads', 'A')})=0))`)},${zero(`SUMPRODUCT((${rng('Division leads', col('Division leads', 'employeeId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Division leads', col('Division leads', 'employeeId'))})=0))`)})`, 'Check the division code and the employee id.'],
    ['Structure', 'Every grade uses a known division and a known year', `AND(${zero(`SUMPRODUCT((${grades}<>"")*(COUNTIF(${rng('Divisions', 'A')},${gradeDiv})=0))`)},${zero(`SUMPRODUCT((${grades}<>"")*(COUNTIF(${rng('Academic year', 'A')},${rng('Grades', col('Grades', 'yearLabel'))})=0))`)})`, 'Grade rows must use a division code and a year label that already exist.'],
    ['Structure', 'Fixed grades and sections have a capacity', `AND(${zero(`SUMPRODUCT((${rng('Grades', col('Grades', 'capacityMode'))}="Fixed")*(${rng('Grades', col('Grades', 'capacity'))}=""))`)},${zero(`SUMPRODUCT((${rng('Sections', col('Sections', 'capacityMode'))}="Fixed")*(${rng('Sections', col('Sections', 'seats'))}=""))`)})`, 'Type a number in Capacity or Seats, or switch the mode to Dynamic.'],
    ['Structure', 'Every grade has at least one section', zero(`SUMPRODUCT((${grades}<>"")*(COUNTIFS(${sectionDiv},${gradeDiv},${sectionGrade},${grades})=0))`), 'Add a section row with the same division code and grade name.'],
    ['Structure', 'Every section points at a real grade', zero(`SUMPRODUCT((${rng('Sections', col('Sections', 'section'))}<>"")*(COUNTIFS(${gradeDiv},${sectionDiv},${grades},${sectionGrade})=0))`), 'The division and grade on a section must match a row on Grades.'],
    ['Structure', 'Year coordinators exist on the Staff sheet', zero(`SUMPRODUCT((${rng('Grades', col('Grades', 'coordinatorId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Grades', col('Grades', 'coordinatorId'))})=0))`), 'Blank is allowed. A filled id must match Staff.'],
    ['Campus', 'A room block is a block on the Campus sheet', zero(`SUMPRODUCT((${rng('Rooms', col('Rooms', 'block'))}<>"")*(COUNTIF(${rng('Campus', col('Campus', 'block'))},${rng('Rooms', col('Rooms', 'block'))})=0))`), 'Copy the block name exactly.'],
    ['Campus', 'A room floor exists in that block and building', zero(`SUMPRODUCT((${rng('Rooms', col('Rooms', 'floor'))}<>"")*(COUNTIFS(${rng('Campus', col('Campus', 'block'))},${rng('Rooms', col('Rooms', 'block'))},${rng('Campus', col('Campus', 'building'))},${rng('Rooms', col('Rooms', 'building'))},${rng('Campus', col('Campus', 'floor'))},${rng('Rooms', col('Rooms', 'floor'))})=0))`), 'Block, building, and floor must match one Campus row.'],
    ['Campus', 'A home room points at a real section', zero(`SUMPRODUCT((${rng('Rooms', col('Rooms', 'section'))}<>"")*(COUNTIFS(${sectionDiv},${rng('Rooms', col('Rooms', 'code'))},${sectionGrade},${rng('Rooms', col('Rooms', 'grade'))},${rng('Sections', col('Sections', 'section'))},${rng('Rooms', col('Rooms', 'section'))})=0))`), 'When division, grade, and section are filled in, they must match a Sections row. Shared rooms can leave them blank.'],
    ['Campus', 'A campus division code is School-wide or a real division', zero(`SUMPRODUCT((${rng('Campus', col('Campus', 'code'))}<>"")*(${rng('Campus', col('Campus', 'code'))}<>"School-wide")*(COUNTIF(${rng('Divisions', 'A')},${rng('Campus', col('Campus', 'code'))})=0))`), 'Type School-wide for a shared block, or use a division code from the Divisions sheet.'],
    ['Curriculum', 'At least one subject exists', `COUNTA(${rng('Subjects', 'A')})>0`, 'Add the subjects taught in each division.'],
    ['Curriculum', 'Subject codes are unique', zero(`SUMPRODUCT((${rng('Subjects', 'A')}<>"")*(COUNTIF(${rng('Subjects', 'A')},${rng('Subjects', 'A')})>1))`), 'Prefix the code with the division when the same subject is taught in more than one division.'],
    ['Curriculum', 'Subjects use a real division and, if set, a real department', `AND(${zero(`SUMPRODUCT((${rng('Subjects', col('Subjects', 'division'))}<>"")*(COUNTIF(${rng('Divisions', 'A')},${rng('Subjects', col('Subjects', 'division'))})=0))`)},${zero(`SUMPRODUCT((${rng('Subjects', col('Subjects', 'department'))}<>"")*(COUNTIF(${rng('Departments', col('Departments', 'name'))},${rng('Subjects', col('Subjects', 'department'))})=0))`)})`, 'Department can be blank. Otherwise it must match the Departments sheet.'],
    ['Curriculum', 'Department names are unique and HODs exist', `AND(${zero(`SUMPRODUCT((${rng('Departments', 'A')}<>"")*(COUNTIF(${rng('Departments', 'A')},${rng('Departments', 'A')})>1))`)},${zero(`SUMPRODUCT((${rng('Departments', col('Departments', 'hodId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Departments', col('Departments', 'hodId'))})=0))`)})`, 'Each department name once. HOD can be blank.'],
    ['Curriculum', 'Subject leads exist on the Staff sheet', zero(`SUMPRODUCT((${rng('Subjects', col('Subjects', 'leadId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Subjects', col('Subjects', 'leadId'))})=0))`), 'Blank is allowed.'],
    ['Curriculum', 'Papers point at a real subject', zero(`SUMPRODUCT((${rng('Papers', 'A')}<>"")*(COUNTIF(${rng('Subjects', 'A')},${rng('Papers', 'A')})=0))`), 'Use the subject code from the Subjects sheet.'],
    ['Curriculum', 'Each subject has one workload row', `AND(${zero(`SUMPRODUCT((${rng('Subjects', 'A')}<>"")*(COUNTIF(${rng('Workload', 'A')},${rng('Subjects', 'A')})=0))`)},${zero(`SUMPRODUCT((${rng('Workload', 'A')}<>"")*(COUNTIF(${rng('Subjects', 'A')},${rng('Workload', 'A')})=0))`)},${zero(`SUMPRODUCT((${rng('Workload', 'A')}<>"")*(COUNTIF(${rng('Workload', 'A')},${rng('Workload', 'A')})>1))`)})`, 'One workload row per subject, and no row for a subject that does not exist.'],
    ['Curriculum', 'Workload teachers exist on the Staff sheet', zero(`SUMPRODUCT((${rng('Workload', col('Workload', 'teacherId'))}<>"")*(COUNTIF(${rng('Staff', 'A')},${rng('Workload', col('Workload', 'teacherId'))})=0))`), 'Blank is allowed until a teacher is assigned.'],
    ['Timetable', 'There is a school-wide bell schedule', `SUMPRODUCT((${rng('Bell schedule', col('Bell schedule', 'yearLabel'))}<>"")*(${rng('Bell schedule', col('Bell schedule', 'code'))}="School-wide"))>=1`, 'One bell-schedule row should use the division code School-wide.'],
    ['Timetable', 'Division bell schedules use a real division and a real year', `AND(${zero(`SUMPRODUCT((${rng('Bell schedule', col('Bell schedule', 'code'))}<>"")*(${rng('Bell schedule', col('Bell schedule', 'code'))}<>"School-wide")*(COUNTIF(${rng('Divisions', 'A')},${rng('Bell schedule', col('Bell schedule', 'code'))})=0))`)},${zero(`SUMPRODUCT((${rng('Bell schedule', 'A')}<>"")*(COUNTIF(${rng('Academic year', 'A')},${rng('Bell schedule', 'A')})=0))`)})`, 'Match the year label. Use School-wide for the default day, or a real division code for an override.'],
    ['Timetable', 'Every break belongs to a bell schedule', zero(`SUMPRODUCT((${rng('Breaks', col('Breaks', 'name'))}<>"")*(COUNTIFS(${rng('Bell schedule', col('Bell schedule', 'yearLabel'))},${rng('Breaks', col('Breaks', 'yearLabel'))},${rng('Bell schedule', col('Bell schedule', 'code'))},${rng('Breaks', col('Breaks', 'code'))},${rng('Bell schedule', col('Bell schedule', 'name'))},${rng('Breaks', col('Breaks', 'schedule'))})=0))`), 'Year, division code, and schedule name must match a Bell schedule row. Use School-wide on both sheets for the default day.'],
  ]

  ws.getCell('A4').value = 'Result'
  ws.getCell('B4').value = { formula: `IF(COUNTIF(B7:B${6 + checks.length},"Fix")=0,"All checks passed","Some checks need a fix")` }
  ws.getCell('A4').font = font(12, { bold: true, color: { argb: WHITE } })
  ws.getCell('B4').font = font(14, { bold: true })
  ws.getCell('A4').fill = fill(NAVY)
  ws.getCell('B4').fill = fill(CREAM)
  ws.mergeCells('B4:C4')
  ws.getRow(4).height = 26

  ;['Check', 'Result', 'How to fix it'].forEach((header, i) => {
    const cell = ws.getRow(6).getCell(i + 1)
    cell.value = header
    cell.font = font(11, { bold: true, color: { argb: WHITE } })
    cell.fill = fill('FF1E7A46')
    cell.border = border
  })
  ws.getColumn(1).width = 78
  ws.getColumn(2).width = 18
  ws.getColumn(3).width = 88
  ws.getRow(6).height = 22

  checks.forEach((check, index) => {
    const row = ws.getRow(7 + index)
    const [group, label, test, guide] = check
    row.getCell(1).value = `${group} — ${label}`
    row.getCell(2).value = { formula: `IF(${test},"OK","Fix")` }
    row.getCell(3).value = guide
    row.eachCell((cell) => {
      cell.font = font(11)
      cell.border = border
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
    row.height = 28
  })

  const resultRange = `B7:B${6 + checks.length}`
  ws.addConditionalFormatting({
    ref: resultRange,
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"OK"'], style: { fill: fill(GREEN), font: font(11, { bold: true, color: { argb: 'FF146C43' } }) } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Fix"'], style: { fill: fill(ROSE), font: font(11, { bold: true, color: { argb: 'FF9F1239' } }) } },
    ],
  })
  ws.addConditionalFormatting({
    ref: 'B4',
    rules: [
      { type: 'containsText', operator: 'containsText', text: 'passed', style: { fill: fill(GREEN), font: font(14, { bold: true, color: { argb: 'FF146C43' } }) } },
    ],
  })

  ws.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, orientation: 'landscape' }
  ws.headerFooter.oddFooter = '&LVetrie school setup&CChecklist&RPage &P'
}

function buildFieldGuide(wb, tableSpecs) {
  const ws = wb.addWorksheet('Field guide', {
    views: [{ state: 'frozen', ySplit: 2, activeCell: 'A3' }],
    properties: { tabColor: { argb: 'FF607D8B' } },
  })
  ws.mergeCells('A1:F1')
  ws.getCell('A1').value = 'Every field in this workbook, in the order you fill it. A star on the sheet header means the same thing as Required here.'
  ws.getCell('A1').font = font(11, { italic: true })
  ws.getCell('A1').fill = fill(SLATE)
  ws.getCell('A1').alignment = { vertical: 'middle', wrapText: true }
  ws.getRow(1).height = 24
  ;['Step in Vetrie', 'Sheet', 'Field', 'Required', 'Format', 'Notes'].forEach((header, i) => {
    const cell = ws.getRow(2).getCell(i + 1)
    cell.value = header
    cell.font = font(11, { bold: true, color: { argb: WHITE } })
    cell.fill = fill('FF607D8B')
    cell.border = border
  })
  const widths = [28, 20, 46, 14, 22, 78]
  widths.forEach((width, i) => { ws.getColumn(i + 1).width = width })

  const rows = []
  const push = (step, sheet, field, required, format, notes) => rows.push([step, sheet, field, required, format, notes])
  schoolFields.forEach(([section, label, , required, note]) => {
    const format = label.includes('colour') ? '#RRGGBB' : label.includes('year') && label.startsWith('Established') ? 'Year' : label === 'Email' ? 'Email' : 'Text'
    push('Create the school', 'School', label, required === 'Required' ? 'Yes' : 'No', format, `${section}. ${note}`)
  })
  const stepOf = {
    Staff: 'Add staff',
    'Academic year': 'Academic year',
    Terms: 'Academic year',
    Holidays: 'Academic year',
    Divisions: 'Profile — divisions',
    'Division leads': 'Profile — divisions',
    Grades: 'Structure',
    Sections: 'Structure',
    Campus: 'Campus',
    Rooms: 'Campus',
    Departments: 'Curriculum',
    Subjects: 'Curriculum',
    Papers: 'Curriculum',
    Workload: 'Workload',
    'Bell schedule': 'Bell schedule',
    Breaks: 'Bell schedule',
  }
  tableSpecs.forEach((spec) => {
    spec.columns.forEach((col) => {
      const format = col.type === 'date' ? 'YYYY-MM-DD' : col.type === 'time' ? 'HH:MM' : col.type === 'number' ? 'Number' : col.list ? `List: ${col.list}` : 'Text'
      push(stepOf[spec.name], spec.name, col.header, col.required ? 'Yes' : 'No', format, col.hint || '')
    })
  })

  rows.forEach((values, index) => {
    const row = ws.getRow(3 + index)
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1)
      cell.value = value
      cell.font = font(10)
      cell.border = border
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
    row.height = 30
  })
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2 + rows.length, column: 6 } }
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  ws.headerFooter.oddFooter = '&LVetrie school setup&CField guide&RPage &P'
}

function buildLists(wb) {
  const ws = wb.addWorksheet('Lists', {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { tabColor: { argb: 'FF90A4AE' } },
  })
  const entries = Object.entries(lists)
  entries.forEach(([name, values], index) => {
    const column = ws.getColumn(index + 1)
    column.width = 22
    const header = ws.getRow(1).getCell(index + 1)
    header.value = name
    header.font = font(11, { bold: true, color: { argb: WHITE } })
    header.fill = fill('FF607D8B')
    values.forEach((value, rowIndex) => {
      const cell = ws.getRow(rowIndex + 2).getCell(index + 1)
      cell.value = value
      cell.font = font(11)
    })
    const letter = colLetter(index + 1)
    wb.definedNames.add(`Lists!$${letter}$2:$${letter}$${values.length + 1}`, name)
  })
  ws.getRow(1).height = 22
  ws.pageSetup.orientation = 'landscape'
}

function writeStart(ws, tableSpecs) {
  ws.getColumn(1).width = 34
  ws.getColumn(2).width = 28
  ws.getColumn(3).width = 88
  ws.mergeCells('A1:C1')
  ws.getCell('A1').value = 'Vetrie school setup'
  ws.getCell('A1').font = font(24, { bold: true, color: { argb: NAVY } })
  ws.getRow(1).height = 36
  ws.mergeCells('A2:C2')
  ws.getCell('A2').value = 'Collect everything needed to create a school and finish the setup wizard: identity, people, the year, divisions and classes, campus, curriculum, workload, and the bell schedule.'
  ws.getCell('A2').font = font(12, { color: { argb: MUTED } })
  ws.getCell('A2').alignment = { wrapText: true, vertical: 'middle' }
  ws.getRow(2).height = 36

  const blocks = [
    ['What is already filled in', 'The sheets use one sample school, Greenwood International, a CBSE school from Pre-K to Grade 12 in Bengaluru. Amber rows are that sample. Column C on the School sheet is the same school. Replace the sample with your own data, or delete the amber rows and type underneath. The Review sheet should say “All checks passed” before you treat the workbook as finished. It passes on the sample, so you can open Review first and see what a complete setup looks like.'],
    ['What this file is for', 'Use it as the master list while someone enters the school in Vetrie. Create the school record, add the staff, then walk the setup wizard in the order below. Vetrie does not upload this workbook. Logos and favicons are image files (2 MB or smaller) and are uploaded on the branding screen. Custom fields, which the app can add later to a division, grade, section, room, block, subject, or year, are not columns here.'],
    ['How the sheets connect', 'Type a code once, then copy it. Employee id links people. Division code links grades, rooms, subjects, and timetable overrides. Grade name plus division code links sections and home rooms. Subject code links papers and workload. Academic year links terms, holidays, grades, and the bell schedule. Schedule name links breaks. The same text must match exactly, including spaces.'],
    ['House rules', 'Do not rename the sheet tabs or the column headings. Do not insert or delete rows on the School sheet. Dates are calendar dates. Times are 24-hour HH:MM. Yes in a “closed” column means the school does not meet that day. The words School-wide on a block or a bell schedule mean it applies to every division; when you type that row into Vetrie, leave the division empty. A blank department on a subject means the subject sits directly under the division. Several values in one cell are separated with commas. Leave an optional cell blank rather than typing a dash.'],
  ]
  let row = 4
  blocks.forEach(([title, body]) => {
    ws.mergeCells(`A${row}:C${row}`)
    ws.getCell(`A${row}`).value = title
    ws.getCell(`A${row}`).font = font(14, { bold: true, color: { argb: NAVY } })
    row += 1
    ws.mergeCells(`A${row}:C${row}`)
    ws.getCell(`A${row}`).value = body
    ws.getCell(`A${row}`).font = font(11)
    ws.getCell(`A${row}`).alignment = { wrapText: true, vertical: 'top' }
    ws.getRow(row).height = 62
    row += 2
  })

  ws.mergeCells(`A${row}:C${row}`)
  ws.getCell(`A${row}`).value = 'Fill this in, then enter it in Vetrie in the same order'
  ws.getCell(`A${row}`).font = font(14, { bold: true, color: { argb: WHITE } })
  ws.getCell(`A${row}`).fill = fill(NAVY)
  ws.getRow(row).height = 24
  row += 1
  ;['Order', 'Sheet', 'What you are deciding'].forEach((header, i) => {
    const cell = ws.getRow(row).getCell(i + 1)
    cell.value = header
    cell.font = font(11, { bold: true, color: { argb: WHITE } })
    cell.fill = fill(TEAL)
    cell.border = border
  })
  const steps = [
    ['1', 'School', 'Legal identity, address, status, principal, shared heads, and brand colours.'],
    ['2', 'Staff', 'Everyone who will be selected as a head, coordinator, class teacher, HOD, or subject teacher.'],
    ['3', 'Academic year, Terms, Holidays', 'The year label, which days are closed, the terms, and the holiday dates.'],
    ['4', 'Divisions, Division leads', 'Which stages the school runs, their syllabuses, and the leadership inside each one.'],
    ['5', 'Grades, Sections', 'Classes in each division, how many seats they have, the year coordinator, and class teachers.'],
    ['6', 'Campus, Rooms', 'Blocks, buildings, floors, home rooms, and special rooms. You can skip this and add it later.'],
    ['7', 'Departments, Subjects, Papers', 'What is taught, in which division and grades, and how science subjects split into papers.'],
    ['8', 'Workload', 'Who teaches each subject and for how many hours a week. Sign-off happens in the app.'],
    ['9', 'Bell schedule, Breaks', 'The school-wide day, any division that runs a different day, and the breaks.'],
    ['10', 'Review', 'Confirms the codes still match after you replace the sample.'],
  ]
  steps.forEach((values, index) => {
    const line = ws.getRow(row + 1 + index)
    values.forEach((value, i) => {
      const cell = line.getCell(i + 1)
      cell.value = value
      cell.font = font(11)
      cell.border = border
      cell.alignment = { vertical: 'middle', wrapText: true }
      if (index % 2 === 0) cell.fill = fill(SLATE)
    })
    line.height = 28
  })
  row = row + 2 + steps.length
  ws.mergeCells(`A${row}:C${row}`)
  ws.getCell(`A${row}`).value = `The Field guide lists all ${schoolFields.length + tableSpecs.reduce((sum, spec) => sum + spec.columns.length, 0)} fields. The Lists sheet holds the dropdown choices used by Vetrie.`
  ws.getCell(`A${row}`).font = font(11, { italic: true, color: { argb: MUTED } })

  ws.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9, orientation: 'landscape' }
  ws.headerFooter.oddFooter = '&LVetrie school setup&CStart here&RPage &P'
  ws.pageSetup.horizontalCentered = true
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
