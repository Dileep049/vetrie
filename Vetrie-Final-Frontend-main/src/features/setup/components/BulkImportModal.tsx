import { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui'
import { cn } from '@/utils/cn'

export interface BulkColumnDef {
  key: string
  label: string
  required?: boolean
}

export interface ParsedImportRow<T> {
  rowNumber: number
  raw: Record<string, string>
  parsed?: T
  errors: string[]
}

interface BulkImportModalProps<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  templateFilename: string
  sampleCsvContent: string
  columns: BulkColumnDef[]
  validateRow: (raw: Record<string, string>, rowIndex: number) => { parsed?: T; errors: string[] }
  onImport: (validRows: T[]) => void | Promise<void>
}

function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').trim()
  if (!clean) return []

  // Detect HTML table (.xls Excel export)
  if (/<table[\s>]/i.test(clean)) {
    try {
      const doc = new DOMParser().parseFromString(clean, 'text/html')
      const trs = Array.from(doc.querySelectorAll('tr'))
      return trs
        .map((tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent?.trim() ?? ''))
        .filter((r) => r.some(Boolean))
    } catch {
      // fall through
    }
  }

  const firstLine = clean.split(/\r?\n/)[0] ?? ''
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ','

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    const next = clean[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  return rows
}

function normalizeHeader(h: string) {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function BulkImportModal<T>({
  open,
  onOpenChange,
  title,
  description,
  templateFilename,
  sampleCsvContent,
  columns,
  validateRow,
  onImport,
}: BulkImportModalProps<T>) {
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState('')
  const [importing, setImporting] = useState(false)

  const parsedRows = useMemo<ParsedImportRow<T>[]>(() => {
    const grid = parseDelimitedText(rawText)
    if (grid.length < 2) return []

    const headers = grid[0].map(normalizeHeader)
    const keyByColIdx = new Map<number, string>()
    headers.forEach((h, idx) => {
      const match = columns.find(
        (c) => normalizeHeader(c.key) === h || normalizeHeader(c.label) === h,
      )
      if (match) keyByColIdx.set(idx, match.key)
    })

    return grid.slice(1).map((cells, idx) => {
      const raw: Record<string, string> = {}
      columns.forEach((c, cIdx) => {
        const mappedIdx = [...keyByColIdx.entries()].find(([, k]) => k === c.key)?.[0]
        raw[c.key] = (mappedIdx !== undefined ? cells[mappedIdx] : cells[cIdx]) ?? ''
      })
      const result = validateRow(raw, idx)
      return {
        rowNumber: idx + 2,
        raw,
        parsed: result.parsed,
        errors: result.errors,
      }
    })
  }, [rawText, columns, validateRow])

  const validRows = useMemo(
    () => parsedRows.filter((r) => r.errors.length === 0 && r.parsed !== undefined).map((r) => r.parsed!),
    [parsedRows],
  )
  const invalidCount = parsedRows.length - validRows.length

  const downloadTemplate = () => {
    const blob = new Blob([sampleCsvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = templateFilename
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    const text = await file.text()
    setRawText(text)
  }

  const handleConfirm = async () => {
    if (!validRows.length) return
    setImporting(true)
    try {
      await onImport(validRows)
      setRawText('')
      setFileName('')
      onOpenChange(false)
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[var(--color-secondary)]" />
            {title}
          </DialogTitle>
          <p className="text-sm text-[var(--color-muted)]">{description}</p>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3">
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-sm font-medium hover:border-[var(--color-primary)]">
                <Upload className="h-4 w-4 text-[var(--color-secondary)]" />
                <span>{fileName || 'Upload CSV / Excel (.csv, .tsv, .xls)'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,.xls"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
              </label>
              {rawText && (
                <Button size="sm" variant="ghost" onClick={() => { setRawText(''); setFileName('') }}>
                  Clear
                </Button>
              )}
            </div>
            <Button size="sm" variant="outline" onClick={downloadTemplate}>
              <Download className="h-4 w-4 mr-1.5" />
              Download Sample Template
            </Button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--color-muted)]">
              Or paste CSV / Excel rows directly (first row must be column headers: {columns.map((c) => c.label).join(', ')})
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={sampleCsvContent}
              className="w-full rounded-xl border border-[var(--color-input)] bg-[var(--color-card)] p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
            />
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--color-success)]">
                  <CheckCircle2 className="h-4 w-4" /> {validRows.length} valid row(s)
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--color-danger)]">
                    <AlertCircle className="h-4 w-4" /> {invalidCount} row(s) with validation errors (will be skipped)
                  </span>
                )}
              </div>

              <div className="max-h-64 overflow-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--color-background)] text-left text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Status</th>
                      {columns.map((c) => (
                        <th key={c.key} className="px-3 py-2">{c.label}</th>
                      ))}
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.map((row) => {
                      const ok = row.errors.length === 0
                      return (
                        <tr
                          key={row.rowNumber}
                          className={cn(
                            'border-t border-[var(--color-border)]',
                            !ok && 'bg-[var(--color-danger)]/5',
                          )}
                        >
                          <td className="px-3 py-2 tabular-nums text-[var(--color-muted)]">{row.rowNumber}</td>
                          <td className="px-3 py-2">
                            {ok ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--color-success)]/15 px-2 py-0.5 font-medium text-[var(--color-success)]">
                                Valid
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-[var(--color-danger)]/15 px-2 py-0.5 font-medium text-[var(--color-danger)]">
                                Error
                              </span>
                            )}
                          </td>
                          {columns.map((c) => (
                            <td key={c.key} className="px-3 py-2 max-w-[180px] truncate">
                              {row.raw[c.key] || '—'}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-[var(--color-danger)]">
                            {ok ? <span className="text-[var(--color-muted)]">OK</span> : row.errors.join('; ')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!validRows.length} isLoading={importing} onClick={handleConfirm}>
            Import {validRows.length} Valid Row{validRows.length === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
