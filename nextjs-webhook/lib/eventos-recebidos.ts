/**
 * Idempotência dos webhooks.
 *
 * A AssinAPI reenvia um evento quando o seu servidor erra ou demora, e o X-Event-Id (igual ao "id"
 * do corpo) se repete em todas as tentativas. Guardar o id e ignorar o repetido evita, por exemplo,
 * marcar o mesmo contrato como assinado duas vezes ou mandar dois e-mails ao cliente.
 *
 * ATENÇÃO: este exemplo guarda os ids na memória de um único processo. Eles somem quando o servidor
 * reinicia e não são compartilhados entre instâncias (serverless, vários containers). Em produção,
 * use o banco: uma tabela com o id do evento como chave única e
 *   INSERT INTO webhook_eventos (id) VALUES ($1) ON CONFLICT (id) DO NOTHING
 * Se nenhuma linha foi inserida, o evento é repetido.
 */

const VALIDADE_MS = 24 * 60 * 60 * 1000;
const LIMITE_DE_IDS = 10_000;

/** id do evento -> instante (ms) em que deixa de ser lembrado. O Map mantém a ordem de inserção. */
const recebidos = new Map<string, number>();

/** Registra o id e devolve true na primeira vez; false se o evento já tinha chegado. */
export function registrarSeNovo(idDoEvento: string, agora = Date.now()): boolean {
  esquecerAntigos(agora);
  if (recebidos.has(idDoEvento)) return false;
  recebidos.set(idDoEvento, agora + VALIDADE_MS);
  return true;
}

/** Remove os vencidos e, se passar do limite, os mais antigos. Como a validade é fixa, os mais antigos vêm primeiro. */
function esquecerAntigos(agora: number): void {
  for (const [id, expiraEm] of recebidos) {
    if (expiraEm > agora && recebidos.size < LIMITE_DE_IDS) break;
    recebidos.delete(id);
  }
}
