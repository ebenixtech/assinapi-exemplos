/**
 * Envia um PDF para assinatura com o SDK oficial da AssinAPI e imprime o link de assinatura.
 *
 *   npm start                              usa o contrato-exemplo.pdf desta pasta
 *   npm start -- caminho/do/arquivo.pdf    usa o seu PDF
 *
 * Documentação: https://www.assinapi.com.br/docs/quickstart
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { AssinAPI, AssinAPIError } from '@assinapi/sdk';
import { carregarEnv } from './env.js';

carregarEnv();

async function main(): Promise<void> {
  const caminhoDoPdf = process.argv[2] ?? 'contrato-exemplo.pdf';

  // Lê ASSINAPI_SECRET_KEY do ambiente. Rode só no servidor: a secret key nunca vai para o navegador.
  const assinapi = new AssinAPI();

  if (assinapi.environment === 'PRODUCTION' && process.env.PERMITIR_PRODUCAO !== 'sim') {
    console.error('Chave de Produção (ask_live_...) detectada. Este exemplo foi feito para o Sandbox (ask_test_...).');
    console.error('Em Produção o convite vai para a pessoa de verdade e o documento conta na franquia do plano.');
    console.error('Se é isso mesmo, rode de novo com PERMITIR_PRODUCAO=sim.');
    process.exitCode = 1;
    return;
  }

  // O seu identificador (ex.: o id do contrato no seu sistema). Volta nos webhooks em data.envelope.externalId.
  const externalId = process.env.EXTERNAL_ID ?? `exemplo-${Date.now()}`;

  const pedido = await assinapi.signatureRequests.create(
    {
      title: 'Contrato de exemplo',
      file: await readFile(caminhoDoPdf),
      filename: basename(caminhoDoPdf),
      // SIMPLE: a pessoa assina pelo link enviado por e-mail, sem CPF. A avançada (ADVANCED, padrão da API)
      // exige o CPF do signatário no campo "cpf"; no Sandbox, GET /v1/sandbox/identities devolve CPFs de teste.
      signatureLevel: 'SIMPLE',
      signer: {
        name: process.env.SIGNER_NAME ?? 'Pessoa de Teste',
        // No Sandbox, só os e-mails de teste da sua organização recebem o convite. Domínios reservados,
        // como @teste.invalid, são aceitos e o envio é descartado: assine pelo link impresso abaixo.
        email: process.env.SIGNER_EMAIL ?? 'pessoa@teste.invalid',
      },
      externalId,
    },
    // Mesma chave, mesma resposta: se o processo cair e repetir a chamada, não nasce um segundo documento.
    { idempotencyKey: `enviar-${externalId}` },
  );

  const link = pedido.signingUrl ?? pedido.signers[0]?.signingUrl ?? '(sem link nesta resposta)';
  console.log(`Pedido de assinatura: ${pedido.id} (${pedido.status}, ${assinapi.environment})`);
  console.log(`Link de assinatura:   ${link}`);
  console.log('');
  console.log('Guarde o link agora: ele só aparece na criação (e nos lembretes).');
  console.log(`Depois de assinar, consulte e baixe o PDF: npm run status -- ${pedido.id}`);
}

main().catch((erro: unknown) => {
  if (erro instanceof AssinAPIError) {
    // message já traz o código estável (ex.: SANDBOX_EMAIL_NOT_ALLOWED) e o requestId para o suporte.
    console.error(`Erro da AssinAPI (HTTP ${erro.status}): ${erro.message}`);
    if (erro.hint) console.error(`Como resolver: ${erro.hint}`);
    if (erro.docs) console.error(`Documentação: ${erro.docs}`);
  } else {
    console.error(erro instanceof Error ? erro.message : erro);
  }
  process.exitCode = 1;
});
