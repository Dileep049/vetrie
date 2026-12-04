const TENANT = 'tenant-001';
const SCHOOL = 'school-001';
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString();
const dateOnly = (d) => new Date(Date.now() - d * 86400000).toISOString().split('T')[0];
const daysFromNow = (d) => new Date(Date.now() + d * 86400000).toISOString().split('T')[0];
export const INITIAL_TRANSACTIONS = [
    {
        id: 'txn-001', tenantId: TENANT, schoolId: SCHOOL,
        type: 'income', category: 'Tuition Fees', description: 'Class 10-A fee collection — batch',
        amount: 125000, date: dateOnly(2), reference: 'TXN-2025-0842', paymentMethod: 'bank_transfer',
        status: 'completed', createdBy: 'Chief Accountant', createdAt: daysAgo(2), updatedAt: daysAgo(2),
    },
    {
        id: 'txn-002', tenantId: TENANT, schoolId: SCHOOL,
        type: 'expense', category: 'Utilities', description: 'Electricity bill — January',
        amount: 45000, date: dateOnly(5), reference: 'BESCOM-JAN', paymentMethod: 'bank_transfer',
        status: 'completed', createdBy: 'Chief Accountant', createdAt: daysAgo(5), updatedAt: daysAgo(5),
    },
    {
        id: 'txn-003', tenantId: TENANT, schoolId: SCHOOL,
        type: 'income', category: 'Admission Fees', description: 'New admission — Kavya Menon',
        amount: 25000, date: dateOnly(1), paymentMethod: 'upi',
        status: 'completed', createdBy: 'Chief Accountant', createdAt: daysAgo(1), updatedAt: daysAgo(1),
    },
    {
        id: 'txn-004', tenantId: TENANT, schoolId: SCHOOL,
        type: 'expense', category: 'Salaries', description: 'Staff salary disbursement — July',
        amount: 425000, date: dateOnly(3), reference: 'PAY-JUL-2025', paymentMethod: 'bank_transfer',
        status: 'completed', createdBy: 'Chief Accountant', createdAt: daysAgo(3), updatedAt: daysAgo(3),
    },
    {
        id: 'txn-005', tenantId: TENANT, schoolId: SCHOOL,
        type: 'expense', category: 'Supplies', description: 'Stationery purchase — Q1',
        amount: 18500, date: dateOnly(7), paymentMethod: 'cheque',
        status: 'completed', createdBy: 'Office Staff', createdAt: daysAgo(7), updatedAt: daysAgo(7),
    },
    {
        id: 'txn-006', tenantId: TENANT, schoolId: SCHOOL,
        type: 'income', category: 'Transport Fees', description: 'Bus fee collection — Term 1',
        amount: 78000, date: dateOnly(10), paymentMethod: 'cash',
        status: 'completed', createdBy: 'Chief Accountant', createdAt: daysAgo(10), updatedAt: daysAgo(10),
    },
    {
        id: 'txn-007', tenantId: TENANT, schoolId: SCHOOL,
        type: 'expense', category: 'Maintenance', description: 'Building repair — Block B',
        amount: 65000, date: dateOnly(0), reference: 'PO-MAINT-042',
        status: 'pending', createdBy: 'School Admin', createdAt: daysAgo(0), updatedAt: daysAgo(0),
    },
];
export const INITIAL_FEE_STRUCTURES = [
    {
        id: 'fs-001', tenantId: TENANT, schoolId: SCHOOL,
        name: 'Annual Tuition — Class 10', class: '10', amount: 85000,
        academicYear: '2025-26', dueDate: daysFromNow(30), status: 'active',
        createdAt: daysAgo(90), updatedAt: daysAgo(10),
    },
    {
        id: 'fs-002', tenantId: TENANT, schoolId: SCHOOL,
        name: 'Annual Tuition — Class 8', class: '8', amount: 72000,
        academicYear: '2025-26', dueDate: daysFromNow(30), status: 'active',
        createdAt: daysAgo(90), updatedAt: daysAgo(10),
    },
    {
        id: 'fs-003', tenantId: TENANT, schoolId: SCHOOL,
        name: 'Transport Fee — Annual', class: 'all', amount: 18000,
        academicYear: '2025-26', dueDate: daysFromNow(45), status: 'active',
        createdAt: daysAgo(60), updatedAt: daysAgo(5),
    },
    {
        id: 'fs-004', tenantId: TENANT, schoolId: SCHOOL,
        name: 'Lab Fee — Science', class: '10', amount: 5000,
        academicYear: '2025-26', dueDate: daysFromNow(20), status: 'active',
        createdAt: daysAgo(30), updatedAt: daysAgo(3),
    },
];
export const INITIAL_FEE_PAYMENTS = [
    {
        id: 'fp-001', tenantId: TENANT, schoolId: SCHOOL,
        studentId: 'stu-001', studentName: 'Rahul Sharma', class: '10', section: 'A',
        feeName: 'Annual Tuition — Class 10', totalAmount: 85000, paidAmount: 85000, dueAmount: 0,
        status: 'paid', dueDate: daysFromNow(30), paidAt: daysAgo(15), paymentMethod: 'bank_transfer',
        createdAt: daysAgo(90), updatedAt: daysAgo(15),
    },
    {
        id: 'fp-002', tenantId: TENANT, schoolId: SCHOOL,
        studentId: 'stu-002', studentName: 'Priya Patel', class: '10', section: 'A',
        feeName: 'Annual Tuition — Class 10', totalAmount: 85000, paidAmount: 50000, dueAmount: 35000,
        status: 'partial', dueDate: daysFromNow(30), paidAt: daysAgo(20), paymentMethod: 'upi',
        createdAt: daysAgo(90), updatedAt: daysAgo(20),
    },
    {
        id: 'fp-003', tenantId: TENANT, schoolId: SCHOOL,
        studentId: 'stu-003', studentName: 'Alex Student', class: '8', section: 'B',
        feeName: 'Annual Tuition — Class 8', totalAmount: 72000, paidAmount: 0, dueAmount: 72000,
        status: 'overdue', dueDate: dateOnly(5),
        createdAt: daysAgo(90), updatedAt: daysAgo(5),
    },
    {
        id: 'fp-004', tenantId: TENANT, schoolId: SCHOOL,
        studentId: 'stu-001', studentName: 'Rahul Sharma', class: '10', section: 'A',
        feeName: 'Transport Fee — Annual', totalAmount: 18000, paidAmount: 18000, dueAmount: 0,
        status: 'paid', dueDate: daysFromNow(45), paidAt: daysAgo(10), paymentMethod: 'cash',
        createdAt: daysAgo(60), updatedAt: daysAgo(10),
    },
    {
        id: 'fp-005', tenantId: TENANT, schoolId: SCHOOL,
        studentId: 'stu-004', studentName: 'Meera Krishnan', class: '12', section: 'A',
        feeName: 'Annual Tuition — Class 12', totalAmount: 95000, paidAmount: 0, dueAmount: 95000,
        status: 'pending', dueDate: daysFromNow(60),
        createdAt: daysAgo(30), updatedAt: daysAgo(30),
    },
];
export const INITIAL_REPORTS = [
    {
        id: 'rpt-001', tenantId: TENANT, schoolId: SCHOOL,
        type: 'fee_collection', title: 'Fee Collection Report — July 2025',
        generatedAt: daysAgo(3), generatedBy: 'Chief Accountant',
        summary: { totalCollected: 228000, payments: 12, partial: 2, outstanding: 167000 },
        createdAt: daysAgo(3),
    },
    {
        id: 'rpt-002', tenantId: TENANT, schoolId: SCHOOL,
        type: 'income_statement', title: 'Income Statement — Q1 2025-26',
        generatedAt: daysAgo(7), generatedBy: 'School Admin',
        summary: { totalIncome: 482000, totalExpense: 554500, netBalance: -72500 },
        createdAt: daysAgo(7),
    },
];
//# sourceMappingURL=mockData.js.map