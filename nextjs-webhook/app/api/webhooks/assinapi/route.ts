// Recebe os webhooks da AssinAPI em POST /api/webhooks/assinapi.
// Documentação: https://www.assinapi.com.br/docs/webhooks
//
// Roda no runtime Node.js (o padrão do Next.js), que o SDK precisa para usar node:crypto.
import { after } from 'next/server';
import { constructWebhookEvent, type WebhookEvent } from '@assinapi/sdk'; // só valida: não precisa da chave da API
import { registrarSeNovo } from '@/lib/eventos-recebidos';
import { processarEvento, type DadosDoEvento } from '@/lib/processar-evento';

export async function POST(request: Request) {
  // Segredo do endpoint (whsec_...). Não é a chave da API (ask_...) nem o ID da chave (key_...).
  const segredo = process.env.ASSINAPI_WEBHOOK_SECRET;
  if (!segredo) {
    // Com 500, a AssinAPI tenta de novo mais tarde: nenhum evento se perde enquanto a configuração é corrigida.
    console.error('[assinapi] ASSINAPI_WEBHOOK_SECRET não está configurado');
    return new Response('webhook não configurado', { status: 500 });
  }

  // 1. Corpo BRUTO, exatamente como chegou. Não chame request.json() antes de validar:
  //    qualquer diferença no texto (espaços, ordem das chaves) invalida a assinatura.
  const corpoBruto = await request.text();

  // 2. Valida X-Signature (HMAC-SHA256 de "{X-Event-Id}.{X-Timestamp}.{corpo}"), a janela de 300 s
  //    do X-Timestamp e se o X-Event-Id bate com o id do corpo. Qualquer falha cai no catch.
  let evento: WebhookEvent<DadosDoEvento>;
  try {
    evento = constructWebhookEvent<DadosDoEvento>({
      payload: corpoBruto,
      headers: request.headers,
      secret: segredo,
    });
  } catch (erro) {
    console.warn(`[assinapi] webhook recusado: ${(erro as Error).message}`);
    return new Response('assinatura inválida', { status: 401 });
  }

  // 3. Idempotência: o mesmo evento pode chegar mais de uma vez (reenvio depois de erro ou demora).
  //    Repetido recebe 2xx, para a AssinAPI parar de reenviar, e não é processado de novo.
  if (!registrarSeNovo(evento.id)) {
    return Response.json({ recebido: true, repetido: true });
  }

  // 4. Responde 2xx na hora (a AssinAPI espera até 10 s) e processa depois da resposta.
  //    after() é "melhor esforço": roda no mesmo processo e não tenta de novo se falhar.
  //    Se o processamento não pode se perder, grave o evento numa tabela ou fila antes de
  //    responder e processe num job com novas tentativas.
  after(() =>
    processarEvento(evento).catch((erro: unknown) => {
      console.error(`[assinapi] falha ao processar ${evento.id}: ${(erro as Error).message}`);
    }),
  );

  return Response.json({ recebido: true });
}
