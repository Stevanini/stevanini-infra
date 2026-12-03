# stevanini-infra

Infra **compartilhada** para uma VPS: **PostgreSQL 18**, **Valkey 8** e **SeaweedFS** (API S3), tudo em Docker Compose e instalado com um único comando. Roda **uma vez por servidor**; cada loja/app é instalada depois pelo `install-tenant.sh` do respectivo repositório, usando a rede `shared_net`.

## Início rápido

Na VPS (Linux com Docker), numa pasta vazia:

```bash
mkdir -p /opt/infra && cd /opt/infra
curl -fsSL https://raw.githubusercontent.com/Stevanini/stevanini-infra/master/scripts/install-infra.sh | bash -s --
```

Ao final, Postgres, Valkey e SeaweedFS estão no ar e as credenciais admin ficam em `/opt/infra/.env`.

## Serviços

| Serviço   | Container (`INFRA_PREFIX=infra`) | Porta padrão | Imagem                      |
|-----------|----------------------------------|--------------|-----------------------------|
| Postgres  | `infra_postgres`                 | 5432         | `postgres:18-alpine`        |
| Valkey    | `infra_valkey`                   | 6379         | `valkey/valkey:8-alpine`    |
| SeaweedFS | `infra_seaweedfs` (S3)           | 8333         | `chrislusf/seaweedfs:latest`|
| Keycloak  | `infra_keycloak`                 | 8080         | `quay.io/keycloak/keycloak:26.0` (usa o `infra_postgres`, banco `keycloak`) |
| GlitchTip | `infra_glitchtip`                | 8010         | `glitchtip/glitchtip` (all-in-one; usa `infra_postgres`, banco `glitchtip`, e `infra_valkey` db 1) |
| xprem     | `infra_xprem`                    | 3005 (só localhost) | `ghcr.io/mercuretechnologies/xprem` (servidor de Expo Updates/OTA; usa `infra_postgres`, banco `xprem`) |
| Kong      | `infra_kong`                     | 8000 (proxy), 8001 (admin, só localhost) | `kong:3.8` (DB-less, rotas em `custom/kong/kong.yml`) |

Todos entram na rede Docker externa `shared_net` (criada pelo script se não existir). Apps de outros stacks acessam os serviços pelo nome do container, ex.: `infra_postgres:5432`.

## Pré-requisitos

`docker`, plugin `docker compose` e `openssl`:

```bash
apt update && apt install -y docker.io docker-compose-plugin openssl
```

## Instalação

Rode sempre de uma pasta própria e vazia (ex.: `/opt/infra`). O script recusa rodar dentro do checkout do repositório.

| Cenário                               | Como                                   |
|---------------------------------------|----------------------------------------|
| Repo público (caso atual)             | `curl` direto, como no início rápido   |
| Repo privado, `gh` logado no seu PC   | opção A (o token não vai para a VPS)   |
| Repo privado, `gh` logado na VPS      | opção B                                |

**A) `gh` no seu PC** (PowerShell):

```powershell
$t = gh auth token
ssh root@IP_DA_VPS "mkdir -p /opt/infra && cd /opt/infra && curl -fsSL -H 'Authorization: token $t' https://raw.githubusercontent.com/Stevanini/stevanini-infra/master/scripts/install-infra.sh | bash -s --"
```

**B) `gh` na VPS:**

```bash
gh auth status || gh auth login
mkdir -p /opt/infra && cd /opt/infra
gh api "repos/Stevanini/stevanini-infra/contents/scripts/install-infra.sh?ref=master" \
  -H "Accept: application/vnd.github.raw" | bash -s --
```

**Windows (desenvolvimento local):** use `scripts/install-infra.ps1`.

## Opções

Passe flags após `bash -s --` ou use variáveis de ambiente:

```bash
curl -fsSL https://raw.githubusercontent.com/Stevanini/stevanini-infra/master/scripts/install-infra.sh \
  | INFRA_PREFIX=minha bash -s -- --db-port=5433 --valkey-port=6380 --s3-port=8334
```

| Opção                     | Padrão  | Descrição                                             |
|---------------------------|---------|-------------------------------------------------------|
| `--db-port=N`             | `5432`  | Porta publicada do Postgres                           |
| `--valkey-port=N`          | `6379`  | Porta publicada do Valkey                              |
| `--s3-port=N`             | `8333`  | Porta publicada do S3 (SeaweedFS)                     |
| `INFRA_PREFIX` (env)      | `infra` | Prefixo dos containers (`minha_postgres`, ...)        |

- `INFRA_PREFIX` deve ser o **mesmo valor** usado no `install-tenant.sh`.
- As portas ficam salvas no `.env` e são reaproveitadas nas próximas execuções.

## O que o script faz

