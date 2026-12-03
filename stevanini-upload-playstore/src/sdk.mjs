import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CMAKE_VERSION = "3.31.6";
const PLATFORM_CACHE_DIRS = [".gradle", "build", "app/build", "app/.cxx"];
const toPropertyPath = (path) => path.replaceAll("\\", "/");

export function resolveSdkPath() {
  const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (fromEnv) return fromEnv;
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
  return join(homedir(), "Android", "Sdk");
}

/** Grava `android/local.properties` com o SDK desta máquina; se o SDK mudou (ex.: Windows ↔ Linux), limpa os caches do Gradle. */
export function syncLocalProperties(androidPath) {
  if (!existsSync(androidPath)) return;
  const sdkPath = resolveSdkPath();
  if (!existsSync(sdkPath)) {
    console.error(`Android SDK não encontrado: ${sdkPath}`);
    process.exit(1);
  }
  const file = join(androidPath, "local.properties");
  const sdkDir = toPropertyPath(sdkPath);
  const previous = existsSync(file) ? readFileSync(file, "utf8").match(/^sdk\.dir=(.*)$/m)?.[1]?.trim() : null;
  if (previous && previous !== sdkDir) {
    console.log(`SDK mudou (${previous} -> ${sdkDir}), limpando caches do Gradle...`);
    for (const dir of PLATFORM_CACHE_DIRS) rmSync(join(androidPath, dir), { recursive: true, force: true });
  }
  const lines = [`sdk.dir=${sdkDir}`];
  const cmake = join(sdkPath, "cmake", CMAKE_VERSION);
  if (existsSync(cmake)) lines.push(`cmake.dir=${toPropertyPath(cmake)}`);
  writeFileSync(file, `${lines.join("\n")}\n`);
}
