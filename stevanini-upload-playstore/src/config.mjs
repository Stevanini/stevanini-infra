import { existsSync, readFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";

export const CONFIG_FILE = "playstore.config.json";

const DEFAULTS = {
  keystore: "local-builds/keystore.jks",
  credentials: "local-builds/credentials.md",
  serviceKey: "local-builds/google-service-key.json",
  outputs: "local-builds/outputs",
  prebuildHash: "local-builds/prebuild-hash.json",
  architectures: "armeabi-v7a,arm64-v8a",
  gradleJvmArgs: "-Xmx8g -XX:MaxMetaspaceSize=512m",
  keep: 3,
};

export const readJson = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, ""));

/**
 * Lê `playstore.config.json` do projeto (opcional: sem ele vale a convenção `local-builds/`) e resolve os caminhos.
 * `package` e `name` vêm do `app.json` quando não informados. Segredos (keystore, senhas, chave do Google) ficam sempre no projeto.
 */
export function loadConfig(projectArg = process.cwd()) {
  const project = resolve(projectArg);
  const file = join(project, CONFIG_FILE);
  const user = existsSync(file) ? readJson(file) : {};
  const cfg = { ...DEFAULTS, ...user };
  const appJsonPath = join(project, "app.json");
  if (!existsSync(appJsonPath)) throw new Error(`app.json não encontrado em ${project}`);
  const expo = readJson(appJsonPath).expo;
  const abs = (p) => (isAbsolute(p) ? p : join(project, p));
  const packageName = cfg.package ?? expo.android?.package;
  if (!packageName) throw new Error("Defina `package` no playstore.config.json ou expo.android.package no app.json");
  return {
    project,
    android: join(project, "android"),
    appJsonPath,
    packageName,
    name: (cfg.name ?? expo.slug ?? basename(project)).replace(/[^a-zA-Z0-9_-]/g, "-"),
    architectures: cfg.architectures,
    gradleJvmArgs: cfg.gradleJvmArgs,
    keep: cfg.keep,
    keystore: abs(cfg.keystore),
    credentials: abs(cfg.credentials),
    serviceKey: abs(cfg.serviceKey),
    outputs: abs(cfg.outputs),
    prebuildHash: abs(cfg.prebuildHash),
  };
}
