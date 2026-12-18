import { useRef, useState } from 'react'
import {
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react'

interface DropzoneUploaderProps {
  onFileSelected: (file: File) => void
  onPasteText: (text: string) => void
  onLoadSample: () => void
  onDownloadSample: () => void
  onStartBlank: () => void
  errorMessage: string | null
}

export function DropzoneUploader({
  onFileSelected,
  onPasteText,
  onLoadSample,
  onDownloadSample,
  onStartBlank,
  errorMessage,
}: DropzoneUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [showPasteBox, setShowPasteBox] = useState(false)
  const [pastedText, setPastedText] = useState('')

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      onFileSelected(file)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onFileSelected(file)
      e.target.value = ''
    }
  }

  const handleSubmitPaste = () => {
    if (!pastedText.trim()) return
    onPasteText(pastedText)
    setPastedText('')
    setShowPasteBox(false)
  }

  return (
    <div className="mx-auto max-w-4xl py-8 px-4">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-medium text-blue-700 mb-4">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Real-Time Excel to Gmail Draft Link Builder
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Turn any Excel sheet into direct Gmail draft links
        </h1>
        <p className="mt-3 text-base text-slate-600 max-w-2xl mx-auto">
          Upload your Excel or CSV file containing Gmail addresses, subjects,
          and context. Click any generated link to redirect straight into Gmail
          with your exact mail drafted and ready to send.
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onPaste={(e) => {
          const text = e.clipboardData?.getData('text/plain')
          if (text && (text.includes('\t') || text.includes('\n'))) {
            e.preventDefault()
            onPasteText(text)
          }
        }}
        tabIndex={0}
        className={`relative rounded-2xl border-2 border-dashed p-10 text-center transition-all outline-none focus:ring-2 focus:ring-blue-500/40 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
            : 'border-slate-300 bg-white hover:border-slate-400 shadow-sm'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.xlsm,.xlsb,.ods,.csv"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload Excel or CSV file"
        />

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-4">
          <FileSpreadsheet className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-semibold text-slate-900">
          Drop your Excel sheet here
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Supports <code className="text-slate-700">.xlsx</code>,{' '}
          <code className="text-slate-700">.xls</code>,{' '}
          <code className="text-slate-700">.csv</code>, or press{' '}
          <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">
            Ctrl+V
          </kbd>{' '}
          to paste cells directly from Excel / Google Sheets
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 transition-colors cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Choose Excel File
          </button>

          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste Table Data
          </button>

          <button
            type="button"
            onClick={onStartBlank}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Start Blank Sheet
          </button>
        </div>

        {errorMessage && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        {showPasteBox && (
          <div className="mt-6 text-left rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
              Paste copied rows from Excel or Google Sheets (with header row)
            </label>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={5}
              placeholder={
                'Gmail\tSubject\tContext\nalice@gmail.com\tWeekly Sync\tHi Alice, sharing our agenda...'
              }
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-mono text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitPaste}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                Parse & Build Links
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Want to test right away?
            </p>
            <p className="text-xs text-slate-500">
              Load our interactive 3-row sample or download a ready-to-edit{' '}
              <code>.xlsx</code> template.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onDownloadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample .xlsx
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Load Sample Sheet
          </button>
        </div>
      </div>
    </div>
  )
}
