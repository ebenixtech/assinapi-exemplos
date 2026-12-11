# API da AssinAPI com curl

As chamadas HTTP mínimas para mandar um PDF para assinatura e buscar o resultado. Os exemplos usam `jq` para montar e ler JSON.

Sandbox e Produção usam a mesma URL, `https://api.assinapi.com.br/v1`; o ambiente sai da chave (`ask_test_...` ou `ask_live_...`). Todas as chamadas levam `Authorization: Bearer $ASSINAPI_SECRET_KEY`.

```bash
export ASSINAPI_SECRET_KEY=ask_test_xxx   # só no seu terminal ou servidor
```

## Caminho curto: uma chamada cria e envia

```bash
# 1. Criar e enviar. O PDF vai em base64 dentro do JSON.
base64 < contrato.pdf | tr -d '\n' \
  | jq -Rs '{ title: "Contrato de exemplo", signatureLevel: "SIMPLE",
              document: { filename: "contrato.pdf", contentBase64: . },
              signer: { name: "Pessoa de Teste", email: "pessoa@teste.invalid" } }' \
  | curl -sS -X POST https://api.assinapi.com.br/v1/signature-requests \
      -H "Authorization: Bearer $ASSINAPI_SECRET_KEY" \
      -H "Content-Type: application/json" \
      -H "Idempotency-Key: $(uuidgen)" \
      --data-binary @-
# A resposta traz "id" (sigreq_...) e "signingUrl".

# 2. Consultar. "completed": true quando o PDF assinado já pode ser baixado.
curl -sS https://api.assinapi.com.br/v1/signature-requests/sigreq_xxx \
  -H "Authorization: Bearer $ASSINAPI_SECRET_KEY"

# 3. Baixar o PDF assinado, com a página de assinaturas e a trilha de auditoria.
curl -sS https://api.assinapi.com.br/v1/signature-requests/sigreq_xxx/download \
  -H "Authorization: Bearer $ASSINAPI_SECRET_KEY" -o contrato-assinado.pdf
```

`SIMPLE` dispensa o CPF. A assinatura avançada (`ADVANCED`, padrão) exige `cpf` no signatário.

## Caminho granular: um passo por chamada

Use quando precisa de vários PDFs, vários signatários ou de posicionar as assinaturas. O [`fluxo.sh`](fluxo.sh) roda esta sequência:

| Passo | Chamada | O que faz |
|---|---|---|
| 1 | `POST /v1/envelopes` | Cria o envelope em rascunho (`DRAFT`). |
| 2 | `POST /v1/envelopes/{id}/documents` | Anexa o PDF (multipart, campo `file`). |
| 3 | `POST /v1/envelopes/{id}/signers` | Adiciona quem assina. |
| 4 | `POST /v1/envelopes/{id}/send` | Envia. Os links de assinatura (`signingLinks`) aparecem só nesta resposta. |
| 5 | `GET /v1/envelopes/{id}` | Status do envelope e de cada signatário. |
| 6 | `GET /v1/envelopes/{id}/download` | PDF assinado, depois de `COMPLETED`. `?type=certificate` baixa o certificado. |

```bash
./fluxo.sh caminho/do/contrato.pdf     # passos 1 a 5
./fluxo.sh --baixar env_xxx            # passo 6, depois que todos assinarem
```

Os `POST` em JSON levam `Idempotency-Key`: repetir a chamada com a mesma chave devolve a resposta original, sem duplicar.

## Em vez de consultar, receba o webhook

```bash
curl -X POST https://api.assinapi.com.br/v1/webhooks \
  -H "Authorization: Bearer $ASSINAPI_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "url": "https://seu-dominio.com.br/api/webhooks/assinapi", "events": ["envelope.completed", "signer.signed"] }'
# Guarde o "secret" (whsec_...) da resposta em ASSINAPI_WEBHOOK_SECRET. Ele aparece uma vez.
```

Veja como validar em [`nextjs-webhook`](../nextjs-webhook) e [`express-webhook-sem-sdk`](../express-webhook-sem-sdk).

## Erros

Toda resposta de erro tem o mesmo formato. O `code` é estável e o `requestId` ajuda o suporte a achar a chamada.

```json
{ "error": { "code": "SANDBOX_EMAIL_NOT_ALLOWED", "message": "...", "hint": "...", "requestId": "..." } }
```

Mais: [Quickstart](https://www.assinapi.com.br/docs/quickstart) · [Documentos](https://www.assinapi.com.br/docs/documents) · [Webhooks](https://www.assinapi.com.br/docs/webhooks)
