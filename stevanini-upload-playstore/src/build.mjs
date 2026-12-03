import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { readJson } from "./config.mjs";
import { resolveSdkPath, syncLocalProperties } from "./sdk.mjs";
import { fetchMaxVersionCode } from "./upload.mjs";

const IS_WINDOWS = process.platform === "win32";
const GRADLEW = IS_WINDOWS ? ".\\gradlew.bat" : "./gradlew";
const TOTAL_STEPS = 3;
const KEYSTORE_FILE = "keystore.jks";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

function run(command, args, options = {}) {
  return IS_WINDOWS ? spawnSync([command, ...args].join(" "), { ...options, shell: true }) : spawnSync(command, args, options);
}

function showStep(step, label) {
  const filled = Math.round((step / TOTAL_STEPS) * 40);
  console.log(`\n  ${"█".repeat(filled)}${"░".repeat(40 - filled)}\n  ${label}`);
}

async function askVersion(current) {
  if (!process.stdin.isTTY) return current;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question("  Nova versao     [Enter = manter]: ");
  prompt.close();
  return answer.trim() || current;
}

/**
 * versionCode = maior já aceito pela Play + 1: só avança quando um envio deu certo (inclusive envio manual
 * pelo Console). Sem estado local, que ficava errado em clone novo ou após rejeição. Sem chave/rede: atual + 1.
 */
async function resolveVersionCode(cfg, current) {
  try {
    if (!existsSync(cfg.serviceKey)) throw new Error("chave do Google ausente");
    const playMax = await fetchMaxVersionCode({ packageName: cfg.packageName, keyFile: cfg.serviceKey });
    console.log(`  versionCode:    ${playMax + 1} (maior na Play: ${playMax})`);
    return playMax + 1;
  } catch (error) {
    console.warn(`  versionCode:    ${current + 1} (Play inacessivel: ${error.message} - usando atual + 1)`);
    return current + 1;
  }
}

export const readCredential = (text, label) => text.match(new RegExp(`${label}:\\s*(.+)`))?.[1]?.trim() ?? "";

function stopGradle(cfg) {
  if (IS_WINDOWS) return void run("taskkill", ["/F", "/IM", "java.exe", "/T"], { stdio: "ignore" });
  const gradlew = join(cfg.android, "gradlew");
  if (!existsSync(gradlew)) return;
  chmodSync(gradlew, 0o755);
  run(GRADLEW, ["--stop"], { cwd: cfg.android, stdio: "ignore" });
}

function computePrebuildHash(cfg) {
  const { version, android, ...expoConfig } = readJson(cfg.appJsonPath).expo;
  const { versionCode, ...androidConfig } = android ?? {};
  const lock = join(cfg.project, "package-lock.json");
  void version; void versionCode;
  return createHash("sha256")
    .update(JSON.stringify({ expoConfig, androidConfig }))
    .update(existsSync(lock) ? readFileSync(lock) : "")
    .digest("hex");
}

