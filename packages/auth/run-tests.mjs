import { build } from "esbuild";
import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";

const outFile = ".tmp-auth-test-bundle.mjs";

try {
  await build({
    entryPoints: ["src/auth.test.mjs"],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: outFile,
  });

  const result = spawnSync(process.execPath, ["--test", outFile], {
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(outFile, { force: true });
}
