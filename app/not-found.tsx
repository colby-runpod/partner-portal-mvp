import Link from "next/link";
import { RunpodLockup } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="login">
      <section className="auth-card">
        <div className="auth-mark">
          <RunpodLockup height={24} />
        </div>
        <h1>That record is not in this workspace.</h1>
        <p className="lede">It may belong to another partner, or the link is wrong.</p>
        <Link className="button" href="/">Return to sign in</Link>
      </section>
    </main>
  );
}
