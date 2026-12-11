/**
 * Teste de ida e volta: assina um evento no formato da AssinAPI e confere que a validação manual
 * (src/verificar-assinatura.ts) e a do SDK oficial (constructWebhookEvent) dão o mesmo resultado.
 *
 *   npm test
 *
 * O segredo abaixo é fictício e só existe neste teste.
 */
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { constructWebhookEvent } from '@assinapi/sdk';
import { ROTA_DO_WEBHOOK, criarApp } from '../src/app.js';
import { verificarWebhook, type Cabecalhos, type EventoAssinAPI } from '../src/verificar-assinatura.js';

const SEGREDO = 'whsec_ficticio_somente_para_teste';
const OUTRO_SEGREDO = 'whsec_outro_ficticio_somente_para_teste';

/** Assina como a AssinAPI: "v1=" + HMAC-SHA256 em hex de "{X-Event-Id}.{X-Timestamp}.{corpo bruto}". */
function assinarComoAAssinAPI(segredo: string, idDoEvento: string, timestamp: number, corpo: string): string {
  return `v1=${createHmac('sha256', segredo).update(`${idDoEvento}.${timestamp}.${corpo}`).digest('hex')}`;
}

const agoraEmSegundos = () => Math.floor(Date.now() / 1000);

/** Corpo no formato do payload documentado em https://www.assinapi.com.br/docs/webhooks (dados fictícios). */
function novoEvento(): { id: string; corpo: string } {
  const id = `whevt_${randomBytes(13).toString('hex')}`;
  const evento = {
    id,
    object: 'event',
    type: 'envelope.completed',
    environment: 'SANDBOX',
    createdAt: new Date().toISOString(),
    test: true,
    data: {
      envelope: { id: 'env_exemplo', signatureRequestId: 'sigreq_exemplo', status: 'COMPLETED', title: 'Contrato de teste', externalId: 'pedido-123' },
      documents: [{ id: 'doc_exemplo', filename: 'contrato.pdf', sha256: '0'.repeat(64), finalSha256: '1'.repeat(64) }],
    },
  };
  return { id, corpo: JSON.stringify(evento) };
}

interface Requisicao {
  corpo: string;
  cabecalhos: Record<string, string>;
}

function requisicaoAssinada(opcoes: { segredo?: string; timestamp?: number; idNoCabecalho?: string } = {}): Requisicao & { id: string } {
  const { id, corpo } = novoEvento();
  const timestamp = opcoes.timestamp ?? agoraEmSegundos();
  const idNoCabecalho = opcoes.idNoCabecalho ?? id;
  return {
    id,
    corpo,
    cabecalhos: {
      'content-type': 'application/json',
      'x-event-id': idNoCabecalho,
      'x-event-type': 'envelope.completed',
      'x-environment': 'SANDBOX',
      'x-timestamp': String(timestamp),
      'x-signature': assinarComoAAssinAPI(opcoes.segredo ?? SEGREDO, idNoCabecalho, timestamp, corpo),
    },
  };
}

type Validador = (corpo: string | Buffer, cabecalhos: Cabecalhos) => EventoAssinAPI;

const validadores: Array<[string, Validador]> = [
  ['manual', (corpo, cabecalhos) => verificarWebhook({ corpoBruto: corpo, cabecalhos, segredo: SEGREDO })],
  ['SDK', (corpo, cabecalhos) => constructWebhookEvent({ payload: corpo, headers: cabecalhos, secret: SEGREDO }) as EventoAssinAPI],
];

