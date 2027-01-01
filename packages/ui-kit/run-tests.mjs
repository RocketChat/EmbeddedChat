import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { rollup } from "rollup";
import resolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";

const outFile = ".tmp-ui-kit-test-bundle.mjs";

try {
  const bundle = await rollup({
    input: "src/utils/utils.test.mjs",
    external: [/^node:/],
    plugins: [
      resolve({ extensions: [".mjs", ".js", ".json"] }),
      commonjs(),
    ],
  });
  await bundle.write({ file: outFile, format: "esm" });
  await bundle.close();

  const res = spawnSync(process.execPath, ["--test", outFile], {
    stdio: "inherit",
  });
  process.exitCode = res.status ?? 1;
} finally {
  fs.rmSync(outFile, { force: true });
}
