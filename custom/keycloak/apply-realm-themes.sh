#!/usr/bin/env bash
# Aplica o tema "stevanini" nos realms (idempotente; roda quantas vezes quiser).
#   master      -> login + admin + account = stevanini, nome "Stevanini Auth", pt-BR
#   marketplace -> só account = stevanini (o login dele é o tema "marketplace"); pulado se o realm não existe
# Uso local:   docker exec -i infra_keycloak bash -s < custom/keycloak/apply-realm-themes.sh
# Chamado por scripts/install-infra.sh. Se o admin bootstrap foi apagado, passe KC_ADMIN_USER/KC_ADMIN_PASSWORD (docker exec -e ...).
set -euo pipefail
K=/opt/keycloak/bin/kcadm.sh

for i in $(seq 1 90); do
  $K config credentials --server http://localhost:8080 --realm master \
    --user "${KC_ADMIN_USER:-$KC_BOOTSTRAP_ADMIN_USERNAME}" --password "${KC_ADMIN_PASSWORD:-$KC_BOOTSTRAP_ADMIN_PASSWORD}" >/dev/null 2>&1 && break
  [ "$i" -lt 90 ] || { echo "erro: Keycloak não aceitou o login do admin em 90 tentativas" >&2; exit 1; }
  sleep 2
done

$K update realms/master -s loginTheme=stevanini -s adminTheme=stevanini -s accountTheme=stevanini \
  -s displayName="Stevanini Auth" -s internationalizationEnabled=true -s 'supportedLocales=["pt-BR"]' -s defaultLocale=pt-BR

if $K get realms/marketplace --fields realm >/dev/null 2>&1; then
  $K update realms/marketplace -s accountTheme=stevanini
fi
echo "ok: tema stevanini aplicado (master login/admin/account; marketplace account)"
