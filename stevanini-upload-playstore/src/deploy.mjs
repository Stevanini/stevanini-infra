import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { uploadBundle } from "./upload.mjs";

const TRACK_MAP = { preview: "internal", production: "production", internal: "internal", beta: "beta" };

export const resolveTrack = (name = "internal") => TRACK_MAP[name] ?? name;

export function findLatestAab(dir, name) {
  if (!existsSync(dir)) return null;
  const [latest] = readdirSync(dir)
    .filter((n) => n.endsWith(`-${name}.aab`))
    .map((n) => join(dir, n))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return latest ?? null;
}

export async function deploy(cfg, track, notes) {
  const aab = findLatestAab(cfg.outputs, cfg.name);
  if (!aab) throw new Error(`Nenhum .aab de "${cfg.name}" em ${cfg.outputs}`);
  if (!existsSync(cfg.serviceKey)) throw new Error(`Chave do Google não encontrada: ${cfg.serviceKey}`);
  await uploadBundle({ packageName: cfg.packageName, keyFile: cfg.serviceKey, aabPath: aab, track: resolveTrack(track), notes });
}
