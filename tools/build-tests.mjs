// Bundles the Quench test module (dev/midi-qol-content-tests/src) into its scripts/main.js
import { build } from "esbuild";
import { rmSync } from "node:fs";
const TESTS = "dev/midi-qol-content-tests";
rmSync(`${TESTS}/scripts`, { recursive: true, force: true });
await build({ bundle: true, format: "esm", target: "es2022", sourcemap: true, logLevel: "warning", entryPoints: [`${TESTS}/src/main.ts`], outfile: `${TESTS}/scripts/main.js` });
console.log(`${TESTS}/scripts/main.js built`);
