// Verifies TypeScript inference matches the original sklearn model.
// Run: npx tsx ml/parity.test.ts
import fx from "./parity_fixtures.json";
import { rawPredict } from "../src/lib/ml/predict";

let maxDiff = 0;
fx.inputs.forEach((x: number[], i: number) => {
  maxDiff = Math.max(maxDiff, Math.abs(rawPredict(x) - fx.expected[i]));
});
console.log(`parity: ${fx.inputs.length} cases, max abs diff = ${maxDiff.toExponential(2)} min`);
if (maxDiff > 1e-4) {
  console.error("FAIL: TS inference diverges from Python model");
  process.exit(1);
}
console.log("PASS");
