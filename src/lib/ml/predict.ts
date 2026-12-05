// Server-side Random Forest inference over trees exported by ml/train.py.
// Mirrors sklearn's DecisionTreeRegressor traversal: go left when x[f] <= threshold.
import model from "./model.json";

type Tree = { l: number[]; r: number[]; f: number[]; t: number[]; v: number[] };
type Meta = {
  version: string;
  features: string[];
  services: string[];
  supported_ranges: Record<string, [number, number]>;
  metrics: { validation: Metrics; test: Metrics };
  data_note: string;
  trained_rows: number;
  intervals: { method: string; nominal: number; coverage_test: number; buckets: { max: number | null; lo: number; hi: number; n: number }[] };
};
export type Metrics = { mae: number; rmse: number; r2: number; n: number };

const trees = (model as unknown as { trees: Tree[] }).trees;
export const modelMeta = (model as unknown as { meta: Meta }).meta;

export const SERVICE_KEYS = ["documents", "municipal", "utility"] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export type PredictInput = {
  hour: number; // decimal hour, local centre time
  dayOfWeek: number; // 0 = Monday
  service: ServiceKey;
  queueLength: number;
  activeCounters: number;
  avgServiceMin: number;
};

export type Prediction =
  | { available: true; minutes: number; low: number; high: number; supported: boolean; warnings: string[]; modelVersion: string }
  | { available: false; reason: string; modelVersion: string };

function predictTree(t: Tree, x: number[]): number {
  let n = 0;
  while (t.l[n] !== -1) n = x[t.f[n]] <= t.t[n] ? t.l[n] : t.r[n];
  return t.v[n];
}

export function rawPredict(x: number[]): number {
  let s = 0;
  for (const t of trees) s += predictTree(t, x);
  return s / trees.length;
}

export function toFeatures(i: PredictInput): number[] {
  return [
    i.hour,
    i.dayOfWeek,
    i.service === "documents" ? 1 : 0,
    i.service === "municipal" ? 1 : 0,
    i.service === "utility" ? 1 : 0,
    i.queueLength,
    i.activeCounters,
    i.avgServiceMin,
  ];
}

export function predictWait(i: PredictInput): Prediction {
  if (i.activeCounters <= 0) {
    return { available: false, reason: "No counters are open for this service right now.", modelVersion: modelMeta.version };
  }
  const r = modelMeta.supported_ranges;
  const warnings: string[] = [];
  const check = (name: string, v: number, label: string) => {
    const [lo, hi] = r[name];
    if (v < lo || v > hi) warnings.push(`${label} ${v} is outside the trained range (${lo}–${hi}).`);
  };
  check("queue_length", i.queueLength, "Queue length");
  check("active_counters", i.activeCounters, "Active counters");
  check("avg_service_min", i.avgServiceMin, "Average service time");
  if (i.hour < r.hour[0] || i.hour > r.hour[1]) warnings.push("Time is outside service hours (9:00–17:00) used in training.");

  const minutes = Math.max(0, rawPredict(toFeatures(i)));
  const [low, high] = predictionRange(minutes);
  return {
    available: true,
    minutes: Math.round(minutes * 10) / 10,
    low,
    high,
    supported: warnings.length === 0,
    warnings,
    modelVersion: modelMeta.version,
  };
}

/**
 * ~80% range around a prediction, from the 10th–90th percentile of validation residuals
 * (actual − predicted) in the same predicted-wait bucket. Measured coverage on the test split
 * is stored in modelMeta.intervals.coverage_test. An estimate, not a guarantee.
 */
export function predictionRange(minutes: number): [number, number] {
  const b = modelMeta.intervals.buckets.find((x) => x.max === null || minutes < x.max)!;
  const low = Math.max(0, Math.floor(minutes + b.lo));
  const high = Math.max(low + 1, Math.ceil(minutes + b.hi));
  return [low, high];
}
