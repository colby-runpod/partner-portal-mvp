import Link from "next/link";
import { EvalBanner } from "@/components/eval-banner";
import { RunpodMark } from "@/components/brand";
import { lookupApplication } from "@/lib/domain";
import { formatWhen, label } from "@/lib/format";
import { Badge } from "@/components/ui";

export const metadata = { title: "Application status" };

const nextStep: Record<string, string> = {
  in_review: "Partnerships is reviewing this application. A sign-in is created only after approval.",
  needs_info: "Partnerships asked for more information. The reason is below. A sign-in is not created yet.",
  incomplete: "This was saved and not queued. Submit again with the missing fields.",
  duplicate: "A second organization was not created.",
  deferred: "This motion is outside the referral evaluation path.",
  coexistence_review: "This record was saved and was not enrolled.",
  approved: "You can sign in with the contact email. No password is stored.",
  rejected: "This application will not become a partner organization.",
  closed: "This application is closed.",
};

export default async function ApplicationStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; code?: string }>;
}) {
  const { email = "", code = "" } = await searchParams;
  const lookedUp = email.trim() !== "" || code.trim() !== "";
  const receipt = lookedUp ? lookupApplication(email, code) : null;

  return (
    <main className="login">
      <EvalBanner />
      <section className="auth-card wide">
        <div className="auth-mark" style={{ justifyContent: "flex-start" }}>
          <RunpodMark size={32} />
        </div>
        <h1>Check your application</h1>
        <p className="lede">Use the contact email and the reference from the confirmation. Both have to match.</p>
        <form action="/apply/status" method="get">
          <div className="fields">
            <label className="field">
              <span>Contact email</span>
              <input name="email" type="email" defaultValue={email} required />
            </label>
            <label className="field">
              <span>Reference</span>
              <input name="code" defaultValue={code} placeholder="ABCD-2345" required />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit">Check status</button>
            <Link className="button secondary" href="/apply">Submit an application</Link>
          </div>
        </form>
        {lookedUp && !receipt ? (
          <p className="callout bad">No application matches that email and reference.</p>
        ) : null}
        {receipt ? (
          <section className="card" style={{ marginTop: 16 }}>
            <div className="card-head">
              <div>
                <h2>{receipt.companyName}</h2>
                <p className="reference">{receipt.referenceCode}</p>
              </div>
              <Badge value={receipt.status} />
            </div>
            <p>{label(receipt.status)}. {nextStep[receipt.status] ?? "Partnerships has this record."}</p>
            {receipt.reason ? <p>{receipt.reason}</p> : null}
            <p className="muted">Submitted {formatWhen(receipt.submittedAt)}{receipt.decidedAt ? ` · Decided ${formatWhen(receipt.decidedAt)}` : ""}</p>
            {receipt.status === "approved" ? <p><Link href="/">Sign in</Link></p> : null}
          </section>
        ) : null}
      </section>
    </main>
  );
}
