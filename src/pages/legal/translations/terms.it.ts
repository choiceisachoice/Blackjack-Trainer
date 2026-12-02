import { LEGAL_META as M } from '../legal-meta'
import { CH_VAT_PERCENT } from '../../../services/pro-features'
import { legalDate, legalGoverningLaw, legalLocation, legalNumber } from '../legal-locale'
import type { LegalDoc } from '../legal-types'

/**
 * Condizioni d’uso — Italian translation of `terms-content.ts`.
 *
 * A translation for convenience; the English text is the binding one. Same
 * sections, same blocks, same facts — `legal-translations.test.ts` holds the
 * two together.
 */
export const TERMS_IT: LegalDoc = {
  title: 'Condizioni d’uso',
  intro: `Le regole per l’utilizzo di ${M.productName}. Ultimo aggiornamento: ${legalDate('it')}.`,
  sections: [
    {
      heading: '1. Accordo',
      blocks: [
        `Creando un account o utilizzando ${M.productName} (il «Servizio»), accetti le presenti Condizioni. Se non sei d’accordo, ti preghiamo di non utilizzare il Servizio.`,
        `Il Servizio è gestito da ${M.operator}, con sede in ${legalLocation('it')}.`,
      ],
    },
    {
      heading: '2. Che cos’è il Servizio — e che cosa non è',
      blocks: [
        'Il Servizio è uno strumento di allenamento a scopo didattico per imparare la strategia di base del blackjack e il conteggio delle carte. Tutto il gioco è simulato.',
        'Non è gioco d’azzardo. Non offre scommesse con denaro reale, non ti consente di puntare né di vincere denaro e non è un casinò né un servizio di gioco d’azzardo. Nessun risultato ottenuto nel Servizio ha valore monetario.',
      ],
    },
    {
      heading: '3. Requisiti',
      blocks: [
        `Per utilizzare il Servizio devi avere almeno ${M.minimumAge} anni ed essere in grado di concludere un accordo vincolante.`,
      ],
    },
    {
      heading: '4. Il tuo account',
      blocks: [
        'Mantieni riservati i tuoi dati di accesso e fornisci informazioni corrette. Sei responsabile dell’attività svolta con il tuo account. Comunicaci tempestivamente se ritieni che qualcuno vi abbia avuto accesso senza la tua autorizzazione.',
      ],
    },
    {
      heading: '5. Uso consentito',
      blocks: [
        'Il Servizio è destinato al tuo uso personale e lecito. Ti impegni a non:',
        {
          list: [
            'rivendere, concedere in sublicenza o sfruttare commercialmente il Servizio o i suoi contenuti;',
            'copiare, estrarre in modo automatizzato (scraping), decompilare o tentare di estrarre il codice sorgente o i dati sottostanti, salvo nei casi in cui la legge lo consenta espressamente;',
            'disturbare, sovraccaricare o interferire con il Servizio o con la sua sicurezza;',
            'utilizzare il Servizio per violare la legge o i diritti di un’altra persona.',
          ],
        },
      ],
    },
    {
      heading: '6. Piano gratuito e abbonamento Pro',
      blocks: [
        'Il Servizio prevede un piano gratuito e un abbonamento a pagamento «Pro». Pro è fatturato mensilmente o annualmente tramite il nostro fornitore di servizi di pagamento, Stripe, e si rinnova automaticamente finché non lo disdici.',
        'Puoi disdire in qualsiasi momento dal tuo account; il tuo accesso Pro prosegue fino alla fine del periodo che hai già pagato. Possiamo modificare prezzi o funzionalità e daremo un ragionevole preavviso delle modifiche sostanziali prima che ti riguardino.',
      ],
    },
    {
      // The statutory withdrawal information (Art. 6(1)(h) + Annex I CRD /
      // Anlage 1 und 2 EGBGB). Wording verified by the owner's advisor; the
      // button label is quoted exactly as the account page labels it.
      heading: '7. Diritto di recesso (consumatori nell’UE/nel SEE)',
      blocks: [
        'Se sei un consumatore residente nell’Unione europea (UE) o nello Spazio economico europeo (SEE), hai il diritto di recesso previsto dalla legge descritto qui sotto. Per i clienti residenti altrove vale l’ultimo paragrafo di questa sezione.',
        `Diritto di recesso: Hai il diritto di recedere dal presente contratto, senza indicarne le ragioni, entro 14 giorni. Il periodo di recesso scade dopo 14 giorni dal giorno della conclusione del contratto. Per esercitare il diritto di recesso, sei tenuto a informarci (${M.operator}, ${legalLocation('it')}, ${M.contactEmail}) della tua decisione di recedere dal presente contratto tramite una dichiarazione esplicita, per esempio via e-mail. Il modo più semplice è il pulsante «Recedi dal contratto» nel tuo account; puoi anche utilizzare il modulo tipo di recesso qui sotto, ma non è obbligatorio. Per rispettare il termine di recesso, è sufficiente che tu invii la comunicazione relativa all’esercizio del diritto di recesso prima della scadenza del periodo di recesso. Confermiamo senza ritardo il ricevimento del tuo recesso via e-mail.`,
        'Effetti del recesso: Se recedi dal presente contratto, ti saranno rimborsati tutti i pagamenti che hai effettuato a nostro favore senza indebito ritardo e comunque entro 14 giorni dal giorno in cui siamo informati della tua decisione di recedere dal presente contratto. Detti rimborsi saranno effettuati utilizzando lo stesso mezzo di pagamento da te usato per la transazione iniziale, salvo che tu non abbia espressamente convenuto altrimenti; in ogni caso, non dovrai sostenere alcun costo quale conseguenza di tale rimborso. Con il recesso terminano il tuo abbonamento e il tuo accesso Pro.',
        'Se hai chiesto che Pro iniziasse durante il periodo di recesso, sei tenuto a pagarci un importo proporzionale a quanto fornito fino al momento in cui ci hai comunicato il recesso dal presente contratto, rispetto a tutte le prestazioni previste dal contratto. Lo calcoliamo a giorni: prezzo del periodo pagato × giorni utilizzati ÷ giorni di quel periodo, contando come utilizzato ogni giorno iniziato; il resto ti viene rimborsato. Esempio: un abbonamento annuale da USD 79, da cui si recede dopo 13 giorni, viene rimborsato con USD 79 × (1 − 13/365) = USD 76.19. Devi questo importo solo se, prima di pagare, hai chiesto espressamente al checkout che il tuo accesso Pro iniziasse subito e hai riconosciuto di pagare il periodo utilizzato in caso di recesso; altrimenti ricevi il rimborso completo.',
        'Modulo tipo di recesso (compila e restituisci il presente modulo solo se desideri recedere dal contratto):',
        {
          list: [
            `Destinatario: ${M.operator}, ${legalLocation('it')}, ${M.contactEmail}`,
            'Con la presente io/noi (*) notifichiamo il recesso dal mio/nostro (*) contratto di vendita dei seguenti beni (*)/di prestazione del seguente servizio (*):',
            'Ordinato il (*)/ricevuto il (*):',
            'Nome del/dei consumatore(i):',
            'Indirizzo del/dei consumatore(i):',
            'Firma del/dei consumatore(i) (solo se il presente modulo è notificato in versione cartacea):',
            'Data:',
          ],
        },
        '(*) Cancellare la dicitura inutile.',
        'Clienti fuori dall’UE/dal SEE: Se non sei un consumatore residente nell’UE o nel SEE — in particolare se vivi in Svizzera —, non hai alcun diritto di recesso previsto dalla legge. Puoi disdire il tuo abbonamento in qualsiasi momento con effetto alla fine del periodo già pagato (sezione 6); i pagamenti già effettuati non vengono rimborsati.',
      ],
    },
    {
      heading: '8. Prezzi, valuta e IVA',
      blocks: [
        'Tutti i prezzi indicati su questo sito e all’interno del Servizio sono espressi in dollari statunitensi (USD) e sono prezzi finali per i consumatori: l’importo mostrato è l’importo addebitato, in dollari statunitensi. Al momento del pagamento non viene aggiunto nulla. Se la tua carta o il tuo conto di pagamento è in un’altra valuta, la tua banca o il tuo fornitore di pagamento converte l’importo e può applicare una propria commissione; tale conversione non dipende da noi.',
        `Per i clienti in Svizzera, questi prezzi comprendono l’imposta sul valore aggiunto (IVA) svizzera all’aliquota legale applicabile (attualmente ${legalNumber('it', CH_VAT_PERCENT)} %). L’IVA è compresa nel prezzo indicato ed è esposta separatamente nella tua fattura e nella ricevuta di pagamento.`,
        'Il Servizio è offerto a persone private. I prezzi sono pertanto indicati IVA inclusa e mai IVA esclusa.',
        'Se nel luogo in cui vivi, fuori dalla Svizzera, si applicano imposte o dazi, questi sono a tuo carico.',
      ],
    },
    {
      heading: '9. Nessuna consulenza finanziaria o sul gioco d’azzardo',
      blocks: [
        'Tutto ciò che il Servizio mostra — comprese le tabelle di strategia, i suggerimenti sulla scala delle puntate (bet spread) e le cifre della bankroll — ha esclusivamente finalità didattiche. Non costituisce consulenza finanziaria, in materia di investimenti o di gioco d’azzardo, e non garantisce alcun risultato. Ogni decisione che prendi riguardo al gioco d’azzardo reale è interamente tua.',
        'Gioca solo se è legale nel luogo in cui ti trovi, solo con denaro che puoi permetterti di perdere, e in modo responsabile.',
      ],
    },
    {
      heading: '10. Conteggio delle carte e casinò',
      blocks: [
        'Contare le carte a mente è legale — è pensare. Tuttavia i casinò sono imprese private che stabiliscono le proprie regole e possono rifiutare o limitare il gioco. Non siamo affiliati ad alcun casinò e non siamo responsabili di come un casinò ti tratta.',
      ],
    },
    {
      heading: '11. Proprietà intellettuale',
      blocks: [
        'Il Servizio, i suoi contenuti e il suo design appartengono al gestore o ai suoi licenzianti. Ti concediamo un diritto limitato, personale e non trasferibile di utilizzare il Servizio ai sensi delle presenti Condizioni; non è concesso alcun altro diritto.',
      ],
    },
    {
      heading: '12. Esclusione di garanzie',
      blocks: [
        'Il Servizio è fornito «così com’è» e «secondo disponibilità». Non garantiamo che sarà ininterrotto o privo di errori, né che i suoi contenuti siano completi o accurati per uno scopo particolare.',
      ],
    },
    {
      heading: '13. Limitazione di responsabilità',
      blocks: [
        'Nella misura massima consentita dalla legge, il gestore non risponde di perdite indirette, incidentali o consequenziali, né di perdite di gioco, derivanti dal tuo utilizzo del Servizio. Nulla nelle presenti Condizioni limita una responsabilità che per legge non può essere limitata.',
      ],
    },
    {
      heading: '14. Sospensione e cessazione',
      blocks: [
        'Puoi smettere di utilizzare il Servizio ed eliminare il tuo account in qualsiasi momento. Possiamo sospendere o far cessare il tuo accesso se violi le presenti Condizioni o fai un uso improprio del Servizio.',
      ],
    },
    {
      heading: '15. Modifiche alle presenti Condizioni',
      blocks: [
        'Possiamo aggiornare le presenti Condizioni. In tal caso aggiorneremo questa pagina e la sua data, e l’uso continuato dopo una modifica significa che accetti le Condizioni aggiornate.',
      ],
    },
    {
      heading: '16. Diritto applicabile',
      blocks: [
        `Le presenti Condizioni sono disciplinate dal ${legalGoverningLaw('it')}, fatte salve le tutele inderogabili dei consumatori di cui godi nel luogo in cui vivi.`,
      ],
    },
    {
      heading: '17. Contatti',
      blocks: [
        `Domande sulle presenti Condizioni: ${M.contactEmail}.`,
      ],
    },
  ],
}
