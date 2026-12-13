import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Loader2, Trash2 } from 'lucide-react'
import { ModalBackdrop } from '../common/ModalBackdrop'

/**
 * The question asked before the training history is deleted.
 *
 * It was `window.confirm`: the browser's own box, light on a dark app, with
 * its buttons in the browser's language rather than the app's — for the one
 * action in the area that cannot be taken back. Built like
 * `UnsavedSignOutDialog`: keeping is the default and holds the focus, Escape
 * and a click beside the dialog both mean "keep", and the wording says
 * exactly what goes and what stays. The backdrop holds the keyboard inside
 * and hands the focus back on close.
 *
 * Rendered into the body, so no blurred ancestor becomes the containing block
 * of the backdrop.
 *
 * @param busy - The deletion is running: both answers are locked
 * @param onKeep - "Keep it" — also Escape and the backdrop
 * @param onDelete - "Delete history"
 */
export function ConfirmDeleteHistoryDialog({ busy = false, onKeep, onDelete }: {
  busy?: boolean
  onKeep: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const keepRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { keepRef.current?.focus() }, [])

  return createPortal(
    <ModalBackdrop onClose={busy ? () => {} : onKeep} z="z-[60]" testId="delete-history-backdrop">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-history-title"
        aria-describedby="delete-history-body"
        data-testid="delete-history-dialog"
        onClick={e => e.stopPropagation()}
        className="surface w-full max-w-md p-6 flex flex-col gap-4"
      >
        <div className="flex items-start gap-3">
          <span className="grid place-items-center w-10 h-10 rounded-xl bg-error/10 text-error shrink-0">
            <Trash2 size={20} aria-hidden />
          </span>
          <div>
            <h2 id="delete-history-title" className="text-lg font-semibold">
              {t('analytics.resetDialog.title')}
            </h2>
            <p id="delete-history-body" className="mt-1 text-sm text-content/60">
              {t('analytics.resetDialog.body')}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            ref={keepRef}
            onClick={onKeep}
            disabled={busy}
            data-testid="delete-history-keep"
            className="px-4 py-2.5 rounded-xl font-semibold cursor-pointer
              border border-white/12 text-content hover:border-gold/55 transition-colors
              disabled:opacity-50 disabled:cursor-default"
          >
            {t('analytics.resetDialog.keep')}
          </button>
          <button
            onClick={onDelete}
            disabled={busy}
            data-testid="delete-history-confirm"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold cursor-pointer
              bg-error text-white hover:brightness-110 transition
              disabled:opacity-50 disabled:cursor-default"
          >
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {t('analytics.resetDialog.confirm')}
          </button>
        </div>
      </div>
    </ModalBackdrop>,
    document.body,
  )
}
