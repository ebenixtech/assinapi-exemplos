# Webhook da AssinAPI no Next.js (App Router)

Route Handler que recebe os eventos da AssinAPI (`envelope.completed`, `signer.signed` e outros), valida a assinatura HMAC com o SDK, ignora evento repetido e responde 2xx na hora.

| Arquivo | O que faz |
|---|---|
| [`app/api/webhooks/assinapi/route.ts`](app/api/webhooks/assinapi/route.ts) | A rota `POST /api/webhooks/assinapi`. |
| [`lib/eventos-recebidos.ts`](lib/eventos-recebidos.ts) | Idempotência pelo id do evento, em memória. Leia o comentário antes de ir para produção. |
| [`lib/processar-evento.ts`](lib/processar-evento.ts) | Onde entra a sua regra de negócio. |

## Rodar na sua máquina

1. Instale as dependências e a CLI:

   ```bash
   npm install
   npm install -g @assinapi/cli
   assinapi login      # cole a chave ask_test_...
   ```

2. Encaminhe os eventos do Sandbox para a sua máquina. A CLI imprime "Webhook secret desta sessão: whsec_...":

   ```bash
   assinapi listen --forward-to localhost:3000/api/webhooks/assinapi
   ```

3. Em outro terminal, coloque esse segredo no `.env.local` e suba o Next:

   ```bash
   cp .env.example .env.local    # ASSINAPI_WEBHOOK_SECRET=whsec_... da sessão
   npm run dev
   ```

4. Dispare um evento de teste:

   ```bash
   assinapi trigger envelope.completed
   ```

   No terminal do Next aparece `[assinapi] whevt_... envelope.completed envelope=env_... (evento de teste)`.

## Em produção

1. Cadastre a URL pública em HTTPS (ex.: `https://seu-dominio.com.br/api/webhooks/assinapi`) no painel, em **Webhooks > Adicionar endpoint**, ou por `POST /v1/webhooks`.
2. Copie o `whsec_...` (aparece uma vez) para `ASSINAPI_WEBHOOK_SECRET` nas variáveis do servidor, sem o prefixo `NEXT_PUBLIC_`.
3. Troque a idempotência em memória por uma tabela com o id do evento como chave única.
4. No painel, abra o endpoint e clique em **Enviar evento de teste**.

## O que a rota faz

- Lê o corpo bruto com `request.text()`. Nunca chame `request.json()` antes de validar.
- Responde 401 quando a assinatura não confere, o evento está fora da janela de 300 s ou o `X-Event-Id` não bate com o corpo.
- Responde 500 se o segredo não estiver configurado, para a AssinAPI tentar de novo depois.
- Responde 2xx em até 10 s e processa depois da resposta com `after()`. Com erro ou demora, a AssinAPI reenvia com intervalos crescentes (até 8 tentativas).
- Evento repetido recebe 200 com `"repetido": true` e não é processado de novo.

Mais: [Webhooks](https://www.assinapi.com.br/docs/webhooks) · [Integração com Next.js](https://www.assinapi.com.br/integracoes/nextjs) · [Como validar webhook com HMAC](https://www.assinapi.com.br/blog/validar-webhook-hmac)
