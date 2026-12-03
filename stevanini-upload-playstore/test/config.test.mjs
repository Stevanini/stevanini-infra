import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readCredential } from "../src/build.mjs";
import { loadConfig } from "../src/config.mjs";
import { findLatestAab, resolveTrack } from "../src/deploy.mjs";
import { maxVersionCode } from "../src/upload.mjs";

const project = (expo, config) => {
  const dir = mkdtempSync(join(tmpdir(), "psu-"));
  writeFileSync(join(dir, "app.json"), JSON.stringify({ expo }));
  if (config) writeFileSync(join(dir, "playstore.config.json"), JSON.stringify(config));
  return dir;
};

test("usa app.json e a convenção local-builds/ sem config", () => {
  const dir = project({ slug: "meu-app", android: { package: "br.com.x" } });
  const cfg = loadConfig(dir);
  assert.equal(cfg.packageName, "br.com.x");
  assert.equal(cfg.name, "meu-app");
  assert.equal(cfg.keystore, join(dir, "local-builds/keystore.jks"));
});

test("playstore.config.json sobrescreve e aceita caminho absoluto", () => {
  const dir = project({ slug: "a", android: { package: "br.com.x" } }, { package: "br.com.y", name: "z", serviceKey: "/seg/key.json" });
  const cfg = loadConfig(dir);
  assert.deepEqual([cfg.packageName, cfg.name, cfg.serviceKey], ["br.com.y", "z", "/seg/key.json"]);
});

test("sem package falha com mensagem clara", () => {
  assert.throws(() => loadConfig(project({ slug: "a" })), /package/);
});

test("track preview vira internal; outros passam direto", () => {
  assert.equal(resolveTrack("preview"), "internal");
  assert.equal(resolveTrack(), "internal");
  assert.equal(resolveTrack("alpha"), "alpha");
});

test("findLatestAab só considera .aab do app", () => {
  const dir = mkdtempSync(join(tmpdir(), "psu-out-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "2026-01-01-00-00-a.aab"), "x");
  assert.equal(findLatestAab(dir, "b"), null);
  assert.match(findLatestAab(dir, "a"), /-a\.aab$/);
});

test("lê credenciais do credentials.md", () => {
  assert.equal(readCredential("Android key alias: meu-alias\n", "Android key alias"), "meu-alias");
});

test("maxVersionCode pega o maior entre bundles e tracks", () => {
  assert.equal(maxVersionCode({}, {}), 0);
  assert.equal(maxVersionCode({ bundles: [{ versionCode: 3 }, { versionCode: 5 }] }, { tracks: [{ releases: [{ versionCodes: ["4"] }] }] }), 5);
  assert.equal(maxVersionCode({ bundles: [] }, { tracks: [{ releases: [{ versionCodes: ["7"] }, {}] }, { track: "beta" }] }), 7);
});
