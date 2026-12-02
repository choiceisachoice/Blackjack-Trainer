import { LEGAL_META as M } from '../legal-meta'
import { CH_VAT_PERCENT } from '../../../services/pro-features'
import { legalDate, legalGoverningLaw, legalLocation, legalNumber } from '../legal-locale'
import type { LegalDoc } from '../legal-types'

/**
 * Nutzungsbedingungen — German translation of `terms-content.ts`.
 *
 * A translation for convenience; the English text is the binding one. Same
 * sections, same blocks, same facts — `legal-translations.test.ts` holds the
 * two together. Swiss spelling ("ss", never "ß"), like the rest of the German UI.
 */
export const TERMS_DE: LegalDoc = {
  title: 'Nutzungsbedingungen',
  intro: `Die Regeln für die Nutzung von ${M.productName}. Zuletzt aktualisiert am ${legalDate('de')}.`,
  sections: [
    {
      heading: '1. Vereinbarung',
      blocks: [
        `Indem du ein Konto erstellst oder ${M.productName} (den «Dienst») nutzt, stimmst du diesen Nutzungsbedingungen zu. Wenn du nicht einverstanden bist, nutze den Dienst bitte nicht.`,
        `Der Dienst wird von ${M.operator} mit Sitz in ${legalLocation('de')} betrieben.`,
      ],
    },
    {
      heading: '2. Was der Dienst ist — und was er nicht ist',
      blocks: [
        'Der Dienst ist ein Trainingswerkzeug zu Bildungszwecken, mit dem man die Blackjack-Basisstrategie und das Kartenzählen lernt. Das gesamte Spiel ist simuliert.',
        'Er ist kein Glücksspiel. Er bietet keine Einsätze um echtes Geld an, lässt dich weder Geld setzen noch gewinnen und ist weder ein Casino noch ein Glücksspielangebot. Kein Ergebnis im Dienst hat einen Geldwert.',
      ],
    },
    {
      heading: '3. Berechtigung',
      blocks: [
        `Du musst mindestens ${M.minimumAge} Jahre alt und in der Lage sein, eine verbindliche Vereinbarung einzugehen, um den Dienst zu nutzen.`,
      ],
    },
    {
      heading: '4. Dein Konto',
      blocks: [
        'Halte deine Zugangsdaten geheim und mache zutreffende Angaben. Du bist für die Aktivitäten unter deinem Konto verantwortlich. Teile uns umgehend mit, wenn du glaubst, dass ohne deine Erlaubnis darauf zugegriffen wurde.',
      ],
    },
    {
      heading: '5. Zulässige Nutzung',
      blocks: [
        'Der Dienst ist für deine persönliche, rechtmässige Nutzung bestimmt. Du verpflichtest dich, Folgendes zu unterlassen:',
        {
          list: [
            'den Dienst oder seine Inhalte weiterzuverkaufen, unterzulizenzieren oder kommerziell zu verwerten;',
            'den Quellcode oder die zugrunde liegenden Daten zu kopieren, automatisiert auszulesen (Scraping), zurückzuentwickeln oder deren Extraktion zu versuchen, ausser soweit das Gesetz es ausdrücklich erlaubt;',
            'den Dienst oder seine Sicherheit zu stören, zu überlasten oder zu beeinträchtigen;',
            'den Dienst zu nutzen, um gegen das Gesetz oder die Rechte einer anderen Person zu verstossen.',
          ],
        },
      ],
    },
    {
      heading: '6. Kostenlose Nutzung und Pro-Abo',
      blocks: [
        'Der Dienst hat eine kostenlose Stufe und ein kostenpflichtiges Abo «Pro». Pro wird monatlich oder jährlich über unseren Zahlungsdienstleister Stripe abgerechnet und verlängert sich automatisch, bis du kündigst.',
        'Du kannst jederzeit in deinem Konto kündigen; dein Pro-Zugang bleibt bis zum Ende des Zeitraums bestehen, den du bereits bezahlt hast. Wir können Preise oder Funktionen ändern und werden wesentliche Änderungen mit angemessener Frist ankündigen, bevor sie dich betreffen.',
      ],
    },
    {
      // The statutory withdrawal information (Art. 6(1)(h) + Annex I CRD /
      // Anlage 1 und 2 EGBGB). Wording verified by the owner's advisor; the
      // button label is quoted exactly as the account page labels it.
      heading: '7. Widerrufsrecht (Verbraucher in der EU/im EWR)',
      blocks: [
        'Wenn du Verbraucher mit Wohnsitz in der Europäischen Union (EU) oder im Europäischen Wirtschaftsraum (EWR) bist, hast du das nachstehende gesetzliche Widerrufsrecht. Für Kundinnen und Kunden mit Wohnsitz anderswo gilt der letzte Absatz dieses Abschnitts.',
        `Widerrufsrecht: Du hast das Recht, binnen 14 Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt 14 Tage ab dem Tag des Vertragsabschlusses. Um dein Widerrufsrecht auszuüben, musst du uns (${M.operator}, ${legalLocation('de')}, ${M.contactEmail}) mittels einer eindeutigen Erklärung, zum Beispiel per E-Mail, über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Am einfachsten geht das mit der Schaltfläche «Vertrag widerrufen» in deinem Konto; du kannst auch das unten stehende Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest. Den Eingang deines Widerrufs bestätigen wir dir unverzüglich per E-Mail.`,
        'Folgen des Widerrufs: Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, unverzüglich und spätestens binnen 14 Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet. Mit dem Widerruf enden dein Abo und dein Pro-Zugang.',
        'Hast du verlangt, dass Pro während der Widerrufsfrist beginnen soll, so hast du uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem du uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichtest, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht. Wir berechnen ihn tageweise: Preis des bezahlten Zeitraums × genutzte Tage ÷ Tage dieses Zeitraums, wobei jeder angefangene Tag als genutzter Tag zählt; den Rest erhältst du zurück. Beispiel: Ein Jahresabo für USD 79, das nach 13 Tagen widerrufen wird, wird mit USD 79 × (1 − 13/365) = USD 76.19 erstattet. Diesen Betrag schuldest du nur, wenn du vor dem Bezahlen beim Checkout ausdrücklich verlangt hast, dass dein Pro-Zugang sofort beginnt, und bestätigt hast, dass du bei einem Widerruf die genutzte Zeit bezahlst; andernfalls erhältst du den vollen Betrag zurück.',
        'Muster-Widerrufsformular (Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)',
        {
          list: [
            `An ${M.operator}, ${legalLocation('de')}, ${M.contactEmail}:`,
            'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*):',
            'Bestellt am (*)/erhalten am (*):',
            'Name des/der Verbraucher(s):',
            'Anschrift des/der Verbraucher(s):',
            'Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier):',
            'Datum:',
          ],
        },
        '(*) Unzutreffendes streichen.',
        'Kundinnen und Kunden ausserhalb der EU/des EWR: Wenn du nicht Verbraucher mit Wohnsitz in der EU oder im EWR bist — insbesondere wenn du in der Schweiz wohnst —, hast du kein gesetzliches Widerrufsrecht. Du kannst dein Abo jederzeit auf das Ende des bereits bezahlten Zeitraums kündigen (Abschnitt 6); bereits geleistete Zahlungen werden nicht erstattet.',
      ],
    },
    {
      heading: '8. Preise, Währung und MWST',
      blocks: [
        'Alle Preise, die auf dieser Website und im Dienst angezeigt werden, sind in US-Dollar (USD) angegeben und sind Endpreise für Konsumentinnen und Konsumenten: Der angezeigte Betrag ist der Betrag, der in US-Dollar belastet wird. Beim Bezahlen kommt nichts hinzu. Lautet deine Karte oder dein Zahlungskonto auf eine andere Währung, rechnet deine Bank oder dein Zahlungsanbieter den Betrag um und kann dafür eine eigene Gebühr verlangen; auf diese Umrechnung haben wir keinen Einfluss.',
        `Für Kundinnen und Kunden in der Schweiz enthalten diese Preise die Schweizer Mehrwertsteuer (MWST) zum jeweils geltenden gesetzlichen Satz (derzeit ${legalNumber('de', CH_VAT_PERCENT)} %). Die MWST ist im angezeigten Preis enthalten und wird auf deiner Rechnung und deinem Zahlungsbeleg separat ausgewiesen.`,
        'Der Dienst wird Privatpersonen angeboten. Die Preise werden deshalb inklusive MWST angegeben und nie exklusive MWST.',
        'Falls an deinem Wohnort ausserhalb der Schweiz Steuern oder Abgaben anfallen, liegen diese in deiner Verantwortung.',
      ],
    },
    {
      heading: '9. Keine Finanz- oder Glücksspielberatung',
      blocks: [
        'Alles, was der Dienst zeigt — einschliesslich Strategietabellen, Vorschlägen zur Einsatzspanne (Bet Spread) und Bankroll-Zahlen —, dient ausschliesslich der Bildung. Es ist keine Finanz-, Anlage- oder Glücksspielberatung und garantiert kein Ergebnis. Jede Entscheidung, die du über echtes Glücksspiel triffst, ist allein deine eigene.',
        'Spiele nur, wenn es an deinem Aufenthaltsort legal ist, nur mit Geld, dessen Verlust du dir leisten kannst, und verantwortungsbewusst.',
      ],
    },
    {
      heading: '10. Kartenzählen und Casinos',
      blocks: [
        'Karten im Kopf zu zählen ist legal — es ist Denken. Casinos sind jedoch private Unternehmen, die ihre eigenen Regeln festlegen und das Spiel verweigern oder einschränken können. Wir stehen mit keinem Casino in Verbindung und sind nicht dafür verantwortlich, wie ein Casino dich behandelt.',
      ],
    },
    {
      heading: '11. Geistiges Eigentum',
      blocks: [
        'Der Dienst, seine Inhalte und seine Gestaltung gehören dem Betreiber oder dessen Lizenzgebern. Wir räumen dir ein beschränktes, persönliches, nicht übertragbares Recht ein, den Dienst gemäss diesen Nutzungsbedingungen zu nutzen; weitere Rechte werden nicht eingeräumt.',
      ],
    },
    {
      heading: '12. Gewährleistungsausschluss',
      blocks: [
        'Der Dienst wird «wie besehen» und «wie verfügbar» bereitgestellt. Wir gewährleisten nicht, dass er ununterbrochen oder fehlerfrei funktioniert oder dass seine Inhalte für einen bestimmten Zweck vollständig oder richtig sind.',
      ],
    },
    {
      heading: '13. Haftungsbeschränkung',
      blocks: [
        'Soweit gesetzlich zulässig, haftet der Betreiber nicht für indirekte, beiläufige oder Folgeschäden und nicht für Glücksspielverluste, die aus deiner Nutzung des Dienstes entstehen. Nichts in diesen Nutzungsbedingungen beschränkt eine Haftung, die von Gesetzes wegen nicht beschränkt werden kann.',
      ],
    },
    {
      heading: '14. Sperrung und Beendigung',
      blocks: [
        'Du kannst die Nutzung des Dienstes jederzeit einstellen und dein Konto löschen. Wir können deinen Zugang sperren oder beenden, wenn du gegen diese Nutzungsbedingungen verstösst oder den Dienst missbrauchst.',
      ],
    },
    {
      heading: '15. Änderungen dieser Nutzungsbedingungen',
      blocks: [
        'Wir können diese Nutzungsbedingungen aktualisieren. In diesem Fall aktualisieren wir diese Seite und ihr Datum, und die fortgesetzte Nutzung nach einer Änderung bedeutet, dass du die aktualisierten Nutzungsbedingungen annimmst.',
      ],
    },
    {
      heading: '16. Anwendbares Recht',
      blocks: [
        `Diese Nutzungsbedingungen unterstehen ${legalGoverningLaw('de')}; zwingende Konsumentenschutzbestimmungen, die dir an deinem Wohnort zustehen, bleiben davon unberührt.`,
      ],
    },
    {
      heading: '17. Kontakt',
      blocks: [
        `Fragen zu diesen Nutzungsbedingungen: ${M.contactEmail}.`,
      ],
    },
  ],
}
