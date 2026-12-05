"""
NextUp - waiting-time model training (synthetic data, reproducible).

1. Generates ~8,000 synthetic historical queue observations over 140 days.
2. Labels each with a discrete-event FCFS multi-counter simulation.
3. Trains a RandomForestRegressor with a chronological train/val/test split.
4. Exports trees + preprocessing to JSON for server-side TypeScript inference.
5. Writes parity fixtures so the TS implementation can be checked against Python.

All metrics are evaluated on SIMULATED data only.

Run:  uv run --with numpy --with pandas --with scikit-learn ml/train.py
"""
import json
import heapq
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

SEED = 42
MODEL_VERSION = "rf-v1.2.0"
OUT = Path(__file__).resolve().parent.parent / "src" / "lib" / "ml"
rng = np.random.default_rng(SEED)

SERVICES = ["documents", "municipal", "utility"]
# base mean service minutes and coefficient of variation per service type
SERVICE_PROFILE = {
    "documents": (13.0, 0.55),  # long tail: missing papers, attestation queries
    "municipal": (9.0, 0.40),
    "utility": (6.0, 0.35),
}
FEATURES = [
    "hour",            # decimal hour of day, e.g. 13.5
    "day_of_week",     # 0=Mon .. 6=Sun
    "svc_documents", "svc_municipal", "svc_utility",  # one-hot service type
    "queue_length",    # eligible checked-in citizens ahead
    "active_counters", # open counters eligible for this service
    "avg_service_min", # recent average service duration (minutes)
]


def hourly_demand(hour: float, dow: int) -> float:
    """Relative arrival intensity: morning + post-lunch peaks, Monday surge."""
    morning = np.exp(-((hour - 10.5) ** 2) / 1.2)
    afternoon = 0.8 * np.exp(-((hour - 15.0) ** 2) / 1.5)
    weekday = {0: 1.35, 1: 1.05, 2: 1.0, 3: 1.0, 4: 1.15, 5: 0.8}.get(dow, 0.5)
    return (0.25 + morning + afternoon) * weekday


def slowdown(hour: float, dow: int) -> float:
    """Operational multiplier on service time: lunch handovers, late-day fatigue, Monday backlog."""
    m = 1.0
    if 13.0 <= hour < 14.0:
        m *= 1.25  # lunch rotation: counters partially staffed
    if hour >= 16.0:
        m *= 1.10
    if dow == 0:
        m *= 1.08
    if hour < 9.5:
        m *= 1.06  # counters still opening up
    return m


def simulate_wait(queue_len: int, counters: int, mean_svc: float, cv: float, mult: float) -> float:
    """
    Discrete-event FCFS simulation. Each counter is busy with a residual service
    time; `queue_len` citizens are ahead. Returns minutes until a new arrival
    reaches a counter. Lunch interruptions modelled through `mult` plus random
    counter pauses.
    """
    sigma = np.sqrt(np.log(1 + cv ** 2))
    mu = np.log(mean_svc * mult) - sigma ** 2 / 2

    def draw():
        return float(rng.lognormal(mu, sigma))

    # counters start partially through a service; occasional short pause (break / paperwork)
    free_at = [draw() * rng.uniform(0, 1) + (rng.exponential(4) if rng.random() < 0.08 else 0) for _ in range(counters)]
    heapq.heapify(free_at)
    for _ in range(queue_len):
        t = heapq.heappop(free_at)
        service = 0.4 if rng.random() < 0.06 else draw()  # no-show / quick query
        heapq.heappush(free_at, t + service)
    return heapq.heappop(free_at)


def generate(days: int = 240, per_day_target: int = 58) -> pd.DataFrame:
    rows = []
    start = pd.Timestamp("2026-06-01")  # synthetic calendar
    for d in range(days):
        date = start + pd.Timedelta(days=d)
        dow = date.day_of_week
        if dow == 6:
            continue  # closed Sundays
        surge = 1.25 if date.day <= 7 else 1.0  # salary-week / month-start rush
        close = 13.5 if dow == 5 else 17.0      # Saturday half day
        n = rng.poisson(per_day_target * surge * (0.6 if dow == 5 else 1.0))
        hours = np.sort(rng.uniform(9.0, close, n))
        for h in hours:
            svc = SERVICES[rng.integers(0, 3)]
            base, cv = SERVICE_PROFILE[svc]
            counters = int(rng.choice([1, 2, 3, 4, 5], p=[0.15, 0.3, 0.3, 0.17, 0.08]))
            avg_svc = float(np.clip(rng.normal(base, base * 0.15), 3, 25))
            lam = hourly_demand(h, dow) * surge
            # queue builds with demand and service time, shrinks with counters
            mean_q = lam * 9.0 * (avg_svc / 9.0) * (2.5 / counters) ** 0.6
            # half demand-driven, half uniform: covers short queues at every counter count
            q = int(np.clip(rng.poisson(mean_q), 0, 60)) if rng.random() < 0.5 else int(rng.integers(0, 41))
            wait = simulate_wait(q, counters, avg_svc, cv, slowdown(h, dow))
            rows.append({
                "ts": date + pd.Timedelta(hours=float(h)),
                "hour": round(float(h), 3),
                "day_of_week": int(dow),
                "service": svc,
                "queue_length": q,
                "active_counters": counters,
                "avg_service_min": round(avg_svc, 3),
                "wait_min": round(wait, 3),
            })
    return pd.DataFrame(rows).sort_values("ts").reset_index(drop=True)


