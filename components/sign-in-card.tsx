"use client";

import { useState } from "react";
import Link from "next/link";
import { RunpodMark } from "@/components/brand";
import { signInWithEmail, signInWithProvider } from "@/lib/actions";

export function SignInCard() {
  const [email, setEmail] = useState("");
  return (
    <section className="auth-card signin">
      <div className="auth-mark">
        <RunpodMark size={42} />
      </div>
      <h1>Sign into the partner evaluation</h1>
      <p className="signin-welcome">Demo accounts only. Use an email from the list below.</p>

      <form action={signInWithProvider} className="oauth-stack">
        <button className="oauth" type="submit" name="provider" value="Google">
          <GoogleIcon />
          Continue with Google
          <span className="not-connected">Not connected</span>
        </button>
        <button className="oauth" type="submit" name="provider" value="Microsoft">
          <MicrosoftIcon />
          Continue with Microsoft
          <span className="not-connected">Not connected</span>
        </button>
      </form>
      <p className="oauth-note">Google, Microsoft, and passkey are not connected yet. Use your email.</p>

      <div className="or"><span>or</span></div>

      <form action={signInWithEmail} className="email-form">
        <label htmlFor="email">Email address</label>
        <div className="email-box">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {email ? (
            <button className="clear-email" type="button" aria-label="Clear email" onClick={() => setEmail("")}>
              ×
            </button>
          ) : null}
        </div>
        <button className="continue" type="submit">Continue</button>
      </form>

      <form action={signInWithProvider}>
        <button className="passkey" type="submit" name="provider" value="Passkey">
          Use passkey instead
        </button>
      </form>

      <p className="signin-foot">
        Don’t have an account?{" "}
        <Link href="/apply">submit your partner application</Link>
        <br />
        Already applied? <Link href="/apply/status">check your application</Link>
      </p>
      <p className="demo-accounts">
        Partnerships: colby@runpod.example<br />
        Lumen admin: avery@lumen.example · viewer: devon@lumen.example<br />
        Isolation partner: jordan@northstar.example
      </p>
    </section>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" />
      <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.9 10.7A5.4 5.4 0 0 1 3.6 9c0-.6.1-1.2.3-1.7V5H.9a9 9 0 0 0 0 8l3-2.3z" />
      <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path fill="#F25022" d="M1 1h6.5v6.5H1z" />
      <path fill="#7FBA00" d="M8.5 1H15v6.5H8.5z" />
      <path fill="#00A4EF" d="M1 8.5h6.5V15H1z" />
      <path fill="#FFB900" d="M8.5 8.5H15V15H8.5z" />
    </svg>
  );
}