1. Gera/atualiza o `.env` (senha admin do Postgres aleatória, só na primeira vez).
2. Gera o `docker-compose.infra.yml`.
3. Cria a rede `shared_net` (se não existir).
4. Ajusta o dono de `data/postgres` (uid 70) e `data/valkey` (uid 999).
5. Sobe os três serviços e espera o Postgres ficar saudável.

É **idempotente**: pode rodar de novo para atualizar, trocar porta ou religar um container parado.

## Arquivos

| Arquivo                     | Função                                                         |
|-----------------------------|----------------------------------------------------------------|
| `scripts/install-infra.sh`          | Instalador para Linux (VPS)                                    |
| `scripts/install-infra.ps1`         | Equivalente para Windows                                       |
| `docker-compose.infra.yml`  | Compose dos serviços (regenerado pelo instalador)              |
| `.env.example`              | Modelo do `.env`                                               |
| `.env` *(gerado)*           | Credenciais admin e portas. **Nunca versionar**                |
| `data/` *(gerado)*          | Volumes persistentes. **Nunca versionar**                      |

## Operação

```bash
cd /opt/infra
docker compose --env-file .env -f docker-compose.infra.yml ps          # status
docker compose --env-file .env -f docker-compose.infra.yml logs -f     # logs
docker compose --env-file .env -f docker-compose.infra.yml pull && \
docker compose --env-file .env -f docker-compose.infra.yml up -d       # atualizar imagens

docker exec infra_valkey valkey-cli ping                                  # deve responder PONG
docker network inspect shared_net                                       # containers conectados
```

### Subir serviços individualmente

```bash
docker compose -f docker-compose.infra.yml up -d postgres   # só o Postgres (idem valkey, seaweedfs)
docker compose -f docker-compose.infra.yml up -d keycloak   # Keycloak (sobe o Postgres junto, se preciso)
```

O Keycloak usa o `infra_postgres` e precisa que o banco `keycloak` já exista. Os scripts de instalação criam o banco; ao subir só pelo compose num servidor novo, crie-o uma vez:

```bash
set -a; . ./.env; set +a
docker exec -i infra_postgres psql -U "$POSTGRES_ADMIN_USER" -d postgres   -c "CREATE ROLE keycloak LOGIN PASSWORD '$KEYCLOAK_DB_PASSWORD'"   -c "CREATE DATABASE keycloak OWNER keycloak"
```

Sem o banco ou com senha diferente da do `.env`, o Keycloak reinicia em loop; veja o motivo em `docker logs infra_keycloak`.

## Segurança

> Este repositório é **público**: nunca commite `.env`, senhas ou o conteúdo de `data/`.

Por padrão as portas são publicadas em `0.0.0.0` e o Valkey não tem senha. Na VPS, restrinja o acesso:

- firewall: `ufw allow from SEU_IP to any port 5432`; ou
- bind local no compose: `127.0.0.1:${POSTGRES_PORT:-5432}:5432` (idem Valkey e S3); ou
- remova `ports:` dos serviços acessados apenas por containers da `shared_net`.

## GlitchTip (telemetria de erros)

Compatível com o SDK do Sentry. Está só no `docker-compose.infra.yml` (o `install-infra.sh` não o sobe). Variáveis `GLITCHTIP_*` no `.env` (ver `.env.example`; `GLITCHTIP_DOMAIN` é a URL pública com esquema, que aparece nos DSNs).

1. Crie o usuário e o banco no Postgres compartilhado (uma vez):

```bash
set -a; . ./.env; set +a
docker exec -i infra_postgres psql -U "$POSTGRES_ADMIN_USER" -d postgres <<SQL
CREATE ROLE "$GLITCHTIP_DB_USER" LOGIN PASSWORD '$GLITCHTIP_DB_PASSWORD';
CREATE DATABASE "$GLITCHTIP_DB_NAME" OWNER "$GLITCHTIP_DB_USER";
SQL
```

2. `docker compose -f docker-compose.infra.yml up -d glitchtip` (as migrations rodam na partida) e abra `http://IP:8010`.
3. Cadastre o primeiro usuário (depois o cadastro fecha), crie a organização e os projetos `backend` e `app`; o DSN de cada um vai em `SENTRY_DSN` (backends) e `EXPO_PUBLIC_SENTRY_DSN` (app). O DSN usa o host de `GLITCHTIP_DOMAIN`: o celular precisa alcançá-lo.
4. E-mail sai só no log (`EMAIL_URL=consolemail://`); para receber alertas defina `GLITCHTIP_EMAIL_URL=smtp://…`.

## xprem (Expo Updates / OTA)

