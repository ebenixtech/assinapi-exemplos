#!/usr/bin/env bash
# Fluxo mínimo da API da AssinAPI com curl: criar o envelope, anexar o PDF, adicionar quem assina,
# enviar, consultar o status e baixar o PDF assinado.
#
# Requisitos: bash, curl e jq (uuidgen é opcional).
#
#   export ASSINAPI_SECRET_KEY=ask_test_xxx      # chave de Sandbox, só no seu terminal ou servidor
#   ./fluxo.sh caminho/do/contrato.pdf           # passos 1 a 5: cria, envia e mostra o status
#   ./fluxo.sh --baixar env_xxx                  # passo 6: depois que todos assinarem
#
# Documentação: https://www.assinapi.com.br/docs/quickstart
set -euo pipefail

API="${API:-https://api.assinapi.com.br/v1}"
: "${ASSINAPI_SECRET_KEY:?Defina ASSINAPI_SECRET_KEY com a sua chave de Sandbox (ask_test_...)}"

if [[ "$ASSINAPI_SECRET_KEY" == ask_live_* && "${PERMITIR_PRODUCAO:-}" != "sim" ]]; then
  echo "Chave de Produção (ask_live_...) detectada. Este exemplo foi feito para o Sandbox (ask_test_...)." >&2
  echo "Em Produção o convite vai para a pessoa de verdade e conta na franquia. Para seguir: PERMITIR_PRODUCAO=sim" >&2
  exit 1
fi

# Chave de idempotência por operação: repetir a chamada com a mesma chave devolve a resposta original.
nova_chave() { uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid; }

# Faz a chamada e guarda o corpo em CORPO. Com HTTP 4xx/5xx mostra o erro da API e para o script.
chamar() {
  local resposta status
  resposta="$(curl -sS -w '\n%{http_code}' -H "Authorization: Bearer $ASSINAPI_SECRET_KEY" "$@")"
  status="${resposta##*$'\n'}"
  CORPO="${resposta%$'\n'*}"
  if (( status >= 400 )); then
    echo "Erro HTTP $status:" >&2
    jq . <<<"$CORPO" >&2 2>/dev/null || echo "$CORPO" >&2
    exit 1
  fi
}

baixar() {
  local envelope_id="$1" arquivo status
  chamar "$API/envelopes/$envelope_id"
  status="$(jq -r .status <<<"$CORPO")"
  if [[ "$status" != "COMPLETED" ]]; then
    echo "Envelope $envelope_id está em $status. Baixe depois que todos assinarem (ou espere o webhook envelope.completed)."
    exit 0
  fi

  # 6. PDF assinado, com a página de assinaturas e a trilha de auditoria. ?type=certificate baixa o certificado.
  arquivo="$envelope_id-assinado.pdf"
  status="$(curl -sS -o "$arquivo" -w '%{http_code}' -H "Authorization: Bearer $ASSINAPI_SECRET_KEY" "$API/envelopes/$envelope_id/download")"
  if (( status >= 400 )); then
    echo "Erro HTTP $status:" >&2
    cat "$arquivo" >&2
    rm -f "$arquivo"
    exit 1
  fi
  echo "PDF assinado salvo em $arquivo"
}

if [[ "${1:-}" == "--baixar" ]]; then
  baixar "${2:?Uso: ./fluxo.sh --baixar env_xxx}"
  exit 0
fi

PDF="${1:?Uso: ./fluxo.sh caminho/do/contrato.pdf}"
[[ -f "$PDF" ]] || { echo "Arquivo não encontrado: $PDF" >&2; exit 1; }

# 1. Cria o envelope (rascunho). SIMPLE: assinatura pelo link do e-mail, sem CPF.
#    A avançada (ADVANCED, padrão) exige "cpf" no signatário.
chamar -X POST "$API/envelopes" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(nova_chave)" \
  -d '{ "title": "Contrato de exemplo", "signatureLevel": "SIMPLE", "expirationDays": 7 }'
ENVELOPE_ID="$(jq -r .id <<<"$CORPO")"
echo "1. Envelope criado: $ENVELOPE_ID"

# 2. Anexa o PDF (multipart, campo "file"). A AssinAPI calcula o SHA-256 dos bytes guardados.
chamar -X POST "$API/envelopes/$ENVELOPE_ID/documents" \
  -F "file=@$PDF;type=application/pdf"
echo "2. PDF anexado"

# 3. Adiciona quem assina. No Sandbox só os e-mails de teste da sua organização recebem o convite;
#    com um domínio reservado, como @teste.invalid, o envio é descartado e você usa o link do passo 4.
SIGNATARIO="$(jq -n --arg nome "${SIGNER_NAME:-Pessoa de Teste}" --arg email "${SIGNER_EMAIL:-pessoa@teste.invalid}" '{ name: $nome, email: $email }')"
chamar -X POST "$API/envelopes/$ENVELOPE_ID/signers" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(nova_chave)" \
  -d "$SIGNATARIO"
echo "3. Signatário adicionado: $(jq -r .id <<<"$CORPO")"

# 4. Envia. O PDF fica imutável e os links de assinatura aparecem só nesta resposta: guarde-os.
chamar -X POST "$API/envelopes/$ENVELOPE_ID/send" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(nova_chave)" \
  -d '{ "notify": true }'
echo "4. Enviado. Links de assinatura:"
jq -r '.signingLinks[] | "   \(.signingUrl)"' <<<"$CORPO"

# 5. Consulta o status do envelope e de cada signatário.
chamar "$API/envelopes/$ENVELOPE_ID"
echo "5. Status: $(jq -r .status <<<"$CORPO")"
jq -r '.signers[] | "   signatário \(.id): \(.status)"' <<<"$CORPO"

echo
echo "Depois que todos assinarem: ./fluxo.sh --baixar $ENVELOPE_ID"
