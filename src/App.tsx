import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Upload,
  UserCheck,
} from 'lucide-react'
import { CombinedLinkCard } from './components/CombinedLinkCard'
import { DraftPreviewModal } from './components/DraftPreviewModal'
import { DropzoneUploader } from './components/DropzoneUploader'
import { MailTable } from './components/MailTable'
import type {
  ColumnMapping,
  CombinedPlacement,
  MailRow,
  MailStatus,
  WorkbookData,
} from './types/mail'
import {
  applyColumnMapping,
  buildExportWorkbookBuffer,
  buildSampleWorkbookBuffer,
  createSampleWorkbookData,
  detectColumnMapping,
  parsePastedSheetText,
  parseWorkbookBuffer,
} from './utils/excelParser'
import { buildGmailComposeAnalysis } from './utils/gmailLink'
import {
  clearWorkspaceStorage,
  loadWorkspace,
  saveWorkspace,
} from './utils/storage'

type StatusFilter = 'all' | MailStatus | 'invalid'

function triggerBlobDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function App() {
  const initialState = useMemo(() => loadWorkspace(), [])

  const [workbook, setWorkbook] = useState<WorkbookData | null>(
    () => initialState?.workbook ?? null,
  )
  const [activeSheet, setActiveSheet] = useState<string>(
    () => initialState?.activeSheet ?? '',
  )
  const [mapping, setMapping] = useState<ColumnMapping>(
    () =>
      initialState?.mapping ?? {
        emailCol: '',
        subjectCol: '',
        bodyCol: '',
        ccCol: '',
        bccCol: '',
      },
  )
  const [rows, setRows] = useState<MailRow[]>(() => initialState?.rows ?? [])
  const [accountHint, setAccountHint] = useState<string>(
    () => initialState?.accountHint ?? '',
  )
  const [combinedPlacement, setCombinedPlacement] =
    useState<CombinedPlacement>(() => initialState?.combinedPlacement ?? 'bcc')
  const [combinedSubject, setCombinedSubject] = useState<string>(
    () => initialState?.combinedSubject ?? '',
  )
  const [combinedBody, setCombinedBody] = useState<string>(
    () => initialState?.combinedBody ?? '',
  )

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [previewRowId, setPreviewRowId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  const headerFileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!workbook && rows.length === 0) return
    saveWorkspace({
      workbook,
      activeSheet,
      mapping,
      rows,
      accountHint,
      combinedPlacement,
      combinedSubject,
      combinedBody,
    })
  }, [
    workbook,
    activeSheet,
    mapping,
    rows,
    accountHint,
    combinedPlacement,
    combinedSubject,
    combinedBody,
  ])

  const loadWorkbookIntoState = (wb: WorkbookData, preferredSheet?: string) => {
    const sheetName =
      preferredSheet && wb.sheets[preferredSheet]
        ? preferredSheet
        : wb.sheetNames[0]
    const parsed = sheetName ? wb.sheets[sheetName] : undefined

    if (!parsed || parsed.headers.length === 0) {
      setErrorMessage(
        'No readable columns found in that sheet. Make sure row 1 has headers (like Gmail, Subject, Context).',
      )
      return
    }

    const detected = detectColumnMapping(parsed.headers, parsed.rows)
    const projected = applyColumnMapping(parsed.rows, detected)

    setErrorMessage(null)
    setWorkbook(wb)
    setActiveSheet(sheetName)
    setMapping(detected)
    setRows(projected)
    setSearchQuery('')
    setStatusFilter('all')

    const firstValid = projected.find((r) => r.subject.trim() || r.body.trim())
    setCombinedSubject(firstValid?.subject ?? '')
    setCombinedBody(firstValid?.body ?? '')
  }

  const handleFileSelected = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer()
      const wb = parseWorkbookBuffer(buffer, file.name)
      loadWorkbookIntoState(wb)
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Could not parse file: ${err.message}`
          : 'Could not read this Excel/CSV file.',
      )
    }
  }

  const handlePasteText = (text: string) => {
    try {
      const wb = parsePastedSheetText(text, 'Pasted Excel Rows')
      loadWorkbookIntoState(wb)
    } catch {
      setErrorMessage('Could not parse pasted text as a spreadsheet table.')
    }
  }

  const handleLoadSample = () => {
    loadWorkbookIntoState(createSampleWorkbookData())
  }

  const handleDownloadSample = () => {
    const buffer = buildSampleWorkbookBuffer()
    triggerBlobDownload(buffer, 'sample-gmail-sheet.xlsx')
  }

  const handleStartBlank = () => {
    const blankWorkbook: WorkbookData = {
      fileName: 'custom-gmail-sheet.xlsx',
      sheetNames: ['Drafts'],
      sheets: {
        Drafts: {
          sheetName: 'Drafts',
          headers: ['Gmail', 'Subject', 'Context', 'CC', 'BCC'],
          rows: [],
        },
      },
      loadedAt: Date.now(),
    }
    const defaultMapping: ColumnMapping = {
      emailCol: 'Gmail',
      subjectCol: 'Subject',
      bodyCol: 'Context',
      ccCol: 'CC',
      bccCol: 'BCC',
    }
    setErrorMessage(null)
    setWorkbook(blankWorkbook)
    setActiveSheet('Drafts')
    setMapping(defaultMapping)
    setRows([
      {
        id: `row-1-${Date.now()}`,
        rowIndex: 1,
        to: '',
        cc: '',
        bcc: '',
        subject: '',
        body: '',
        status: 'pending',
        selected: true,
        rawRow: { Gmail: '', Subject: '', Context: '', CC: '', BCC: '' },
      },
    ])
    setCombinedSubject('')
    setCombinedBody('')
  }

  const handleSheetChange = (sheetName: string) => {
    if (!workbook) return
    loadWorkbookIntoState(workbook, sheetName)
  }

  const handleMappingChange = (field: keyof ColumnMapping, column: string) => {
    const nextMapping = { ...mapping, [field]: column }
    setMapping(nextMapping)
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        to: nextMapping.emailCol ? (row.rawRow[nextMapping.emailCol] ?? '') : '',
        cc: nextMapping.ccCol ? (row.rawRow[nextMapping.ccCol] ?? '') : '',
        bcc: nextMapping.bccCol ? (row.rawRow[nextMapping.bccCol] ?? '') : '',
        subject: nextMapping.subjectCol
          ? (row.rawRow[nextMapping.subjectCol] ?? '')
          : '',
        body: nextMapping.bodyCol ? (row.rawRow[nextMapping.bodyCol] ?? '') : '',
      })),
    )
  }

  const handleUpdateRow = (
    id: string,
    field: 'to' | 'cc' | 'bcc' | 'subject' | 'body',
    value: string,
  ) => {
    const mapFieldKey: Record<typeof field, keyof ColumnMapping> = {
      to: 'emailCol',
      cc: 'ccCol',
      bcc: 'bccCol',
      subject: 'subjectCol',
      body: 'bodyCol',
    }

    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row
        const mappedHeader = mapping[mapFieldKey[field]]
        const nextRaw = mappedHeader
          ? { ...row.rawRow, [mappedHeader]: value }
          : row.rawRow
        return {
          ...row,
          [field]: value,
          rawRow: nextRaw,
        }
      }),
    )
  }

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${prev.length + 1}`,
        rowIndex: prev.length + 1,
        to: '',
        cc: '',
        bcc: '',
        subject: '',
        body: '',
        status: 'pending',
        selected: true,
        rawRow: {},
      },
    ])
  }

  const handleDeleteRow = (id: string) => {
    setRows((prev) =>
      prev
        .filter((r) => r.id !== id)
        .map((r, idx) => ({ ...r, rowIndex: idx + 1 })),
    )
  }

  const handleMarkDrafted = (id: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id && row.status === 'pending'
          ? { ...row, status: 'drafted' }
          : row,
      ),
    )
  }

  const handleCycleStatus = (id: string) => {
    const nextOrder: Record<MailStatus, MailStatus> = {
      pending: 'drafted',
      drafted: 'sent',
      sent: 'pending',
    }
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, status: nextOrder[row.status] } : row,
      ),
    )
  }

  const handleExportExcel = () => {
    const buffer = buildExportWorkbookBuffer(rows, accountHint)
    const baseName =
      workbook?.fileName.replace(/\.(xlsx|xls|xlsm|xlsb|ods|csv)$/i, '') ??
      'gmail-drafts'
    triggerBlobDownload(buffer, `${baseName}-with-links.xlsx`)
  }

  const handleResetWorkspace = () => {
    clearWorkspaceStorage()
    setWorkbook(null)
    setActiveSheet('')
    setRows([])
    setCombinedSubject('')
    setCombinedBody('')
    setErrorMessage(null)
  }

  const activeParsedSheet = workbook?.sheets[activeSheet]
  const headers = activeParsedSheet?.headers ?? []

  const stats = useMemo(() => {
    let validCount = 0
    let invalidCount = 0
    let draftedCount = 0
    let sentCount = 0

    for (const row of rows) {
      const analysis = buildGmailComposeAnalysis({
        to: row.to,
        cc: row.cc,
        bcc: row.bcc,
        subject: row.subject,
        body: row.body,
        accountHint,
      })
      if (analysis.hasRecipients && analysis.invalidRecipients.length === 0) {
        validCount++
      } else {
        invalidCount++
      }
      if (row.status === 'drafted') draftedCount++
      if (row.status === 'sent') sentCount++
    }

    return {
      total: rows.length,
      validCount,
      invalidCount,
      draftedCount,
      sentCount,
    }
  }, [rows, accountHint])

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter === 'invalid') {
        const analysis = buildGmailComposeAnalysis({
          to: row.to,
          cc: row.cc,
          bcc: row.bcc,
          subject: row.subject,
          body: row.body,
          accountHint,
        })
        if (analysis.hasRecipients && analysis.invalidRecipients.length === 0) {
          return false
        }
      } else if (statusFilter !== 'all' && row.status !== statusFilter) {
        return false
      }

      if (!query) return true
      return (
        row.to.toLowerCase().includes(query) ||
        row.subject.toLowerCase().includes(query) ||
        row.body.toLowerCase().includes(query) ||
        row.cc.toLowerCase().includes(query)
      )
    })
  }, [rows, statusFilter, searchQuery, accountHint])

  const allVisibleSelected =
    filteredRows.length > 0 && filteredRows.every((r) => r.selected)

  const handleToggleSelectAll = () => {
    const visibleIds = new Set(filteredRows.map((r) => r.id))
    const nextValue = !allVisibleSelected
    setRows((prev) =>
      prev.map((row) =>
        visibleIds.has(row.id) ? { ...row, selected: nextValue } : row,
      ),
    )
  }

  const handleToggleSelectRow = (id: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, selected: !row.selected } : row,
      ),
    )
  }

  const nextPendingDraft = useMemo(() => {
    const candidate = rows.find((row) => {
      if (row.status !== 'pending') return false
      const analysis = buildGmailComposeAnalysis({
        to: row.to,
        cc: row.cc,
        bcc: row.bcc,
        subject: row.subject,
        body: row.body,
        accountHint,
      })
      return analysis.hasRecipients
    })
    if (!candidate) return null
    return {
      row: candidate,
      analysis: buildGmailComposeAnalysis({
        to: candidate.to,
        cc: candidate.cc,
        bcc: candidate.bcc,
        subject: candidate.subject,
        body: candidate.body,
        accountHint,
      }),
    }
  }, [rows, accountHint])

  const previewRow = useMemo(
    () => rows.find((r) => r.id === previewRowId) ?? null,
    [rows, previewRowId],
  )

  const hasLoadedSheet = workbook !== null || rows.length > 0

  useEffect(() => {
    if (!hasLoadedSheet) return
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      const text = e.clipboardData?.getData('text/plain')
      if (text && text.includes('\t')) {
        e.preventDefault()
        try {
          const wb = parsePastedSheetText(text, 'Pasted Excel Rows')
          loadWorkbookIntoState(wb)
        } catch {
          setErrorMessage('Could not parse pasted text as a spreadsheet table.')
        }
      }
    }
    window.addEventListener('paste', handleGlobalPaste)
    return () => window.removeEventListener('paste', handleGlobalPaste)
  }, [hasLoadedSheet])

  return (
    <div
      className="min-h-screen flex flex-col bg-slate-50 text-slate-900 relative"
      onDragOver={(e) => {
        if (!hasLoadedSheet) return
        e.preventDefault()
        setIsDraggingFile(true)
      }}
      onDragLeave={(e) => {
        if (!hasLoadedSheet) return
        if (e.currentTarget === e.target) setIsDraggingFile(false)
      }}
      onDrop={(e) => {
        if (!hasLoadedSheet) return
        e.preventDefault()
        setIsDraggingFile(false)
        const file = e.dataTransfer.files?.[0]
        if (file) void handleFileSelected(file)
      }}
    >
      {isDraggingFile && hasLoadedSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-600/15 backdrop-blur-xs border-4 border-dashed border-blue-600 pointer-events-none">
          <div className="rounded-2xl bg-white px-6 py-4 shadow-xl border border-blue-200 text-center">
            <p className="text-base font-bold text-slate-900">
              Drop Excel file to replace current sheet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports .xlsx, .xls, and .csv
            </p>
          </div>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Mail className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  Sheet2Gmail
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              {workbook && (
                <p className="text-xs text-slate-500 truncate max-w-[260px]">
                  {workbook.fileName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={accountHint}
                onChange={(e) => setAccountHint(e.target.value)}
                placeholder="Gmail account (optional)"
                title="Optional: enter your Gmail address or account index (0, 1) if signed into multiple Gmail accounts"
                className="w-32 sm:w-44 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            {hasLoadedSheet && (
              <>
                <input
                  ref={headerFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.xlsm,.xlsb,.ods,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      void handleFileSelected(file)
                      e.target.value = ''
                    }
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => headerFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Sheet
                </button>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .xlsx
                </button>

                <button
                  type="button"
                  onClick={handleResetWorkspace}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer"
                  title="Close sheet and start over"
                  aria-label="Close sheet and start over"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-6">
        {!hasLoadedSheet ? (
          <DropzoneUploader
            onFileSelected={handleFileSelected}
            onPasteText={handlePasteText}
            onLoadSample={handleLoadSample}
            onDownloadSample={handleDownloadSample}
            onStartBlank={handleStartBlank}
            errorMessage={errorMessage}
          />
        ) : (
          <div className="space-y-5">
            {errorMessage && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            {/* Summary & Quick Next Draft Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-blue-600" />
                  <span className="font-semibold text-slate-900">
                    {stats.total} {stats.total === 1 ? 'Row' : 'Rows'}
                  </span>
                </div>
                <span className="text-slate-300">|</span>
                <span className="text-emerald-700 font-semibold">
                  {stats.validCount} Ready
                </span>
                {stats.invalidCount > 0 && (
                  <span className="text-amber-700 font-semibold">
                    {stats.invalidCount} Needs Email
                  </span>
                )}
                <span className="text-blue-700 font-medium">
                  {stats.draftedCount} Drafted
                </span>
                <span className="text-slate-600 font-medium">
                  {stats.sentCount} Sent
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </button>

                {nextPendingDraft && (
                  <a
                    href={nextPendingDraft.analysis.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleMarkDrafted(nextPendingDraft.row.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
                  >
                    Open Next Pending (#{nextPendingDraft.row.rowIndex})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Live Column Mapping & Filter Controls */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {workbook && workbook.sheetNames.length > 1 && (
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Worksheet
                    </label>
                    <select
                      value={activeSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                    >
                      {workbook.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Gmail / To Column
                  </label>
                  <select
                    value={mapping.emailCol}
                    onChange={(e) =>
                      handleMappingChange('emailCol', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Subject Column
                  </label>
                  <select
                    value={mapping.subjectCol}
                    onChange={(e) =>
                      handleMappingChange('subjectCol', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Context / Body Column
                  </label>
                  <select
                    value={mapping.bodyCol}
                    onChange={(e) =>
                      handleMappingChange('bodyCol', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    CC Column (Optional)
                  </label>
                  <select
                    value={mapping.ccCol}
                    onChange={(e) =>
                      handleMappingChange('ccCol', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    BCC Column (Optional)
                  </label>
                  <select
                    value={mapping.bccCol}
                    onChange={(e) =>
                      handleMappingChange('bccCol', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by Gmail, subject, or context..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      ['all', 'All'],
                      ['pending', 'Pending'],
                      ['drafted', 'Drafted'],
                      ['sent', 'Sent'],
                      ['invalid', 'Needs Fix'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === key
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Single Combined Link Card */}
            <CombinedLinkCard
              rows={rows}
              placement={combinedPlacement}
              onPlacementChange={setCombinedPlacement}
              subject={combinedSubject}
              onSubjectChange={setCombinedSubject}
              body={combinedBody}
              onBodyChange={setCombinedBody}
              onSyncFromFirstRow={() => {
                const source = rows.find((r) => r.selected) ?? rows[0]
                if (source) {
                  setCombinedSubject(source.subject)
                  setCombinedBody(source.body)
                }
              }}
              accountHint={accountHint}
            />

            {/* Real-Time Interactive Spreadsheet & Link Builder */}
            <MailTable
              rows={filteredRows}
              accountHint={accountHint}
              allSelected={allVisibleSelected}
              onToggleSelectAll={handleToggleSelectAll}
              onToggleSelectRow={handleToggleSelectRow}
              onUpdateRow={handleUpdateRow}
              onCycleStatus={handleCycleStatus}
              onMarkDrafted={handleMarkDrafted}
              onDeleteRow={handleDeleteRow}
              onPreviewRow={(row) => setPreviewRowId(row.id)}
            />
          </div>
        )}
      </main>

      <DraftPreviewModal
        row={previewRow}
        accountHint={accountHint}
        onClose={() => setPreviewRowId(null)}
        onMarkDrafted={handleMarkDrafted}
      />
    </div>
  )
}

export default App
