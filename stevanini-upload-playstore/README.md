# stevanini-upload-playstore

Build local e upload para a Google Play de **qualquer app Expo/React Native**, sem EAS. Um só código; cada projeto só entrega o que é dele (segredos e configuração).

```
node <caminho>/stevanini-upload-playstore/cli.mjs <build|deploy|submit> [--track internal|beta|production] [--project <pasta>]
```

| Comando  | O que faz |
|----------|-----------|
| `build`  | Pergunta a versão, define o `versionCode` como o maior já aceito pela Google Play + 1 (só avança quando um envio deu certo; sem chave ou rede, usa o atual + 1), roda `expo prebuild`, compila o `.aab` assinado com Gradle e guarda em `outputs/` (mantém os 3 últimos). |
| `deploy` | Envia o `.aab` mais recente para a Google Play pela API oficial. Padrão: faixa `internal` (`preview` = `internal`). |
| `submit` | `build` e, se der certo, `deploy`. |

Rode dentro da pasta do app ou passe `--project`.

## O que cada projeto fornece

Por padrão tudo fica em `local-builds/` **dentro do projeto** (nunca versionar):

| Arquivo | Conteúdo |
|---|---|
| `local-builds/keystore.jks` | Keystore de upload do app |
| `local-builds/credentials.md` | `Android upload keystore password: …`, `Android key alias: …`, `Android key password: …` (uma por linha) |
| `local-builds/google-service-key.json` | Chave da conta de serviço com acesso à Google Play Android Developer API |

`package` (applicationId) e `name` (usado no nome do `.aab`) vêm do `app.json` (`expo.android.package`, `expo.slug`).

### `playstore.config.json` (opcional, na raiz do projeto)

Só para fugir da convenção. Caminhos relativos ao projeto (ou absolutos, p. ex. para guardar os segredos fora do repositório):

```json
{
  "package": "br.com.exemplo.app",
  "name": "exemplo",
  "keystore": "local-builds/keystore.jks",
  "credentials": "local-builds/credentials.md",
  "serviceKey": "local-builds/google-service-key.json",
  "outputs": "local-builds/outputs",
  "architectures": "armeabi-v7a,arm64-v8a",
  "keep": 3
}
```

## Instalação

```
cd stevanini-infra/stevanini-upload-playstore && npm install
```

No `package.json` do app:

```json
"local:build": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs build",
"local:deploy:preview": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs deploy --track internal",
"local:deploy:beta": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs deploy --track beta",
"local:deploy:production": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs deploy --track production",
"local:submit:beta": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs submit --track beta",
"local:submit:preview": "node ../../stevanini-infra/stevanini-upload-playstore/cli.mjs submit --track internal"
```

## Pré-requisitos

Node 20+, JDK (Gradle e keytool), Android SDK (`ANDROID_HOME`, senão `~/Android/Sdk`), e o app já cadastrado na Play Console (o primeiro `.aab` de um app novo precisa ser enviado à mão uma vez).

## Segurança

O `.aab` é assinado por variáveis de ambiente (`UPLOAD_*`) lidas do `credentials.md`; nada de senha vai para o `build.gradle`. A chave de serviço e a keystore ficam só no projeto: não copie para este repositório.
