import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const output = resolve(root, "dist");
const staticFiles = ["index.html", "styles.css", "app.js", "backend.js", "config.js", "icons.svg", "messages.js"];

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of staticFiles) {
  copyFileSync(resolve(root, file), resolve(output, file));
}

await build({
  entryPoints: [resolve(root, "src/matrix-client.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2022"],
  outfile: resolve(output, "matrix-client.bundle.js"),
  assetNames: "assets/[name]-[hash]",
  loader: { ".wasm": "file" },
  minify: true,
});
