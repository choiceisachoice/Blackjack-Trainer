import { LEGAL_META as M } from '../legal-meta'
import { CH_VAT_PERCENT } from '../../../services/pro-features'
import { legalDate, legalGoverningLaw, legalLocation, legalNumber } from '../legal-locale'
import type { LegalDoc } from '../legal-types'

/**
 * Términos de uso — Spanish translation of `terms-content.ts`.
 *
 * A translation for convenience; the English text is the binding one. Same
 * sections, same blocks, same facts — `legal-translations.test.ts` holds the
 * two together.
 */
export const TERMS_ES: LegalDoc = {
  title: 'Términos de uso',
  intro: `Las normas para utilizar ${M.productName}. Última actualización: ${legalDate('es')}.`,
  sections: [
    {
      heading: '1. Acuerdo',
      blocks: [
        `Al crear una cuenta o utilizar ${M.productName} (el «Servicio»), aceptas estos Términos. Si no estás de acuerdo, te rogamos que no utilices el Servicio.`,
        `El Servicio es operado por ${M.operator}, con domicilio en ${legalLocation('es')}.`,
      ],
    },
    {
      heading: '2. Qué es el Servicio y qué no es',
      blocks: [
        'El Servicio es una herramienta de entrenamiento con fines educativos para aprender la estrategia básica del blackjack y el conteo de cartas. Todo el juego es simulado.',
        'No es un juego de azar. No ofrece apuestas con dinero real, no te permite apostar ni ganar dinero, y no es un casino ni un servicio de juegos de azar. Ningún resultado obtenido en el Servicio tiene valor monetario.',
      ],
    },
    {
      heading: '3. Requisitos',
      blocks: [
        `Para utilizar el Servicio debes tener al menos ${M.minimumAge} años y capacidad para celebrar un acuerdo vinculante.`,
      ],
    },
    {
      heading: '4. Tu cuenta',
      blocks: [
        'Mantén la confidencialidad de tus datos de acceso y facilita información veraz. Eres responsable de la actividad realizada con tu cuenta. Avísanos sin demora si crees que alguien ha accedido a ella sin tu permiso.',
      ],
    },
    {
      heading: '5. Uso aceptable',
      blocks: [
        'El Servicio es para tu uso personal y lícito. Te comprometes a no:',
        {
          list: [
            'revender, sublicenciar ni explotar comercialmente el Servicio o su contenido;',
            'copiar, extraer de forma automatizada (scraping), aplicar ingeniería inversa ni intentar extraer el código fuente o los datos subyacentes, salvo cuando la ley lo permita expresamente;',
            'perturbar, sobrecargar o interferir en el Servicio o en su seguridad;',
            'utilizar el Servicio para infringir la ley o los derechos de otra persona.',
          ],
        },
      ],
    },
    {
      heading: '6. Plan gratuito y suscripción Pro',
      blocks: [
        'El Servicio tiene un plan gratuito y una suscripción de pago «Pro». Pro se factura mensual o anualmente a través de nuestro proveedor de servicios de pago, Stripe, y se renueva automáticamente hasta que la canceles.',
        'Puedes cancelar en cualquier momento desde tu cuenta; tu acceso Pro continúa hasta el final del periodo que ya has pagado. Podemos modificar los precios o las funciones, y avisaremos con una antelación razonable de los cambios sustanciales antes de que te afecten.',
      ],
    },
    {
      // The statutory withdrawal information (Art. 6(1)(h) + Annex I CRD /
      // Anlage 1 und 2 EGBGB). Wording verified by the owner's advisor; the
      // button label is quoted exactly as the account page labels it.
      heading: '7. Derecho de desistimiento (consumidores en la UE/el EEE)',
      blocks: [
        'Si eres un consumidor residente en la Unión Europea (UE) o en el Espacio Económico Europeo (EEE), tienes el derecho legal de desistimiento que se describe a continuación. Para los clientes residentes en otros lugares, consulta el último párrafo de esta sección.',
        `Derecho de desistimiento: Tienes derecho a desistir del presente contrato en un plazo de 14 días sin necesidad de justificación. El plazo de desistimiento expirará a los 14 días del día de la celebración del contrato. Para ejercer el derecho de desistimiento, deberás notificarnos (${M.operator}, ${legalLocation('es')}, ${M.contactEmail}) tu decisión de desistir del contrato a través de una declaración inequívoca, por ejemplo por correo electrónico. Lo más sencillo es el botón «Desistir del contrato» en tu cuenta; también puedes utilizar el modelo de formulario de desistimiento que figura más abajo, aunque su uso no es obligatorio. Para cumplir el plazo de desistimiento, basta con que la comunicación relativa al ejercicio por tu parte de este derecho sea enviada antes de que venza el plazo correspondiente. Te confirmamos sin demora por correo electrónico la recepción de tu desistimiento.`,
        'Consecuencias del desistimiento: En caso de desistimiento por tu parte, te devolveremos todos los pagos recibidos de ti sin ninguna demora indebida y, en todo caso, a más tardar 14 días a partir de la fecha en la que se nos informe de tu decisión de desistir del presente contrato. Procederemos a efectuar dicho reembolso utilizando el mismo medio de pago empleado por ti para la transacción inicial, a no ser que hayas dispuesto expresamente lo contrario; en todo caso, no incurrirás en ningún gasto como consecuencia del reembolso. Con el desistimiento finalizan tu suscripción y tu acceso Pro.',
        'Si has solicitado que Pro comience durante el periodo de desistimiento, nos abonarás un importe proporcional a la parte ya prestada del servicio en el momento en que nos hayas comunicado el desistimiento, en relación con el objeto total del contrato. Lo calculamos por días: precio del periodo pagado × días utilizados ÷ días de ese periodo, y cada día iniciado cuenta como utilizado; recibes el resto. Ejemplo: una suscripción anual de USD 79, con desistimiento tras 13 días, se reembolsa con USD 79 × (1 − 13/365) = USD 76,19. Solo debes este importe si, antes de pagar, solicitaste expresamente en el pago que tu acceso Pro comenzara de inmediato y reconociste que pagas el tiempo utilizado si desistes; de lo contrario, recibes el reembolso íntegro.',
        'Modelo de formulario de desistimiento (solo debe cumplimentar y enviar el presente formulario si desea desistir del contrato):',
        {
          list: [
            `A la atención de ${M.operator}, ${legalLocation('es')}, ${M.contactEmail}:`,
            'Por la presente le comunico/comunicamos (*) que desisto de mi/desistimos de nuestro (*) contrato de venta del siguiente bien/prestación del siguiente servicio (*):',
            'Pedido el/recibido el (*):',
            'Nombre del consumidor o de los consumidores:',
            'Domicilio del consumidor o de los consumidores:',
            'Firma del consumidor o de los consumidores (solo si el presente formulario se presenta en papel):',
            'Fecha:',
          ],
        },
        '(*) Táchese lo que no proceda.',
        'Clientes fuera de la UE/el EEE: Si no eres un consumidor residente en la UE o el EEE — en particular si vives en Suiza —, no tienes un derecho legal de desistimiento. Puedes cancelar tu suscripción en cualquier momento con efecto al final del periodo ya pagado (sección 6); los pagos ya realizados no se reembolsan.',
      ],
    },
    {
      heading: '8. Precios, moneda e IVA',
      blocks: [
        'Todos los precios que se muestran en este sitio web y dentro del Servicio están expresados en dólares estadounidenses (USD) y son precios finales para consumidores: el importe mostrado es el importe que se cobra, en dólares estadounidenses. No se añade nada al pagar. Si tu tarjeta o tu cuenta de pago está en otra moneda, tu banco o proveedor de pagos convierte el cargo y puede aplicar su propia comisión; esa conversión no depende de nosotros.',
        `Para los clientes en Suiza, estos precios incluyen el impuesto sobre el valor añadido (IVA) suizo al tipo legal aplicable (actualmente el ${legalNumber('es', CH_VAT_PERCENT)} %). El IVA está contenido en el precio mostrado y figura por separado en tu factura y en tu recibo de pago.`,
        'El Servicio se ofrece a particulares. Por ello, los precios se indican con el IVA incluido y nunca sin IVA.',
        'Si en el lugar donde vives, fuera de Suiza, se aplican impuestos o aranceles, estos corren por tu cuenta.',
      ],
    },
    {
      heading: '9. Sin asesoramiento financiero ni sobre juegos de azar',
      blocks: [
        'Todo lo que el Servicio muestra —incluidas las tablas de estrategia, las sugerencias de escala de apuestas (bet spread) y las cifras de bankroll— tiene fines exclusivamente educativos. No constituye asesoramiento financiero, de inversión ni sobre juegos de azar, y no garantiza ningún resultado. Cualquier decisión que tomes sobre el juego con dinero real es exclusivamente tuya.',
        'Juega solo si es legal donde te encuentras, solo con dinero que puedas permitirte perder, y de forma responsable.',
      ],
    },
    {
      heading: '10. Conteo de cartas y casinos',
      blocks: [
        'Contar cartas mentalmente es legal: es pensar. No obstante, los casinos son empresas privadas que fijan sus propias normas y pueden denegar o restringir el juego. No estamos afiliados a ningún casino y no somos responsables de cómo te trate un casino.',
      ],
    },
    {
      heading: '11. Propiedad intelectual',
      blocks: [
        'El Servicio, su contenido y su diseño pertenecen al operador o a sus licenciantes. Te concedemos un derecho limitado, personal e intransferible a utilizar el Servicio conforme a estos Términos; no se concede ningún otro derecho.',
      ],
    },
    {
      heading: '12. Exclusión de garantías',
      blocks: [
        'El Servicio se presta «tal cual» y «según disponibilidad». No garantizamos que vaya a funcionar sin interrupciones ni errores, ni que su contenido sea completo o exacto para un fin determinado.',
      ],
    },
    {
      heading: '13. Limitación de responsabilidad',
      blocks: [
        'En la máxima medida permitida por la ley, el operador no responde de ninguna pérdida indirecta, incidental o consecuente, ni de ninguna pérdida en el juego, derivada de tu uso del Servicio. Nada de lo dispuesto en estos Términos limita una responsabilidad que por ley no pueda limitarse.',
      ],
    },
    {
      heading: '14. Suspensión y terminación',
      blocks: [
        'Puedes dejar de utilizar el Servicio y eliminar tu cuenta en cualquier momento. Podemos suspender o dar por terminado tu acceso si incumples estos Términos o haces un uso indebido del Servicio.',
      ],
    },
    {
      heading: '15. Cambios en estos Términos',
      blocks: [
        'Podemos actualizar estos Términos. Cuando lo hagamos, actualizaremos esta página y su fecha, y el uso continuado tras un cambio significa que aceptas los Términos actualizados.',
      ],
    },
    {
      heading: '16. Ley aplicable',
      blocks: [
        `Estos Términos se rigen por ${legalGoverningLaw('es')}, sin perjuicio de las normas imperativas de protección de los consumidores que te amparen en el lugar donde vives.`,
      ],
    },
    {
      heading: '17. Contacto',
      blocks: [
        `Preguntas sobre estos Términos: ${M.contactEmail}.`,
      ],
    },
  ],
}