def featurize(df: pd.DataFrame) -> np.ndarray:
    X = pd.DataFrame({
        "hour": df.hour,
        "day_of_week": df.day_of_week,
        "svc_documents": (df.service == "documents").astype(float),
        "svc_municipal": (df.service == "municipal").astype(float),
        "svc_utility": (df.service == "utility").astype(float),
        "queue_length": df.queue_length,
        "active_counters": df.active_counters,
        "avg_service_min": df.avg_service_min,
    })
    return X[FEATURES].to_numpy(dtype=np.float64)


def metrics(y, p):
    return {
        "mae": round(float(mean_absolute_error(y, p)), 3),
        "rmse": round(float(np.sqrt(mean_squared_error(y, p))), 3),
        "r2": round(float(r2_score(y, p)), 4),
        "n": int(len(y)),
    }


def main():
    df = generate()
    n = len(df)
    # chronological split: no future data leaks into training
    i_tr, i_va = int(n * 0.70), int(n * 0.85)
    tr, va, te = df.iloc[:i_tr], df.iloc[i_tr:i_va], df.iloc[i_va:]
    Xtr, Xva, Xte = featurize(tr), featurize(va), featurize(te)

    model = RandomForestRegressor(
        n_estimators=40, max_depth=10, min_samples_leaf=8, random_state=SEED, n_jobs=-1
    )
    model.fit(Xtr, tr.wait_min)
    m_val = metrics(va.wait_min, model.predict(Xva))

    # Prediction ranges from VALIDATION residuals (actual - predicted), bucketed by predicted wait,
    # because error grows with the size of the wait. 10th-90th percentile -> an ~80% range.
    p_va = model.predict(Xva)
    res = va.wait_min.to_numpy() - p_va
    edges = [10, 25, 50, 100, float('inf')]
    buckets, lo_edge = [], 0.0
    for hi_edge in edges:
        m = (p_va >= lo_edge) & (p_va < hi_edge)
        r = res[m] if m.sum() >= 30 else res
        buckets.append({"max": None if hi_edge == float('inf') else hi_edge,
                        "lo": round(float(np.quantile(r, 0.10)), 3), "hi": round(float(np.quantile(r, 0.90)), 3), "n": int(m.sum())})
        lo_edge = hi_edge
    def band(p):
        for b in buckets:
            if b["max"] is None or p < b["max"]:
                return max(0.0, p + b["lo"]), p + b["hi"]
    p_te = model.predict(Xte)
    inside = [band(p)[0] <= a <= band(p)[1] for p, a in zip(p_te, te.wait_min)]
    intervals = {"method": "10th-90th percentile of validation residuals, bucketed by predicted wait",
                 "nominal": 0.8, "coverage_test": round(float(np.mean(inside)), 3), "buckets": buckets}
    print("interval coverage on test:", intervals["coverage_test"])
    m_test = metrics(te.wait_min, model.predict(Xte))
    print("validation:", m_val)
    print("test:", m_test)

    trees = []
    for est in model.estimators_:
        t = est.tree_
        trees.append({
            "l": t.children_left.tolist(),
            "r": t.children_right.tolist(),
            "f": t.feature.tolist(),
            "t": [round(float(x), 6) for x in t.threshold],
            "v": [round(float(x), 6) for x in t.value[:, 0, 0]],
        })

    def rng_of(col):
        return [float(df[col].min()), float(df[col].max())]

    meta = {
        "version": MODEL_VERSION,
        "algorithm": "RandomForestRegressor",
        "params": {"n_estimators": 40, "max_depth": 10, "min_samples_leaf": 8, "random_state": SEED},
        "features": FEATURES,
        "services": SERVICES,
        "supported_ranges": {
            "queue_length": rng_of("queue_length"),
            "active_counters": rng_of("active_counters"),
            "avg_service_min": rng_of("avg_service_min"),
            "hour": [9.0, 17.0],
        },
        "service_profile_minutes": {k: v[0] for k, v in SERVICE_PROFILE.items()},
        "split": {"train": len(tr), "validation": len(va), "test": len(te), "method": "chronological 70/15/15"},
        "metrics": {"validation": m_val, "test": m_test},
        "intervals": intervals,
        "data_note": "Evaluated on simulated (synthetic) queue data only. Not validated on real-world data.",
        "trained_rows": n,
        "data_period": [str(df.ts.min().date()), str(df.ts.max().date())],
    }

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "model.json").write_text(json.dumps({"meta": meta, "trees": trees}, separators=(",", ":")))
    (OUT / "model-meta.json").write_text(json.dumps(meta, indent=2))

    # parity fixtures: TS inference must match these within 1e-6
    sample = te.sample(200, random_state=SEED)
    fx = featurize(sample)
    (OUT.parent.parent.parent / "ml" / "parity_fixtures.json").write_text(json.dumps({
        "inputs": fx.tolist(), "expected": [float(x) for x in model.predict(fx)]
    }))

    # a small slice of historical observations for the admin "synthetic history" view
    hist = df.groupby(["service", df.ts.dt.hour.rename("hour_bucket")]).agg(
        avg_wait=("wait_min", "mean"), observations=("wait_min", "size")
    ).reset_index()
    (OUT / "synthetic-history.json").write_text(hist.round(2).to_json(orient="records"))
    df.to_csv(Path(__file__).resolve().parent / "synthetic_observations.csv", index=False)
    print("rows:", n, "-> exported", MODEL_VERSION)


if __name__ == "__main__":
    main()
