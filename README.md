# Exemplos da AssinAPI

Exemplos prontos para integrar a [AssinAPI](https://www.assinapi.com.br), uma [API de assinatura eletrônica](https://www.assinapi.com.br/api-assinatura-eletronica) feita para quem desenvolve no Brasil. Cada pasta é um projeto independente: entre nela, instale e rode.

## Exemplos

| Pasta | O que mostra |
|---|---|
| [`node-sdk-enviar-documento`](node-sdk-enviar-documento) | Envia um PDF para assinatura com o SDK oficial `@assinapi/sdk` e imprime o link de assinatura. |
| [`nextjs-webhook`](nextjs-webhook) | Route Handler do Next.js (App Router) que valida o webhook com o SDK, ignora evento repetido e responde 2xx na hora. |
| [`express-webhook-sem-sdk`](express-webhook-sem-sdk) | Validação HMAC feita à mão em Node + Express, com teste que confere o resultado contra o SDK. |
| [`curl`](curl) | Sequência HTTP mínima: criar, enviar, consultar o status e baixar o PDF assinado. |

## Como rodar

1. [Crie uma conta](https://www.assinapi.com.br/signup). O Sandbox vem junto.
2. No painel, em **API Keys**, crie uma chave de Sandbox (`ask_test_...`). Ela aparece uma única vez.
3. Entre na pasta do exemplo e siga o README dela. Por exemplo:

```bash
cd node-sdk-enviar-documento
cp .env.example .env      # coloque a sua chave ask_test_...
npm install
npm start
```

Os exemplos em Node pedem Node.js 20.12 ou mais novo (22 recomendado). O de curl pede `curl` e `jq`.

O passo a passo completo está no [Quickstart](https://www.assinapi.com.br/docs/quickstart).

## Sandbox: grátis e sem enviar nada a cliente real

- Chaves `ask_test_...` usam o Sandbox. Tudo nele é gratuito e não consome a franquia do plano.
- O Sandbox não manda convite para cliente real. Só recebem convite os até 3 e-mails de teste que a sua organização cadastra no painel (**Sandbox > Configurações de teste do Sandbox**) e os aliases `+algo` deles; enquanto nenhum estiver cadastrado, valem os e-mails dos membros da organização. Domínios reservados, como `@teste.invalid`, são aceitos e o envio é descartado. Qualquer outro endereço recebe `422 SANDBOX_EMAIL_NOT_ALLOWED`. Escolhendo WhatsApp, nenhuma mensagem é enviada.
- O código de confirmação é sempre `123456`, e os documentos levam a marca d'água "SEM VALOR JURÍDICO".
- Para ir para Produção, troque só a chave por uma `ask_live_...`. A URL da API é a mesma: `https://api.assinapi.com.br/v1`.

Detalhes em [Sandbox e Produção](https://www.assinapi.com.br/docs/sandbox).

## A secret key fica no servidor

- `ASSINAPI_SECRET_KEY` (`ask_test_...` ou `ask_live_...`) cria e envia documentos em nome da sua conta. Use só no backend: nunca no navegador, em app mobile, em variável `NEXT_PUBLIC_` ou no repositório.
- Os arquivos `.env` estão no `.gitignore`. Faça commit só do `.env.example`.
- O segredo do webhook (`whsec_...`) é outro valor e fica em `ASSINAPI_WEBHOOK_SECRET`. Ele só confere os eventos que chegam; não chama a API.
- Os exemplos não gravam o corpo dos webhooks no log, porque ele traz nome e e-mail de pessoas.

## Webhooks em poucas linhas

- Cada evento chega com `X-Signature: v1=<hex>`, `X-Event-Id`, `X-Timestamp` e `X-Environment`.
- A assinatura é o HMAC-SHA256, em hex, de `{X-Event-Id}.{X-Timestamp}.{corpo bruto}` com o seu `whsec_...`.
- Recuse eventos com `X-Timestamp` a mais de 300 s do relógio e ignore `X-Event-Id` repetido.
- Responda 2xx em até 10 s. Com erro ou demora, a AssinAPI reenvia com intervalos crescentes (até 8 tentativas).

Para receber os eventos do Sandbox na sua máquina, use a [CLI](https://www.npmjs.com/package/@assinapi/cli):

```bash
npm install -g @assinapi/cli
assinapi login                                                   # cole a chave ask_test_...
assinapi listen --forward-to localhost:3000/api/webhooks/assinapi
assinapi trigger envelope.completed                              # em outro terminal
```

O guia [Como validar webhook com HMAC](https://www.assinapi.com.br/blog/validar-webhook-hmac) explica cada passo, com reentrega e idempotência.

## Links

- [Site da AssinAPI](https://www.assinapi.com.br)
- [API de assinatura eletrônica](https://www.assinapi.com.br/api-assinatura-eletronica)
- [Documentação](https://www.assinapi.com.br/docs)
- [Quickstart: primeira assinatura no Sandbox](https://www.assinapi.com.br/docs/quickstart)
- [Webhooks: formato, assinatura e reenvios](https://www.assinapi.com.br/docs/webhooks)
- [Integrações por plataforma](https://www.assinapi.com.br/integracoes)
- [Blog](https://www.assinapi.com.br/blog)
- [Como validar webhook com HMAC](https://www.assinapi.com.br/blog/validar-webhook-hmac)
- SDK no npm: [`@assinapi/sdk`](https://www.npmjs.com/package/@assinapi/sdk)

Dúvidas ou problemas com a API: [fale com a equipe](https://www.assinapi.com.br/contato).

## Licença

[MIT](LICENSE). A AssinAPI é um produto da Ebenix Tecnologia Inova Simples (I.S.).
