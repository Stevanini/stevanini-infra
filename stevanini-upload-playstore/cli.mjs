#!/usr/bin/env node
import { build } from "./src/build.mjs";
import { loadConfig } from "./src/config.mjs";
import { deploy } from "./src/deploy.mjs";

const USAGE = `Uso: stevanini-upload-playstore <build|deploy|submit> [--track internal|beta|production] [--notes "texto"] [--project <pasta>]
  build    compila o .aab assinado (expo prebuild + gradle) e guarda em <outputs>
  deploy   envia o .aab mais recente para a Google Play (padrão: track internal)
  submit   build seguido de deploy
Rode dentro da pasta do app (ou use --project). Configuração opcional em playstore.config.json.`;

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const [command] = args;

if (!["build", "deploy", "submit"].includes(command)) {
  console.log(USAGE);
  process.exit(command ? 1 : 0);
}

try {
  const cfg = loadConfig(flag("--project"));
  const track = flag("--track");
  if (command !== "deploy") await build(cfg);
  if (command !== "build") await deploy(cfg, track, flag("--notes"));
} catch (error) {
  console.error(`\n❌ ${error.message}\n`);
  process.exit(1);
}
