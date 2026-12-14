/**
 * The practice reminder: what the two mails say, and when a failed one is
 * tried again.
 *
 * Pure, so the wording is tested without Deno, Resend or a database. Who is
 * due is decided in the database (`claim_practice_reminders`);
 * `practice-reminder/index.ts` is the wiring.
 */

/** The languages the mail exists in — the site's seven. */
export const REMINDER_LOCALES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'tr'] as const

/** One of {@link REMINDER_LOCALES}. */
export type ReminderLocale = (typeof REMINDER_LOCALES)[number]

/** One person the database says is due. */
export interface DueReminder {
  user_id: string
  email: string
  locale: string
  token: string
  /** 1: after five days. 2: after fourteen, the last one. */
  stage: number
  previous_sent_at: string | null
  previous_stage: number | null
}

const SITE = 'https://black-jack-training.com'

/** Who sends it, as a commercial mail has to say. The same in every language. */
const SENDER = 'Impact Trading & Consulting GmbH, Neuhausweg 5, 8810 Horgen, Switzerland'

interface Copy {
  hello: string
  first: { subject: string; text: string }
  last: { subject: string; text: string }
  open: string
  why: string
  stop: string
}

const COPY: Record<ReminderLocale, Copy> = {
  en: {
    hello: 'Hello,',
    first: {
      subject: 'Five minutes to keep your blackjack sharp',
      text: 'You have not practiced for a few days. The right plays and the count fade quietly when they are not used, and one short round brings them back.',
    },
    last: {
      subject: 'Your training plan is still where you left it',
      text: 'It has been two weeks since your last practice. Your progress is saved, and your plan goes on at the exact step where you stopped.\n\nThis is the last reminder for now. You will only get another one after you have practiced again.',
    },
    open: 'Continue your plan:',
    why: 'You receive this email because you switched on practice reminders in your Blackjack Trainer account.',
    stop: 'Switch them off:',
  },
  de: {
    hello: 'Hallo,',
    first: {
      subject: 'Fünf Minuten, damit dein Blackjack sitzt',
      text: 'Du hast ein paar Tage nicht geübt. Die richtigen Züge und das Zählen verblassen leise, wenn man sie nicht braucht, und eine kurze Runde holt sie zurück.',
    },
    last: {
      subject: 'Dein Trainingsplan wartet dort, wo du aufgehört hast',
      text: 'Seit deinem letzten Training sind zwei Wochen vergangen. Dein Fortschritt ist gespeichert, und dein Plan geht genau bei dem Schritt weiter, bei dem du aufgehört hast.\n\nDas ist vorerst die letzte Erinnerung. Die nächste kommt erst, nachdem du wieder geübt hast.',
    },
    open: 'Plan fortsetzen:',
    why: 'Du erhältst diese E-Mail, weil du in deinem Konto bei Blackjack Trainer die Übungs-Erinnerung eingeschaltet hast.',
    stop: 'Ausschalten:',
  },
  fr: {
    hello: 'Bonjour,',
    first: {
      subject: 'Cinq minutes pour garder la main au blackjack',
      text: 'Votre dernier entraînement remonte à quelques jours. Les bons coups et le comptage s’effacent doucement quand on ne s’en sert pas, et une courte partie suffit à les retrouver.',
    },
    last: {
      subject: 'Votre plan d’entraînement vous attend',
      text: 'Deux semaines ont passé depuis votre dernier entraînement. Votre progression est enregistrée et votre plan reprend exactement à l’étape où vous en étiez.\n\nC’est le dernier rappel pour le moment. Le prochain ne viendra qu’après un nouvel entraînement.',
    },
    open: 'Reprendre votre plan :',
    why: 'Vous recevez cet e-mail parce que vous avez activé les rappels d’entraînement dans votre compte Blackjack Trainer.',
    stop: 'Les désactiver :',
  },
  it: {
    hello: 'Ciao,',
    first: {
      subject: 'Cinque minuti per tenere in forma il tuo blackjack',
      text: 'Non ti alleni da qualche giorno. Le mosse giuste e il conteggio svaniscono piano quando non si usano, e basta un giro breve per ritrovarli.',
    },
    last: {
      subject: 'Il tuo piano di allenamento è dove l’hai lasciato',
      text: 'Sono passate due settimane dal tuo ultimo allenamento. I tuoi progressi sono salvati e il piano riparte esattamente dal passo in cui eri.\n\nPer ora questo è l’ultimo promemoria. Il prossimo arriverà solo dopo un nuovo allenamento.',
    },
    open: 'Continua il piano:',
    why: 'Ricevi questa e-mail perché hai attivato i promemoria di allenamento nel tuo account Blackjack Trainer.',
    stop: 'Disattivali:',
  },
  es: {
    hello: 'Hola:',
    first: {
      subject: 'Cinco minutos para mantener tu blackjack en forma',
      text: 'Llevas unos días sin practicar. Las jugadas correctas y el conteo se van borrando poco a poco cuando no se usan, y una ronda corta los trae de vuelta.',
    },
    last: {
      subject: 'Tu plan de entrenamiento sigue donde lo dejaste',
      text: 'Han pasado dos semanas desde tu última práctica. Tu progreso está guardado y tu plan continúa exactamente en el paso donde lo dejaste.\n\nEste es el último recordatorio por ahora. El siguiente solo llegará cuando hayas practicado de nuevo.',
    },
    open: 'Continúa tu plan:',
    why: 'Recibes este correo porque activaste los recordatorios de práctica en tu cuenta de Blackjack Trainer.',
    stop: 'Desactivarlos:',
  },
  pt: {
    hello: 'Olá,',
    first: {
      subject: 'Cinco minutos para manter o seu blackjack em forma',
      text: 'Há alguns dias que não pratica. As jogadas certas e a contagem vão-se apagando quando não são usadas, e uma ronda curta traz tudo de volta.',
    },
    last: {
      subject: 'O seu plano de treino está onde o deixou',
      text: 'Passaram duas semanas desde o seu último treino. O seu progresso está guardado e o plano continua exatamente no passo em que parou.\n\nEste é o último lembrete por agora. O próximo só chegará depois de voltar a praticar.',
    },
    open: 'Continuar o plano:',
    why: 'Recebe este e-mail porque ativou os lembretes de treino na sua conta Blackjack Trainer.',
    stop: 'Desativar:',
  },
  tr: {
    hello: 'Merhaba,',
    first: {
      subject: 'Blackjack bilginizi taze tutmak için beş dakika',
      text: 'Birkaç gündür pratik yapmadınız. Doğru hamleler ve kart sayma kullanılmayınca yavaşça silinir; kısa bir tur onları geri getirir.',
    },
    last: {
      subject: 'Antrenman planınız bıraktığınız yerde duruyor',
      text: 'Son antrenmanınızın üzerinden iki hafta geçti. İlerlemeniz kayıtlı ve planınız tam bıraktığınız adımdan devam ediyor.\n\nBu, şimdilik son hatırlatma. Bir sonraki ancak yeniden pratik yaptıktan sonra gelir.',
    },
    open: 'Planınıza devam edin:',
    why: 'Bu e-postayı, Blackjack Trainer hesabınızda antrenman hatırlatmalarını açtığınız için alıyorsunuz.',
    stop: 'Kapatmak için:',
  },
}