Servidor self-hosted das atualizações OTA do `expo-updates`, projeto de terceiros (MercureTechnologies) com a imagem fixada em `XPREM_VERSION`. Está só no `docker-compose.infra.yml` (o `install-infra.sh` não o sobe). Variáveis `XPREM_*` no `.env` (ver `.env.example`). O app chama `XPREM_BASE_URL` + `/manifest` e o painel fica em `/dashboard`. A porta `3005` só escuta em localhost: o nginx/Cloudflare do host publica o domínio.

> **Guarde `XPREM_DB_KEYS_MASTER_KEY_B64` junto com o `.env` e não a troque.** Ela cifra no banco as chaves que assinam os updates; sem ela o certificado embutido nos apps deixa de valer e é preciso um build novo. `XPREM_ADMIN_*` só criam o primeiro administrador na primeira partida.

1. Crie o usuário e o banco no Postgres compartilhado (uma vez):

```bash
set -a; . ./.env; set +a
docker exec -i infra_postgres psql -U "$POSTGRES_ADMIN_USER" -d postgres <<SQL
CREATE ROLE "$XPREM_DB_USER" LOGIN PASSWORD '$XPREM_DB_PASSWORD';
CREATE DATABASE "$XPREM_DB_NAME" OWNER "$XPREM_DB_USER";
SQL
```

2. `docker compose --env-file .env -f docker-compose.infra.yml up -d xprem` (as migrations rodam na partida) e abra `XPREM_BASE_URL/dashboard`.
3. No painel crie o app e o canal `production`, copie o App ID, gere o token de API e baixe o certificado (`App info`). O certificado vai para o projeto do app (`updates/code-signing.crt`) e o App ID em `updates.requestHeaders` (`expo-app-id`); os dois ficam gravados no build.
4. Publique com `eoas publish` (a mesma versão do servidor); a árvore do git precisa estar limpa.

### Migrar do compose do marketplace

Se o xprem já roda como `marketplace-updates` (`/opt/marketplace`), não crie outro banco: reaproveite o existente.

1. No `.env` da infra copie os valores do `.env.prod` do marketplace: `JWT_SECRET`, `DB_KEYS_MASTER_KEY_B64`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` e o usuário, a senha e o banco do `DB_URL` para `XPREM_DB_USER`, `XPREM_DB_PASSWORD` e `XPREM_DB_NAME` (ex.: `marketplace_ota`). Use `XPREM_BASE_URL` igual ao `BASE_URL` atual.
2. Pare o antigo, que usa a mesma porta: `docker compose -f docker-compose.prod.yml rm -sf marketplace-updates` (em `/opt/marketplace`).
3. Suba o novo (`up -d xprem`). Os updates já publicados ficam no volume `marketplace_marketplace_updates_data`: copie o conteúdo para `./data/xprem` antes do passo 2 se houver algum publicado.
4. Confira `curl -s -o /dev/null -w '%{http_code}' -H 'expo-app-id: <ID>' -H 'expo-protocol-version: 1' -H 'expo-platform: android' -H 'expo-runtime-version: x' -H 'expo-channel-name: production' $XPREM_BASE_URL/manifest` (deve dar `200`).

## Acesso ao S3 (SeaweedFS) com access key

O S3 só aceita requisições assinadas com a access key e a secret key definidas no `.env` (`S3_ACCESS_KEY` e `S3_SECRET_KEY`). Os scripts de instalação geram a secret key aleatória na primeira execução; ao subir só pelo compose, preencha os dois valores antes (ex.: `openssl rand -hex 24`).

As credenciais são repassadas ao container como `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` e dão acesso admin. Para aplicar num servidor já em execução (o container precisa ser recriado):

```bash
docker compose -f docker-compose.infra.yml up -d --force-recreate seaweedfs
```

Teste com o AWS CLI (ou qualquer cliente S3, com path-style):

```bash
set -a; . ./.env; set +a
export AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$S3_SECRET_KEY" AWS_DEFAULT_REGION=us-east-1
aws --endpoint-url http://localhost:${S3_PORT:-8333} s3 mb s3://meu-bucket
aws --endpoint-url http://localhost:${S3_PORT:-8333} s3 ls
```

Sem as credenciais (ou com chave errada) a resposta é `AccessDenied`. Nos apps, configure endpoint `http://infra_seaweedfs:8333` (dentro da `shared_net`), access key, secret key e *path-style* ligado. Para trocar a chave, edite o `.env` e recrie o container como acima.

### Uma chave por app

A chave do `.env` é admin (acessa tudo). Para cada app, crie uma chave própria restrita ao bucket dele, rodando na pasta da infra:

```bash
bash s3-add-app.sh loja1 loja1-media     # <app> [bucket]; bucket padrão = nome do app
# Windows: .\s3-add-app.ps1 -App loja1 -Bucket loja1-media
```

