import { useTranslation } from 'react-i18next'

/** Props of {@link ToolHeader}. */
export interface ToolHeaderProps {
  /** The page's `<h1>`. */
  title: string
  /** Two or three sentences under it: what the tool does. */
  intro: string
}

/**
 * The heading of a free tool page: the "free, no account" line, the `<h1>`
 * and the sentences that say what the tool does — the words a search result
 * promised, before the tool itself.
 */
export function ToolHeader({ title, intro }: ToolHeaderProps) {
  const { t } = useTranslation()
  return (
    <header data-testid="tool-header">
      <p data-tool-eyebrow className="text-[0.6875rem] sm:text-xs font-semibold tracking-[0.18em] uppercase text-gold">{t('tools.free')}</p>
      <h1 className="mt-2 text-[1.75rem] sm:text-3xl lg:text-[2rem] font-extrabold tracking-tight leading-tight text-balance text-gold-gradient">{title}</h1>
      <p data-tool-intro className="mt-2.5 text-[0.95rem] text-content/65 leading-relaxed max-w-[60ch]">{intro}</p>
    </header>
  )
}
