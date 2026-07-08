import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureFile = path.resolve(rootDir, "fixtures/golden-house.ifc");

function collectWasmFiles(baseDir: string): Array<{ source: string; fileName: string }> {
  if (!existsSync(baseDir)) return [];

  const files: Array<{ source: string; fileName: string }> = [];
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const fullPath = path.join(dir, entry);
      const stat = statSync(fullPath);

      if (stat.isDirectory()) {
        visit(fullPath);
        continue;
      }

      if (entry.endsWith(".wasm")) {
        files.push({ source: fullPath, fileName: entry });
      }
    }
  };

  visit(baseDir);
  return files;
}

function webIfcWasmFiles() {
  const packageDir = path.resolve(rootDir, "node_modules/web-ifc");
  const files = collectWasmFiles(packageDir);
  const seen = new Set<string>();

  return files.filter((file) => {
    if (seen.has(file.fileName)) return false;
    seen.add(file.fileName);
    return true;
  });
}

function localIfcAssetsPlugin(): Plugin {
  let wasmFiles: Array<{ source: string; fileName: string }> = [];

  return {
    name: "local-ifc-assets",
    buildStart() {
      wasmFiles = webIfcWasmFiles();
      if (!existsSync(fixtureFile)) {
        this.error("Missing fixtures/golden-house.ifc");
      }
      if (wasmFiles.length === 0) {
        this.warn("No web-ifc WASM files found under node_modules/web-ifc.");
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = decodeURIComponent(request.url?.split("?")[0] ?? "");

        if (url === "/fixtures/golden-house.ifc") {
          response.setHeader("Content-Type", "application/octet-stream");
          response.end(readFileSync(fixtureFile));
          return;
        }

        if (url.startsWith("/wasm/")) {
          const fileName = path.basename(url);
          const wasmFile = webIfcWasmFiles().find((file) => file.fileName === fileName);

          if (wasmFile) {
            response.setHeader("Content-Type", "application/wasm");
            response.end(readFileSync(wasmFile.source));
            return;
          }
        }

        next();
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "fixtures/golden-house.ifc",
        source: readFileSync(fixtureFile),
      });

      for (const wasmFile of wasmFiles) {
        this.emitFile({
          type: "asset",
          fileName: `wasm/${wasmFile.fileName}`,
          source: readFileSync(wasmFile.source),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [localIfcAssetsPlugin()],
});

