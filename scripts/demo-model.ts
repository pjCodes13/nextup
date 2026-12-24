// Precomputes landing-page demo numbers from the trained model (no database, no user data).
// Run: npx tsx scripts/demo-model.ts
import { writeFileSync } from "node:fs";
import { predictWait, type ServiceKey } from "../src/lib/ml/predict";

const AVG: Record<ServiceKey, number> = { documents: 12, municipal: 8, utility: 6 };
const run = (service: ServiceKey, hour: number, queueLength: number, activeCounters: number) => {
  const p = predictWait({ hour, dayOfWeek: 1, service, queueLength, activeCounters, avgServiceMin: AVG[service] });
  return p.available ? Math.max(1, Math.round(p.minutes)) : 0;
};
// same demand shape as projectedQueue() in src/lib/server/queue.ts, Monday, 3 counters
const queueAt = (hour: number, avg: number) => {
  const lam = (0.25 + Math.exp(-((hour - 10.5) ** 2) / 1.2) + 0.8 * Math.exp(-((hour - 15) ** 2) / 1.5)) * 1.35;
  return Math.min(60, Math.round(lam * 9 * (avg / 9) * Math.pow(2.5 / 3, 0.6)));
};
const waits = [1, 2, 3, 4].map((c) => Array.from({ length: 16 }, (_, q) => run("municipal", 11, q, c)));
const day = Object.fromEntries(
  (Object.keys(AVG) as ServiceKey[]).map((s) => [
    s,
    Array.from({ length: 16 }, (_, i) => {
      const hour = 9 + i / 2;
      const queue = queueAt(hour, AVG[s]);
      return { hour, queue, wait: run(s, hour, queue, 3) };
    }),
  ]),
);
writeFileSync("src/lib/ml/demo.json", JSON.stringify({ waits, day }));
console.log(JSON.stringify(day.municipal.map((d) => [d.hour, d.queue, d.wait])));
