/**
 * Validação dos webhooks da AssinAPI sem SDK, só com node:crypto.
 *
 * Faz as mesmas conferências, na mesma ordem, que constructWebhookEvent do @assinapi/sdk:
 *   1. X-Signature, X-Event-Id e X-Timestamp presentes;
 *   2. X-Timestamp a no máximo 300 s do relógio (proteção contra replay);
 *   3. X-Signature = "v1=" + HMAC-SHA256 em hex de "{X-Event-Id}.{X-Timestamp}.{corpo bruto}",
 *      com o segredo do endpoint (whsec_...), comparada em tempo constante;
 *   4. o "id" do corpo igual ao X-Event-Id.
 *
 * Documentação: https://www.assinapi.com.br/docs/webhooks
 * Passo a passo: https://www.assinapi.com.br/blog/validar-webhook-hmac
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Janela da AssinAPI: X-Timestamp a mais de 300 s do relógio é recusado. */
export const JANELA_PADRAO_SEGUNDOS = 300;

export interface EventoAssinAPI<T = Record<string, unknown>> {
  id: string;
  object: 'event';
  type: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  createdAt: string;
  /** true nos eventos de teste (painel, "assinapi trigger"). */
  test?: boolean;
  data: T;
}

export type MotivoDaRecusa = 'cabecalhos_ausentes' | 'fora_da_janela' | 'assinatura_invalida' | 'corpo_invalido' | 'id_divergente';

export class AssinaturaInvalidaError extends Error {
  readonly motivo: MotivoDaRecusa;

  constructor(motivo: MotivoDaRecusa, mensagem: string) {
    super(mensagem);
    this.name = 'AssinaturaInvalidaError';
    this.motivo = motivo;
  }
}

export type Cabecalhos = Record<string, string | string[] | undefined>;

export interface OpcoesDeVerificacao {
  /** Corpo BRUTO da requisição (Buffer ou string), antes de qualquer JSON.parse. */
  corpoBruto: Buffer | string;
  /** Cabeçalhos da requisição. No Node e no Express os nomes chegam em minúsculas. */
  cabecalhos: Cabecalhos;
  /** Segredo do endpoint (whsec_...). Não é a chave da API (ask_...). */
  segredo: string;
  janelaSegundos?: number;
  /** Relógio em milissegundos. Só para testes. */
  agoraMs?: number;
}

/** Valida o webhook e devolve o evento. Lança AssinaturaInvalidaError se algo não conferir. */
export function verificarWebhook<T = Record<string, unknown>>(opcoes: OpcoesDeVerificacao): EventoAssinAPI<T> {
  const corpo = typeof opcoes.corpoBruto === 'string' ? opcoes.corpoBruto : opcoes.corpoBruto.toString('utf8');
  const assinatura = cabecalho(opcoes.cabecalhos, 'x-signature');
  const idDoEvento = cabecalho(opcoes.cabecalhos, 'x-event-id');
  const timestamp = cabecalho(opcoes.cabecalhos, 'x-timestamp');
  if (!assinatura || !idDoEvento || !timestamp) {
    throw new AssinaturaInvalidaError('cabecalhos_ausentes', 'Webhook sem X-Signature, X-Event-Id ou X-Timestamp');
  }

  // Janela de tempo: um evento capturado e reenviado mais tarde por terceiros é recusado.
  const segundos = Number(timestamp);
  const agora = (opcoes.agoraMs ?? Date.now()) / 1000;
  if (!Number.isInteger(segundos) || Math.abs(agora - segundos) > (opcoes.janelaSegundos ?? JANELA_PADRAO_SEGUNDOS)) {
    throw new AssinaturaInvalidaError('fora_da_janela', 'Webhook fora da janela de tempo (possível replay)');
  }

  const esperada = `v1=${createHmac('sha256', opcoes.segredo).update(`${idDoEvento}.${segundos}.${corpo}`).digest('hex')}`;

  // X-Signature pode trazer mais de uma assinatura separada por vírgula; basta uma conferir.
  const confere = assinatura.split(',').some((candidata) => iguaisEmTempoConstante(candidata.trim(), esperada));
  if (!confere) {
    throw new AssinaturaInvalidaError('assinatura_invalida', 'Assinatura do webhook inválida');
  }

  // Só depois da assinatura conferida o JSON é lido.
  let evento: EventoAssinAPI<T>;
  try {
    evento = JSON.parse(corpo) as EventoAssinAPI<T>;
  } catch {
    throw new AssinaturaInvalidaError('corpo_invalido', 'Corpo do webhook não é JSON');
  }
  if (evento.id !== idDoEvento) {
    throw new AssinaturaInvalidaError('id_divergente', 'X-Event-Id não confere com o corpo');
  }
  return evento;
}

/**
 * Compara sem vazar, pelo tempo de resposta, quantos caracteres batem.
 * timingSafeEqual exige o mesmo tamanho; o tamanho de "v1=" + 64 hex é público, então conferi-lo antes não vaza nada.
 */
function iguaisEmTempoConstante(recebida: string, esperada: string): boolean {
  const a = Buffer.from(recebida);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}

function cabecalho(cabecalhos: Cabecalhos, nome: string): string | undefined {
  const valor = cabecalhos[nome];
  return Array.isArray(valor) ? valor[0] : valor;
}
