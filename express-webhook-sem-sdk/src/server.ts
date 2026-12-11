import { ROTA_DO_WEBHOOK, criarApp } from './app.js';

// Carrega o .env da pasta atual, se existir. Variáveis já definidas no ambiente têm prioridade.
try {
  process.loadEnvFile();
} catch (erro) {
  if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
}

const segredo = process.env.ASSINAPI_WEBHOOK_SECRET;
if (!segredo) {
  console.error('Defina ASSINAPI_WEBHOOK_SECRET (o whsec_... do endpoint) no .env ou no ambiente.');
  process.exit(1);
}

const porta = Number(process.env.PORT ?? 3000);
criarApp({ segredo }).listen(porta, () => {
  console.log(`Recebendo webhooks da AssinAPI em http://localhost:${porta}${ROTA_DO_WEBHOOK}`);
});
