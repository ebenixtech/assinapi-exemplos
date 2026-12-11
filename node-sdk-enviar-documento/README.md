# Enviar um PDF para assinatura com o SDK (Node.js)

Script em TypeScript que usa o SDK oficial [`@assinapi/sdk`](https://www.assinapi.com.br/docs/sdk) para mandar um PDF para assinatura eletrônica e imprimir o link de assinatura. Uma chamada (`POST /v1/signature-requests`) cria o documento, cadastra quem assina e envia o convite.

## Rodar

```bash
cp .env.example .env            # coloque a sua chave de Sandbox (ask_test_...)
npm install
npm start                       # usa o contrato-exemplo.pdf desta pasta
npm start -- caminho/do/seu.pdf # ou o seu PDF
```

Saída esperada:

```text
Pedido de assinatura: sigreq_xxx (SENT, SANDBOX)
Link de assinatura:   https://assinapi.com.br/s/...
```

Abra o link e assine. Depois:

```bash
npm run status -- sigreq_xxx    # mostra o status e, se concluído, baixa sigreq_xxx-assinado.pdf
```

Em produção, troque a consulta pelo webhook `envelope.completed` (veja [`nextjs-webhook`](../nextjs-webhook)).

## O que observar no código

- `new AssinAPI()` lê `ASSINAPI_SECRET_KEY` do ambiente. Rode só no servidor.
- `signatureLevel: 'SIMPLE'`: a pessoa assina pelo link, sem CPF. A avançada (`ADVANCED`, padrão da API) exige `cpf` no signatário; no Sandbox, `GET /v1/sandbox/identities` devolve CPFs de teste.
- `idempotencyKey`: repetir a chamada com a mesma chave devolve a resposta original, sem criar outro documento. Sem ela, o SDK gera uma chave por chamada e a reaproveita nas novas tentativas automáticas.
- Erros chegam como `AssinAPIError`, com `code` estável (ex.: `SANDBOX_EMAIL_NOT_ALLOWED`), `hint` e `requestId`.
- Com uma chave `ask_live_...`, o script para e pede `PERMITIR_PRODUCAO=sim`.

## Variáveis

| Variável | Para que serve |
|---|---|
| `ASSINAPI_SECRET_KEY` | Chave secreta. No Sandbox, `ask_test_...`. |
| `ASSINAPI_PROJECT_ID` | Só para chaves "Todos os projetos". |
| `SIGNER_NAME`, `SIGNER_EMAIL` | Quem assina. No Sandbox, um e-mail de teste da organização ou um domínio reservado como `@teste.invalid`. |
| `EXTERNAL_ID` | Opcional. O seu identificador do documento; volta nos webhooks em `data.envelope.externalId`. |

O `contrato-exemplo.pdf` é fictício e serve só para teste.

Mais: [Quickstart](https://www.assinapi.com.br/docs/quickstart) · [SDK](https://www.assinapi.com.br/docs/sdk) · [Integração com Node.js](https://www.assinapi.com.br/integracoes/node)
