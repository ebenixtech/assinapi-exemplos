/**
 * Consulta um pedido de assinatura e, quando já foi concluído, baixa o PDF assinado
 * (com a página de assinaturas e a trilha de auditoria).
 *
 *   npm run status -- sigreq_xxx
 *
 * Em produção, prefira o webhook envelope.completed a consultar em laço.
 */
import { writeFile } from 'node:fs/promises';
import { AssinAPI, AssinAPIError } from '@assinapi/sdk';
import { carregarEnv } from './env.js';

carregarEnv();

async function main(): Promise<void> {
  const id = process.argv[2];
  if (!id) {
    console.error('Uso: npm run status -- sigreq_xxx');
    process.exitCode = 1;
    return;
  }

  const assinapi = new AssinAPI();
  const pedido = await assinapi.signatureRequests.get(id);

  console.log(`${pedido.id}: ${pedido.status}`);
  console.log(pedido.nextStep);
  for (const signatario of pedido.signers) {
    console.log(`  ${signatario.signingOrder}. ${signatario.status}${signatario.signedAt ? ` em ${signatario.signedAt}` : ''}`);
  }

  if (!pedido.completed) {
    console.log('Ainda não concluído. Rode de novo depois que todos assinarem.');
    return;
  }

  const pdf = await assinapi.signatureRequests.download(id);
  const arquivo = `${id}-assinado.pdf`;
  await writeFile(arquivo, pdf);
  console.log(`PDF assinado salvo em ${arquivo} (${pdf.length} bytes).`);
  console.log(`Verificação pública: ${pedido.verifyUrl}`);
}

main().catch((erro: unknown) => {
  if (erro instanceof AssinAPIError) {
    console.error(`Erro da AssinAPI (HTTP ${erro.status}): ${erro.message}`);
    if (erro.hint) console.error(`Como resolver: ${erro.hint}`);
  } else {
    console.error(erro instanceof Error ? erro.message : erro);
  }
  process.exitCode = 1;
});
