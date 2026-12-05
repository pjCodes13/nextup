import { LegalPage } from "@/components/legal";
import { brand } from "@/lib/brand";
import { modelMeta } from "@/lib/ml/predict";

export const metadata = { title: "Terms" };

export default function Terms() {
  const m = modelMeta.metrics.test;
  return (
    <LegalPage title="Terms of Use" updated="5 December 2026">
      <section>
        <h2>About this service</h2>
        <p>{brand.name} is an independent demonstration of digital queue tokens and appointment booking for public service centres. {brand.disclaimer}</p>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Give accurate details and keep your password private.</li>
          <li>One active token at a time, and one active appointment per service.</li>
          <li>Booking an appointment requires an email address on your profile.</li>
          <li>Staff and administrator accounts are issued by the operator; they cannot be self-registered.</li>
        </ul>
      </section>
      <section>
        <h2>Wait-time estimates</h2>
        <p>Predicted waits come from a machine-learning model trained and evaluated on simulated data. They are estimates, not promises: actual waits depend on staffing and on how long each visit takes.</p>
        <ul>
          <li>Model: Random Forest regression ({modelMeta.version}), trained on {modelMeta.trained_rows.toLocaleString("en-IN")} simulated queue observations with a chronological train/validation/test split.</li>
          <li>Inputs: time of day, day of week, service type, people ahead in the queue, open counters and recent average service time. No personal details are used.</li>
          <li>Test results on simulated data: average error (MAE) {m.mae.toFixed(1)} min, RMSE {m.rmse.toFixed(1)} min, R² {m.r2.toFixed(2)}.</li>
          <li>The model has not been validated on real-world queues.</li>
        </ul>
      </section>
      <section>
        <h2>Fair use</h2>
        <ul>
          <li>Do not take tokens or book slots you do not intend to use.</li>
          <li>Do not attempt to access other people&apos;s data or interfere with the service. Requests are rate-limited.</li>
          <li>Tokens skipped at the counter may need to be taken again.</li>
        </ul>
      </section>
      <section>
        <h2>Availability</h2>
        <p>This is a hackathon project offered as-is, without guarantees of availability. Demo data may be reset.</p>
      </section>
    </LegalPage>
  );
}
