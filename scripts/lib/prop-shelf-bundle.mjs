import { gzipSync } from "node:zlib";

const auditedEntries = ["index.html", "free-assets/index.html", "free-assets/props/index.html"];
const hasThree = id => /\/node_modules\/three\//.test(id);

export function auditPropShelfBundle(bundle) {
  const chunks = Object.values(bundle).filter(chunk => chunk.type === "chunk");
  const byFile = new Map(chunks.map(chunk => [chunk.fileName, chunk]));
  const viewer = chunks.find(chunk => Object.keys(chunk.modules).some(id => id.endsWith("/src/lib/assets/prop-orbit.ts")));
  if (!viewer) throw Error("The lazy prop orbit chunk is missing.");
  const reports = [];
  for (const entry of auditedEntries) {
    const root = chunks.find(chunk => chunk.isEntry && auditedEntries.findLast(path => chunk.facadeModuleId?.endsWith("/" + path)) === entry
      && (entry !== "index.html" || chunk.name === "main"));
    if (!root) throw Error(`Missing prop shelf entry: ${entry}`);
    const visited = new Set();
    const pending = [root];
    let lazyViewer = false;
    while (pending.length) {
      const chunk = pending.pop();
      if (visited.has(chunk)) continue;
      visited.add(chunk);
      if (chunk === viewer || Object.keys(chunk.modules).some(hasThree)) {
        throw Error(`${entry} statically imports 3D code from ${chunk.fileName}.`);
      }
      lazyViewer ||= chunk.dynamicImports.includes(viewer.fileName);
      for (const path of chunk.imports) if (byFile.has(path)) pending.push(byFile.get(path));
    }
    if (!lazyViewer) throw Error(`${entry} has no dynamic import for ${viewer.fileName}.`);
    const gzip = [...visited].reduce((bytes, chunk) => bytes + gzipSync(chunk.code).length, 0);
    reports.push(`${entry}: ${visited.size} static JS chunks, ${(gzip / 1000).toFixed(1)} kB gzip, no Three.js`);
  }
  return reports;
}

export const propShelfBundle = {
  name: "prop-shelf-bundle",
  generateBundle(_options, bundle) {
    for (const report of auditPropShelfBundle(bundle)) console.log(`prop shelf: ${report}`);
  },
};
