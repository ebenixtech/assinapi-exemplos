import express, { type Express } from 'express';
import { registrarSeNovo } from './eventos-recebidos.js';
import { AssinaturaInvalidaError, verificarWebhook, type EventoAssinAPI } from './verificar-assinatura.js';

export const ROTA_DO_WEBHOOK = '/api/webhooks/assinapi';

export interface OpcoesDoApp {
  /** Segredo do endpoint (whsec_...). */
  segredo: string;
  /** Regra de negócio. Roda depois que a resposta 2xx já saiu. */
  processar?: (evento: EventoAssinAPI) => Promise<void>;
}

export function criarApp({ segredo, processar = processarEvento }: OpcoesDoApp): Express {
  const app = express();
  app.disable('x-powered-by');

  // express.raw() só nesta rota: o corpo chega como Buffer, byte a byte como foi assinado.
  // Um express.json() global registrado antes desta rota troca o corpo por um objeto e a validação falha.
  app.post(ROTA_DO_WEBHOOK, express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      res.status(400).send('corpo ausente ou Content-Type diferente de application/json');
      return;
    }

    let evento: EventoAssinAPI;
    try {
      evento = verificarWebhook({ corpoBruto: req.body, cabecalhos: req.headers, segredo });
    } catch (erro) {
      if (!(erro instanceof AssinaturaInvalidaError)) throw erro;
      console.warn(`[assinapi] webhook recusado: ${erro.motivo}`);
      res.status(401).send('assinatura inválida');
      return;
    }

    // Repetido recebe 2xx, para a AssinAPI parar de reenviar, e não é processado de novo.
    if (!registrarSeNovo(evento.id)) {
      res.json({ recebido: true, repetido: true });
      return;
    }

    // Responde na hora (a AssinAPI espera até 10 s) e processa depois.
    // Se o processamento não pode se perder, grave o evento numa tabela ou fila antes de
    // responder e processe num job com novas tentativas.
    res.json({ recebido: true });
    setImmediate(() => {
      processar(evento).catch((erro: unknown) => {
        console.error(`[assinapi] falha ao processar ${evento.id}: ${(erro as Error).message}`);
      });
    });
  });

  return app;
}

/** Os logs levam só ids e tipo: o corpo traz nome e e-mail de pessoas, que não devem ir para o log. */
async function processarEvento(evento: EventoAssinAPI): Promise<void> {
  const envelope = evento.data.envelope as { id?: string; externalId?: string | null } | undefined;
  console.info(`[assinapi] ${evento.id} ${evento.type} envelope=${envelope?.id ?? '-'}${evento.test ? ' (evento de teste)' : ''}`);

  if (evento.type === 'envelope.completed') {
    // Todos assinaram. Ache o registro pelo envelope.externalId e marque como assinado.
    // O PDF assinado sai de GET /v1/signature-requests/{id}/download (ou /v1/envelopes/{id}/download).
  }
}
