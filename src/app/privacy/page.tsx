import { LegalPage } from "@/components/legal";
import { brand } from "@/lib/brand";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="5 December 2026">
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><b>Account details:</b> full name, phone number, age, email address and a password (stored only as a hash by our authentication provider).</li>
          <li><b>Queue activity:</b> tokens you take, appointments you book or cancel, the centre and service, and timestamps (check-in, called, completed).</li>
          <li><b>Wait predictions:</b> the predicted wait shown when your token was created and the conditions used to make it (queue length, open counters, time). These contain no personal details.</li>
        </ul>
        <p>We do not collect your location, contacts, payment details or government ID numbers.</p>
      </section>
      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>To issue tokens, manage bookings and show your place in the queue.</li>
          <li>To compare predicted and actual waits so the model can be evaluated and improved.</li>
          <li>To produce anonymous totals (people waiting, average waits) shown on the public pages and displays.</li>
        </ul>
      </section>
      <section>
        <h2>Who can see it</h2>
        <ul>
          <li><b>You</b> can see your own profile, tokens and appointments.</li>
          <li><b>Counter staff</b> see token numbers, services and booking references for their own centre only — not your name, phone, email or age.</li>
          <li><b>Authorised administrators</b> can see citizen records to run the service.</li>
          <li><b>Public displays and the home page</b> show token numbers and anonymous counts only.</li>
        </ul>
        <p>These rules are enforced in the database with row-level security, not just in the app.</p>
      </section>
      <section>
        <h2>Verification</h2>
        <p>Phone OTP verification is not enabled in this demonstration because no SMS provider is configured; phone numbers are stored and marked as unverified.</p>
      </section>
      <section>
        <h2>Storage and retention</h2>
        <p>Data is stored in a Supabase PostgreSQL database. This is a hackathon demonstration: data may be reset at any time, and all demo records are fictional. You can ask for your account to be deleted, which removes your profile and links to your tokens.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>{brand.name} is an independent project and is not affiliated with any government body.</p>
      </section>
    </LegalPage>
  );
}