describe('ida e volta da assinatura (manual x SDK)', () => {
  test('(a) a validação manual aceita o evento assinado', () => {
    const req = requisicaoAssinada();
    const evento = verificarWebhook({ corpoBruto: req.corpo, cabecalhos: req.cabecalhos, segredo: SEGREDO });
    assert.equal(evento.id, req.id);
    assert.equal(evento.type, 'envelope.completed');
  });

  test('(b) o SDK aceita o mesmo corpo e os mesmos cabeçalhos, e devolve o mesmo evento', () => {
    const req = requisicaoAssinada();
    const peloSdk = constructWebhookEvent({ payload: req.corpo, headers: req.cabecalhos, secret: SEGREDO });
    const manual = verificarWebhook({ corpoBruto: req.corpo, cabecalhos: req.cabecalhos, segredo: SEGREDO });
    assert.equal(peloSdk.id, req.id);
    assert.deepEqual(manual, peloSdk);
  });

  for (const [nome, validar] of validadores) {
    test(`(c) ${nome}: recusa corpo alterado`, () => {
      const req = requisicaoAssinada();
      const alterado = req.corpo.replace('"COMPLETED"', '"CANCELLED"');
      assert.notEqual(alterado, req.corpo);
      assert.throws(() => validar(alterado, req.cabecalhos), /inválida/);
    });

    test(`(c) ${nome}: recusa timestamp fora da janela (301 s atrás, assinatura correta)`, () => {
      const req = requisicaoAssinada({ timestamp: agoraEmSegundos() - 301 });
      assert.throws(() => validar(req.corpo, req.cabecalhos), /janela/);
    });

    test(`(c) ${nome}: recusa timestamp no futuro além da janela (301 s à frente)`, () => {
      const req = requisicaoAssinada({ timestamp: agoraEmSegundos() + 301 });
      assert.throws(() => validar(req.corpo, req.cabecalhos), /janela/);
    });

    test(`${nome}: aceita dentro da janela (290 s atrás)`, () => {
      const req = requisicaoAssinada({ timestamp: agoraEmSegundos() - 290 });
      assert.equal(validar(req.corpo, req.cabecalhos).id, req.id);
    });

    test(`${nome}: recusa segredo errado`, () => {
      const req = requisicaoAssinada({ segredo: OUTRO_SEGREDO });
      assert.throws(() => validar(req.corpo, req.cabecalhos), /inválida/);
    });

    test(`${nome}: recusa X-Event-Id diferente do id do corpo`, () => {
      const req = requisicaoAssinada({ idNoCabecalho: 'whevt_outro_evento' });
      assert.throws(() => validar(req.corpo, req.cabecalhos), /X-Event-Id/);
    });

    test(`${nome}: recusa sem os cabeçalhos da AssinAPI`, () => {
      const req = requisicaoAssinada();
      assert.throws(() => validar(req.corpo, { 'content-type': 'application/json' }), /X-Signature/);
    });

    test(`${nome}: aceita o corpo como Buffer`, () => {
      const req = requisicaoAssinada();
      assert.equal(validar(Buffer.from(req.corpo, 'utf8'), req.cabecalhos).id, req.id);
    });

    test(`${nome}: aceita X-Signature com mais de uma assinatura se uma conferir`, () => {
      const req = requisicaoAssinada();
      const timestamp = Number(req.cabecalhos['x-timestamp']);
      const antiga = assinarComoAAssinAPI(OUTRO_SEGREDO, req.id, timestamp, req.corpo);
      const cabecalhos = { ...req.cabecalhos, 'x-signature': `${antiga}, ${req.cabecalhos['x-signature']}` };
      assert.equal(validar(req.corpo, cabecalhos).id, req.id);
    });
  }
});

describe('servidor Express', () => {
  const processados: string[] = [];
  let servidor: Server;
  let url: string;

  before(async () => {
    const app = criarApp({
      segredo: SEGREDO,
      processar: async (evento) => {
        processados.push(evento.id);
      },
    });
    servidor = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => servidor.once('listening', () => resolve()));
    url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}${ROTA_DO_WEBHOOK}`;
  });

  after(() => {
    servidor.close();
  });

  const enviar = (req: Requisicao) => fetch(url, { method: 'POST', headers: req.cabecalhos, body: req.corpo });
  const proximaVolta = () => new Promise((resolve) => setImmediate(resolve));

  test('responde 200 ao evento válido e processa uma vez; o repetido recebe 200 e não é processado', async () => {
    const req = requisicaoAssinada();

    const primeira = await enviar(req);
    assert.equal(primeira.status, 200);
    assert.deepEqual(await primeira.json(), { recebido: true });

    const repetida = await enviar(req);
    assert.equal(repetida.status, 200);
    assert.deepEqual(await repetida.json(), { recebido: true, repetido: true });

    await proximaVolta();
    assert.deepEqual(
      processados.filter((id) => id === req.id),
      [req.id],
    );
  });

  test('responde 401 a corpo alterado', async () => {
    const req = requisicaoAssinada();
    const resposta = await enviar({ ...req, corpo: req.corpo.replace('"COMPLETED"', '"CANCELLED"') });
    assert.equal(resposta.status, 401);
  });

  test('responde 401 a evento fora da janela de tempo', async () => {
    const resposta = await enviar(requisicaoAssinada({ timestamp: agoraEmSegundos() - 301 }));
    assert.equal(resposta.status, 401);
  });
});
