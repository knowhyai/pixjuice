import { gzipSync } from "node:zlib";

export const treeBundle = {
  name: "tree-generator-bundle",
  generateBundle(_options, bundle) {
    const chunks = new Map(Object.values(bundle).filter(file => file.type === "chunk").map(file => [file.fileName, file]));
    const entries = [...chunks.values()].filter(chunk => chunk.isEntry);
    const treeRoute = entries.find(chunk => chunk.facadeModuleId?.endsWith("/tree-generator/index.html"));
    const home = entries.find(chunk => chunk.name === "main");
    if (!treeRoute || !home) this.error("Expected tree generator and home Vite entries.");

    const reachable = (entry, includeDynamic) => {
      const seen = new Set();
      const visit = name => {
        const chunk = chunks.get(name);
        if (!chunk || seen.has(chunk)) return;
        seen.add(chunk);
        for (const dependency of chunk.imports) visit(dependency);
        if (includeDynamic) for (const dependency of chunk.dynamicImports) visit(dependency);
      };
      visit(entry.fileName);
      return seen;
    };
    const hasTreeRenderer = chunk => Object.keys(chunk.modules).some(id =>
      /\/node_modules\/(?:@casmo\/tree\.js\/|three\/build\/three\.webgpu\.js$)/.test(id));
    const elsewhere = new Set();
    for (const entry of entries) {
      if (entry === treeRoute) continue;
      for (const chunk of reachable(entry, true)) {
        if (hasTreeRenderer(chunk)) this.error(`${entry.name} reaches tree-only module chunk ${chunk.fileName}`);
        elsewhere.add(chunk);
      }
    }
    const sizes = chunks => {
      let raw = 0, gzip = 0;
      for (const { code } of chunks) {
        raw += Buffer.byteLength(code);
        gzip += gzipSync(code).length;
      }
      return `${(raw / 1000).toFixed(1)} kB raw / ${(gzip / 1000).toFixed(1)} kB gzip`;
    };
    const initial = [...reachable(treeRoute, false)].filter(chunk => !elsewhere.has(chunk));
    const all = [...reachable(treeRoute, true)].filter(chunk => !elsewhere.has(chunk));
    console.log(`tree-generator: ${initial.length} route-only initial chunks, ${sizes(initial)}; ${all.length} including lazy presets, ${sizes(all)}.`);
    console.log(`tree-generator: ${entries.length - 1} other entry graphs contain zero Tree.js/WebGPU renderer chunks; home initial JS ${sizes(reachable(home, false))}.`);
  },
};