function prebuild(cfg) {
  const hash = computePrebuildHash(cfg);
  const clean = !existsSync(join(cfg.android, "gradlew")) || !existsSync(cfg.prebuildHash) || readJson(cfg.prebuildHash).hash !== hash;
  console.log(clean ? "  Config nativa mudou: prebuild --clean" : "  Config nativa igual: prebuild incremental");
  const result = run("npx", ["expo", "prebuild", ...(clean ? ["--clean"] : [])], {
    cwd: cfg.project,
    env: { ...process.env, CI: "1", EXPO_NO_GIT_STATUS: "1" },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) fail(`Erro no prebuild.\n${result.stdout ?? ""}${result.stderr ?? ""}`);
  mkdirSync(dirname(cfg.prebuildHash), { recursive: true });
  writeFileSync(cfg.prebuildHash, JSON.stringify({ hash }));
}

function patchReleaseSigning(cfg) {
  const gradlePath = join(cfg.android, "app", "build.gradle");
  const original = readFileSync(gradlePath, "utf8");
  if (original.includes("signingConfigs.release")) return;
  const releaseConfig = `signingConfigs {
        release {
            storeFile file(System.getenv('UPLOAD_STORE_FILE'))
            storePassword System.getenv('UPLOAD_STORE_PASSWORD')
            keyAlias System.getenv('UPLOAD_KEY_ALIAS')
            keyPassword System.getenv('UPLOAD_KEY_PASSWORD')
        }
`;
  const patched = original
    .replace("signingConfigs {\n", releaseConfig)
    .replace(/(release \{[^}]*?)signingConfig signingConfigs\.debug/, "$1signingConfig signingConfigs.release");
  if (!patched.includes("signingConfigs.release")) fail("Nao foi possivel configurar a assinatura release.");
  writeFileSync(gradlePath, patched);
}

function compile(cfg, credentials) {
  if (!IS_WINDOWS) chmodSync(join(cfg.android, "gradlew"), 0o755);
  const jvm = `-Dorg.gradle.jvmargs=${cfg.gradleJvmArgs}`;
  const result = run(
    GRADLEW,
    ["bundleRelease", "--quiet", "--build-cache", `-PreactNativeArchitectures=${cfg.architectures}`, IS_WINDOWS ? `"${jvm}"` : jvm],
    {
      cwd: cfg.android,
      stdio: "inherit",
      env: {
        ...process.env,
        ANDROID_HOME: resolveSdkPath(),
        UPLOAD_STORE_FILE: join(cfg.android, "app", KEYSTORE_FILE),
        UPLOAD_STORE_PASSWORD: credentials.storePassword,
        UPLOAD_KEY_ALIAS: credentials.keyAlias,
        UPLOAD_KEY_PASSWORD: credentials.keyPassword,
      },
    },
  );
  if (result.status !== 0) fail("Erro na compilacao.");
}

function publishToOutputs(cfg) {
  const aab = join(cfg.android, "app", "build", "outputs", "bundle", "release", "app-release.aab");
  if (!existsSync(aab)) fail("AAB nao encontrado.");
  mkdirSync(cfg.outputs, { recursive: true });
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const fileName = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}-${pad(d.getMinutes())}-${cfg.name}.aab`;
  copyFileSync(aab, join(cfg.outputs, fileName));
  readdirSync(cfg.outputs)
    .filter((n) => n.endsWith(`-${cfg.name}.aab`))
    .map((n) => join(cfg.outputs, n))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    .slice(cfg.keep)
    .forEach((p) => rmSync(p, { force: true }));
  return fileName;
}

export async function build(cfg) {
  if (!existsSync(cfg.keystore)) fail(`Keystore nao encontrado: ${cfg.keystore}`);
  if (!existsSync(cfg.credentials)) fail(`Credenciais nao encontradas: ${cfg.credentials}`);
  if (!existsSync(resolveSdkPath())) fail(`Android SDK nao encontrado: ${resolveSdkPath()}`);

  const appJson = readJson(cfg.appJsonPath);
  appJson.expo.android ??= {};
  const { version } = appJson.expo;
  const code = appJson.expo.android.versionCode ?? 0;
  console.log(`\n  ${cfg.packageName}\n  Versao atual:   ${version}   (versionCode: ${code})`);
  appJson.expo.version = await askVersion(version);
  appJson.expo.android.versionCode = await resolveVersionCode(cfg, code);
  writeFileSync(cfg.appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);

  const text = readFileSync(cfg.credentials, "utf8");
  const credentials = {
    storePassword: readCredential(text, "Android upload keystore password"),
    keyAlias: readCredential(text, "Android key alias"),
    keyPassword: readCredential(text, "Android key password"),
  };

  showStep(1, "Preparando projeto...");
  stopGradle(cfg);
  prebuild(cfg);
  mkdirSync(join(cfg.android, "app"), { recursive: true });
  copyFileSync(cfg.keystore, join(cfg.android, "app", KEYSTORE_FILE));
  patchReleaseSigning(cfg);
  syncLocalProperties(cfg.android);

  showStep(2, "Compilando AAB...");
  compile(cfg, credentials);
  showStep(3, `Build pronto (${publishToOutputs(cfg)}).`);
}
