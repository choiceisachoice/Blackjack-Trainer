import { LEGAL_META as M } from '../legal-meta'
import { CH_VAT_PERCENT } from '../../../services/pro-features'
import { legalDate, legalGoverningLaw, legalLocation, legalNumber } from '../legal-locale'
import type { LegalDoc } from '../legal-types'

/**
 * Termos de utilização — Portuguese translation of `terms-content.ts`.
 *
 * A translation for convenience; the English text is the binding one. Same
 * sections, same blocks, same facts — `legal-translations.test.ts` holds the
 * two together.
 */
export const TERMS_PT: LegalDoc = {
  title: 'Termos de utilização',
  intro: `As regras de utilização de ${M.productName}. Última atualização: ${legalDate('pt')}.`,
  sections: [
    {
      heading: '1. Acordo',
      blocks: [
        `Ao criar uma conta ou ao utilizar ${M.productName} (o «Serviço»), aceita estes Termos. Se não concordar, pedimos-lhe que não utilize o Serviço.`,
        `O Serviço é operado por ${M.operator}, com sede em ${legalLocation('pt')}.`,
      ],
    },
    {
      heading: '2. O que o Serviço é — e o que não é',
      blocks: [
        'O Serviço é uma ferramenta de treino com fins educativos para aprender a estratégia básica do blackjack e a contagem de cartas. Todo o jogo é simulado.',
        'Não é jogo a dinheiro. Não oferece apostas com dinheiro real, não lhe permite apostar nem ganhar dinheiro, e não é um casino nem um serviço de jogos de fortuna ou azar. Nenhum resultado obtido no Serviço tem qualquer valor monetário.',
      ],
    },
    {
      heading: '3. Elegibilidade',
      blocks: [
        `Para utilizar o Serviço, tem de ter pelo menos ${M.minimumAge} anos e capacidade para celebrar um acordo vinculativo.`,
      ],
    },
    {
      heading: '4. A sua conta',
      blocks: [
        'Mantenha os seus dados de acesso confidenciais e forneça informações exatas. É responsável pela atividade realizada na sua conta. Informe-nos de imediato se julgar que alguém acedeu a ela sem a sua autorização.',
      ],
    },
    {
      heading: '5. Utilização aceitável',
      blocks: [
        'O Serviço destina-se ao seu uso pessoal e lícito. Compromete-se a não:',
        {
          list: [
            'revender, sublicenciar ou explorar comercialmente o Serviço ou o seu conteúdo;',
            'copiar, extrair de forma automatizada (scraping), fazer engenharia inversa ou tentar extrair o código-fonte ou os dados subjacentes, exceto quando a lei o permita expressamente;',
            'perturbar, sobrecarregar ou interferir com o Serviço ou com a sua segurança;',
            'utilizar o Serviço para violar a lei ou os direitos de outra pessoa.',
          ],
        },
      ],
    },
    {
      heading: '6. Plano gratuito e subscrição Pro',
      blocks: [
        'O Serviço tem um plano gratuito e uma subscrição paga «Pro». O Pro é faturado mensal ou anualmente através do nosso prestador de serviços de pagamento, a Stripe, e renova-se automaticamente até que o cancele.',
        'Pode cancelar em qualquer momento a partir da sua conta; o seu acesso Pro mantém-se até ao fim do período que já pagou. Podemos alterar preços ou funcionalidades e avisaremos com antecedência razoável das alterações substanciais antes de estas o afetarem.',
      ],
    },
    {
      // The statutory withdrawal information (Art. 6(1)(h) + Annex I CRD /
      // Anlage 1 und 2 EGBGB). Wording verified by the owner's advisor; the
      // button label is quoted exactly as the account page labels it.
      heading: '7. Direito de livre resolução (consumidores na UE/no EEE)',
      blocks: [
        'Se for um consumidor residente na União Europeia (UE) ou no Espaço Económico Europeu (EEE), tem o direito legal de livre resolução descrito abaixo. Para clientes residentes noutros locais, veja o último parágrafo desta secção.',
        `Direito de livre resolução: Tem o direito de resolver o presente contrato no prazo de 14 dias, sem necessidade de indicar qualquer motivo. O prazo de livre resolução expira 14 dias a contar do dia da celebração do contrato. A fim de exercer o seu direito de livre resolução, tem de nos comunicar (${M.operator}, ${legalLocation('pt')}, ${M.contactEmail}) a sua decisão de resolução do presente contrato por meio de uma declaração inequívoca, por exemplo por e-mail. A forma mais simples é o botão «Resolver o contrato» na sua conta; pode também utilizar o modelo de formulário de livre resolução abaixo, mas tal não é obrigatório. Para que o prazo de livre resolução seja respeitado, basta que a sua comunicação referente ao exercício do direito de livre resolução seja enviada antes do termo do prazo. Confirmamos sem demora, por e-mail, a receção da sua livre resolução.`,
        'Efeitos da livre resolução: Em caso de resolução do presente contrato, ser-lhe-ão reembolsados todos os pagamentos que nos tenha efetuado, sem demora injustificada e, em qualquer caso, o mais tardar 14 dias a contar da data em que formos informados da sua decisão de resolução do presente contrato. Efetuamos esses reembolsos usando o mesmo meio de pagamento que usou na transação inicial, salvo acordo expresso em contrário; em qualquer caso, não incorrerá em quaisquer custos como consequência de tal reembolso. Com a livre resolução terminam a sua subscrição e o seu acesso Pro.',
        'Se tiver pedido que o Pro começasse durante o prazo de livre resolução, deve pagar-nos um montante proporcional ao que foi prestado até ao momento em que nos comunicou que exercia o direito de livre resolução, relativamente à totalidade das prestações previstas no contrato. Calculamo-lo por dias: preço do período pago × dias utilizados ÷ dias desse período, contando cada dia iniciado como utilizado; recebe o restante. Exemplo: uma subscrição anual de USD 79, resolvida após 13 dias, é reembolsada em USD 79 × (1 − 13/365) = USD 76,19. Só deve este montante se, antes de pagar, tiver pedido expressamente no pagamento que o seu acesso Pro começasse de imediato e reconhecido que paga o tempo utilizado em caso de livre resolução; caso contrário, recebe o reembolso total.',
        'Modelo de formulário de livre resolução (só deve preencher e enviar o presente formulário se pretender resolver o contrato):',
        {
          list: [
            `Para ${M.operator}, ${legalLocation('pt')}, ${M.contactEmail}:`,
            'Pela presente comunico/comunicamos (*) que resolvo/resolvemos (*) o meu/nosso (*) contrato de compra e venda do seguinte bem (*)/prestação do seguinte serviço (*):',
            'Solicitado em (*)/recebido em (*):',
            'Nome do(s) consumidor(es):',
            'Endereço do(s) consumidor(es):',
            'Assinatura do(s) consumidor(es) (só no caso de o presente formulário ser notificado em papel):',
            'Data:',
          ],
        },
        '(*) Riscar o que não interessa.',
        'Clientes fora da UE/do EEE: Se não for um consumidor residente na UE ou no EEE — em particular se viver na Suíça —, não tem um direito legal de livre resolução. Pode cancelar a sua subscrição em qualquer momento com efeito no fim do período já pago (secção 6); os pagamentos já efetuados não são reembolsados.',
      ],
    },
    {
      heading: '8. Preços, moeda e IVA',
      blocks: [
        'Todos os preços apresentados neste site e dentro do Serviço estão expressos em dólares norte-americanos (USD) e são preços finais para consumidores: o montante apresentado é o montante cobrado, em dólares norte-americanos. Nada é acrescentado no momento do pagamento. Se o seu cartão ou a sua conta de pagamento estiver noutra moeda, o seu banco ou prestador de pagamentos converte o montante e pode cobrar a sua própria comissão; essa conversão está fora do nosso controlo.',
        `Para os clientes na Suíça, estes preços incluem o imposto sobre o valor acrescentado (IVA) suíço à taxa legal aplicável (atualmente ${legalNumber('pt', CH_VAT_PERCENT)} %). O IVA está contido no preço apresentado e é indicado separadamente na sua fatura e no seu recibo de pagamento.`,
        'O Serviço é oferecido a particulares. Por isso, os preços são indicados com IVA incluído e nunca sem IVA.',
        'Se no local onde vive, fora da Suíça, forem aplicáveis impostos ou direitos, estes são da sua responsabilidade.',
      ],
    },
    {
      heading: '9. Sem aconselhamento financeiro ou sobre jogo',
      blocks: [
        'Tudo o que o Serviço apresenta — incluindo tabelas de estratégia, sugestões de escala de apostas (bet spread) e valores de bankroll — tem fins exclusivamente educativos. Não constitui aconselhamento financeiro, de investimento ou sobre jogo, e não garante qualquer resultado. Qualquer decisão que tome sobre jogo a dinheiro real é inteiramente sua.',
        'Jogue apenas se for legal no local onde se encontra, apenas com dinheiro que possa dar-se ao luxo de perder, e de forma responsável.',
      ],
    },
    {
      heading: '10. Contagem de cartas e casinos',
      blocks: [
        'Contar cartas mentalmente é legal — é pensar. No entanto, os casinos são empresas privadas que definem as suas próprias regras e podem recusar ou restringir o jogo. Não temos qualquer ligação a nenhum casino e não somos responsáveis pela forma como um casino o trata.',
      ],
    },
    {
      heading: '11. Propriedade intelectual',
      blocks: [
        'O Serviço, o seu conteúdo e o seu design pertencem ao operador ou aos seus licenciantes. Concedemos-lhe um direito limitado, pessoal e intransmissível de utilizar o Serviço nos termos destes Termos; não é concedido nenhum outro direito.',
      ],
    },
    {
      heading: '12. Exclusão de garantias',
      blocks: [
        'O Serviço é fornecido «tal como está» e «conforme disponível». Não garantimos que funcione sem interrupções ou sem erros, nem que o seu conteúdo seja completo ou exato para qualquer fim específico.',
      ],
    },
    {
      heading: '13. Limitação de responsabilidade',
      blocks: [
        'Na máxima medida permitida por lei, o operador não é responsável por quaisquer perdas indiretas, incidentais ou consequenciais, nem por quaisquer perdas de jogo, decorrentes da sua utilização do Serviço. Nada nestes Termos limita uma responsabilidade que por lei não possa ser limitada.',
      ],
    },
    {
      heading: '14. Suspensão e cessação',
      blocks: [
        'Pode deixar de utilizar o Serviço e eliminar a sua conta em qualquer momento. Podemos suspender ou fazer cessar o seu acesso se violar estes Termos ou fizer uma utilização abusiva do Serviço.',
      ],
    },
    {
      heading: '15. Alterações a estes Termos',
      blocks: [
        'Podemos atualizar estes Termos. Quando o fizermos, atualizaremos esta página e a respetiva data, e a utilização continuada após uma alteração significa que aceita os Termos atualizados.',
      ],
    },
    {
      heading: '16. Lei aplicável',
      blocks: [
        `Estes Termos regem-se pelo ${legalGoverningLaw('pt')}, sem prejuízo das normas imperativas de proteção dos consumidores de que beneficie no local onde vive.`,
      ],
    },
    {
      heading: '17. Contacto',
      blocks: [
        `Questões sobre estes Termos: ${M.contactEmail}.`,
      ],
    },
  ],
}