/** The stored language, or English for anything unknown. */
export function reminderLocale(raw: unknown): ReminderLocale {
  return typeof raw === 'string' && (REMINDER_LOCALES as readonly string[]).includes(raw) ? (raw as ReminderLocale) : 'en'
}

/** A page of the site in one language. */
const pageUrl = (locale: ReminderLocale, path: string): string => `${SITE}${locale === 'en' ? '' : `/${locale}`}${path}`

/**
 * The page that switches the reminder off, without a sign-in. The token sits
 * behind the `#`, so no server log and no visit statistic ever holds it.
 */
export function stopPageUrl(locale: ReminderLocale, token: string): string {
  return `${pageUrl(locale, '/reminder-off')}#${token}`
}

/** Subject and text of the mail for one person. */
export function composeReminder(due: Pick<DueReminder, 'locale' | 'token' | 'stage'>): { subject: string; text: string } {
  const locale = reminderLocale(due.locale)
  const c = COPY[locale]
  const m = due.stage >= 2 ? c.last : c.first
  return {
    subject: m.subject,
    text: [
      c.hello, '',
      m.text, '',
      c.open, pageUrl(locale, '/app'), '',
      'Blackjack Trainer', '',
      '--',
      c.why,
      c.stop, stopPageUrl(locale, due.token), '',
      SENDER,
    ].join('\n'),
  }
}

/**
 * The headers behind the "unsubscribe" button mail programs show next to the
 * sender (RFC 8058): they POST to the address themselves, without a page.
 *
 * @param functionUrl - This Edge Function's public address
 * @param token - The person's unsubscribe token
 */
export function unsubscribeHeaders(functionUrl: string, token: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${functionUrl}?stop=${token}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  }
}

/** The token in a one-click unsubscribe call, or null if it is not one. */
export function stopTokenFrom(url: string): string | null {
  const t = new URL(url).searchParams.get('stop')
  return t && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t) ? t : null
}

/**
 * Whether a mail that did not go out should be tried again tomorrow.
 *
 * Yes when the mail service was unreachable, over its limit or not set up
 * right; no when it refused this mail (a dead address would otherwise be
 * tried every day for ever).
 *
 * @param status - Resend's HTTP status, or null when there was no answer
 */
export function shouldRetry(status: number | null): boolean {
  return status === null || status === 401 || status === 403 || status === 429 || status >= 500
}
