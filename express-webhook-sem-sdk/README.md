# Webhook da AssinAPI em Express, sem SDK

Para quem não quer ou não pode usar o SDK: a validação HMAC feita à mão com `node:crypto`, em [`src/verificar-assinatura.ts`](src/verificar-assinatura.ts). A lógica é a mesma do `constructWebhookEvent` do `@assinapi/sdk`, e o teste confere as duas lado a lado. Serve de base para portar para outra linguagem.

## Como a assinatura é feita

Cada evento chega com `X-Signature`, `X-Event-Id`, `X-Timestamp` (segundos) e `X-Environment`.

```text
X-Signature = "v1=" + hex( HMAC_SHA256( whsec_do_endpoint, X-Event-Id + "." + X-Timestamp + "." + corpo_bruto ) )
```

As conferências, nesta ordem:

1. Os três cabeçalhos estão presentes.
2. `X-Timestamp` está a no máximo 300 s do relógio, para trás ou para a frente.
3. A assinatura esperada é comparada em tempo constante (`timingSafeEqual`) com cada valor de `X-Signature` separado por vírgula.
4. O `id` do corpo é igual ao `X-Event-Id`.

## Rodar

```bash
cp .env.example .env     # ASSINAPI_WEBHOOK_SECRET=whsec_...
npm install
npm start                # http://localhost:3000/api/webhooks/assinapi
```

Para receber eventos do Sandbox na sua máquina, use a CLI: `assinapi listen --forward-to localhost:3000/api/webhooks/assinapi` (coloque no `.env` o segredo que ela imprime) e `assinapi trigger envelope.completed`.

## Teste de ida e volta

```bash
npm test
```

O teste assina um evento no formato da AssinAPI com um segredo fictício e confere que:

- a validação manual aceita o evento;
- o SDK (instalado só como `devDependency`) aceita o mesmo corpo e os mesmos cabeçalhos e devolve o mesmo evento;
- as duas recusam corpo alterado, timestamp fora da janela (passado e futuro), segredo errado, `X-Event-Id` diferente e cabeçalhos ausentes;
- as duas aceitam corpo em `Buffer` e `X-Signature` com mais de uma assinatura;
- o servidor Express responde 200 ao evento válido, 200 sem processar de novo ao repetido e 401 ao alterado ou antigo.

## Cuidados no Express

- Use `express.raw({ type: 'application/json' })` só na rota do webhook. Um `express.json()` global registrado antes dela troca o corpo por um objeto e a assinatura nunca confere.
- Proxy ou middleware que reescreve o corpo (minifica o JSON, troca a codificação) também quebra a validação: o corpo tem de chegar byte a byte.
- A idempotência em memória só vale para um processo. Em produção, use uma tabela com o id do evento como chave única.

Mais: [Webhooks](https://www.assinapi.com.br/docs/webhooks) · [Como validar webhook com HMAC](https://www.assinapi.com.br/blog/validar-webhook-hmac) · [Integração com Node.js](https://www.assinapi.com.br/integracoes/node)