O script cria o bucket, registra o app com permissão `Read, Write, List, Tagging` **só nesse bucket** e imprime `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY` e `S3_SECRET_KEY` (uma vez só; guarde no `.env` do app). Vale na hora, sem reiniciar. Rodar de novo para o mesmo app **rotaciona** as chaves. As identidades ficam no filer do SeaweedFS (dentro de `data/seaweedfs`), então entram no backup dessa pasta.

Use a chave admin só para administração; os apps usam a chave do próprio bucket.

## Backup e restauração

Os dados ficam em `./data/*`. Backup consistente do Postgres:

```bash
docker exec infra_postgres pg_dumpall -U postgres | gzip > backup-$(date +%F).sql.gz
```

Restaurar:

```bash
gunzip -c backup-AAAA-MM-DD.sql.gz | docker exec -i infra_postgres psql -U postgres
```

### Atualizar a versão major do Postgres (dump e restore)

Trocar só a imagem (ex.: 16 → 18) **não funciona** com dados já existentes: o Postgres não sobe com o diretório de dados de outra major. Migre com dump e restore:

```bash
cd /opt/infra
mkdir -p data/backup-pg
# 1. dump completo (todos os bancos e usuários) com o Postgres antigo ainda no ar
docker exec infra_postgres pg_dumpall -U postgres --quote-all-identifiers > data/backup-pg/dumpall.sql

# 2. parar, guardar os dados antigos como backup e criar a pasta vazia
docker compose -f docker-compose.infra.yml stop keycloak postgres
mv data/postgres data/backup-pg/postgres-data && mkdir data/postgres

# 3. trocar a imagem no compose (postgres:18-alpine) e subir o Postgres novo
docker compose -f docker-compose.infra.yml up -d postgres

# 4. restaurar (o aviso 'role "postgres" already exists' é esperado)
docker exec -i infra_postgres psql -U postgres -d postgres < data/backup-pg/dumpall.sql

# 5. subir o restante
docker compose -f docker-compose.infra.yml up -d
```

A partir do Postgres 18, o volume é montado em `/var/lib/postgresql` (e não `/var/lib/postgresql/data`). Confirme os bancos com `docker exec infra_postgres psql -U postgres -c '\l'` e só apague `data/backup-pg/postgres-data` depois de validar os apps.

## Solução de problemas

| Sintoma                                   | Causa provável / solução                                              |
|-------------------------------------------|-----------------------------------------------------------------------|
| Script recusa rodar                       | Está dentro do checkout do repo; use uma pasta vazia (`/opt/infra`)   |
| `port is already allocated`               | Porta em uso; reexecute com `--db-port=`, `--valkey-port=` ou `--s3-port=` |
| Postgres reinicia com erro de permissão   | Rode o script de novo (ele corrige o dono de `data/postgres`)         |
| App não alcança `infra_postgres`          | O container do app precisa estar na rede `shared_net`                 |

## Mailserver (SMTP)

[docker-mailserver](https://docker-mailserver.github.io/docker-mailserver/latest/examples/tutorials/basic-installation/) só para **envio autenticado** (portas 25, 465 e 587): IMAP, POP3, ClamAV, SpamAssassin, Rspamd, Amavis, Fail2ban e Postgrey estão desligados. Está só no `docker-compose.infra.yml` (o `install-infra.sh` não o sobe). Dados e contas em `./data/mailserver`.

1. DNS (Cloudflare, **sem proxy**/nuvem cinza) e reverso no painel da VPS:

| Tipo | Nome | Valor |
|------|------|-------|
| A    | `mail` | IP da VPS |
| MX   | `@` | `mail.<domínio>` (prioridade 10) |
| TXT  | `@` | `v=spf1 mx -all` |
| TXT  | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:postmaster@<domínio>` |
| TXT  | `mail._domainkey` | conteúdo de `data/mailserver/config/opendkim/keys/<domínio>/mail.txt` (passo 3) |
| PTR  | IP da VPS | `mail.<domínio>` |

2. Certificado (certbot do host, plugin nginx) e `.env` com `MAIL_HOSTNAME=mail.<domínio>`:

```bash
certbot certonly --nginx -d mail.<domínio>
docker compose --env-file .env -f docker-compose.infra.yml up -d mailserver
```

3. Em até 2 minutos crie a primeira conta (sem conta o container desliga) e a chave DKIM:

```bash
docker exec infra_mailserver setup email add noreply@<domínio> 'SENHA'
docker exec infra_mailserver setup config dkim
docker compose --env-file .env -f docker-compose.infra.yml restart mailserver
```

Apps enviam por `mail.<domínio>:587` (STARTTLS) ou `:465` (TLS) com usuário e senha da conta; só podem usar o próprio endereço como remetente (`SPOOF_PROTECTION`). O certbot renova o certificado; depois da renovação reinicie o `infra_mailserver`.
