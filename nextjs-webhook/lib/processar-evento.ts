import type { WebhookEvent } from '@assinapi/sdk';

/**
 * Parte do "data" que este exemplo usa. O formato completo de cada evento está em
 * https://www.assinapi.com.br/docs/webhooks
 */
export interface DadosDoEvento {
  envelope?: {
    id: string;
    /** Preenchido quando o documento foi criado por POST /v1/signature-requests. */
    signatureRequestId?: string | null;
    status: string;
    /** O identificador que você mandou na criação (ex.: o id do pedido no seu sistema). */
    externalId?: string | null;
  };
  signer?: { id: string; status: string };
}

/**
 * Regra de negócio de cada evento. Os logs levam só ids e tipo: o corpo traz nome e e-mail de
 * pessoas, que não devem ir para o log.
 */
export async function processarEvento(evento: WebhookEvent<DadosDoEvento>): Promise<void> {
  const envelope = evento.data.envelope;
  const origem = evento.test ? ' (evento de teste)' : '';
  console.info(`[assinapi] ${evento.id} ${evento.type} envelope=${envelope?.id ?? '-'}${origem}`);

  switch (evento.type) {
    case 'envelope.completed':
      // Todos assinaram. Ache o registro pelo envelope.externalId e marque como assinado.
      // Para guardar o PDF assinado, use a chave da API (no servidor):
      //   const assinapi = new AssinAPI(); // lê ASSINAPI_SECRET_KEY
      //   const pdf = envelope?.signatureRequestId
      //     ? await assinapi.signatureRequests.download(envelope.signatureRequestId)
      //     : await assinapi.envelopes.download(envelope!.id);
      break;
    case 'signer.signed':
      // Uma pessoa assinou; o documento pode ainda esperar as outras.
      break;
    case 'signer.declined':
    case 'envelope.expired':
    case 'envelope.cancelled':
      // O documento não vai ser concluído: avise quem pediu a assinatura.
      break;
    default:
      // Eventos que você não assinou no endpoint não chegam; os demais podem ser ignorados.
      break;
  }
}
