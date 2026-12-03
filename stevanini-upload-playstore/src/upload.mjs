import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";
import { google } from "googleapis";

const publisherFor = (keyFile) =>
  google.androidpublisher({
    version: "v3",
    auth: new google.auth.GoogleAuth({ keyFile, scopes: ["https://www.googleapis.com/auth/androidpublisher"] }),
  });

/** Maior versionCode entre bundles enviados e releases dos tracks (0 se nada). */
export function maxVersionCode(bundlesRes, tracksRes) {
  const codes = [
    ...(bundlesRes.bundles ?? []).map((b) => b.versionCode),
    ...(tracksRes.tracks ?? []).flatMap((t) => (t.releases ?? []).flatMap((r) => r.versionCodes ?? [])),
  ].map(Number);
  return Math.max(0, ...codes);
}

/** Lê da Play o maior versionCode já aceito, num edit só de leitura que é descartado. */
export async function fetchMaxVersionCode({ packageName, keyFile }) {
  const publisher = publisherFor(keyFile);
  const { data: edit } = await publisher.edits.insert({ packageName });
  try {
    const [bundles, tracks] = await Promise.all([
      publisher.edits.bundles.list({ editId: edit.id, packageName }),
      publisher.edits.tracks.list({ editId: edit.id, packageName }),
    ]);
    return maxVersionCode(bundles.data, tracks.data);
  } finally {
    await publisher.edits.delete({ editId: edit.id, packageName }).catch(() => {});
  }
}

/** Envia o .aab pela Google Play Developer API e publica na faixa (track) indicada. */
export async function uploadBundle({ packageName, keyFile, aabPath, track = "internal", notes }) {
  const publisher = publisherFor(keyFile);
  try {
    const { data: edit } = await publisher.edits.insert({ packageName });
    const size = statSync(aabPath).size;
    process.stdout.write(`\nEnviando ${basename(aabPath)} (${(size / 1024 / 1024).toFixed(2)} MB) para ${track.toUpperCase()}...\n`);
    let last = -1;
    const res = await publisher.edits.bundles.upload(
      { editId: edit.id, packageName, media: { mimeType: "application/octet-stream", body: createReadStream(aabPath) } },
      {
        onUploadProgress: (evt) => {
          const percent = Math.floor((evt.bytesRead / size) * 100);
          if (percent === last) return;
          last = percent;
          const filled = Math.floor(percent / 2);
          process.stdout.write(`\r  [${"█".repeat(filled)}${"░".repeat(50 - filled)}] ${percent}%`);
        },
      },
    );
    process.stdout.write(`\r  ${"█".repeat(50)} 100%\n`);
    const versionCode = res.data.versionCode;
    await publisher.edits.tracks.update({
      editId: edit.id,
      packageName,
      track,
      requestBody: { releases: [{ versionCodes: [String(versionCode)], status: "completed", ...(notes && { releaseNotes: [{ language: "pt-BR", text: notes.slice(0, 500) }] }) }] },
    });
    await publisher.edits.commit({ editId: edit.id, packageName });
    console.log(`\n✅ Publicado! Version Code: ${versionCode}\n`);
  } catch (error) {
    throw new Error(error?.response?.data?.error?.message || error.message);
  }
}
