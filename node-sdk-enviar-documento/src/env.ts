/**
 * Carrega o arquivo .env da pasta atual, se existir (Node 20.12 ou mais novo).
 * Variáveis que já estão no ambiente têm prioridade sobre as do arquivo.
 */
export function carregarEnv(): void {
  try {
    process.loadEnvFile();
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
  }
}
