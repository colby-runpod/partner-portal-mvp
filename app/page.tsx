import { EvalBanner } from "@/components/eval-banner";
import { SignInCard } from "@/components/sign-in-card";

export default function LoginPage() {
  return (
    <main className="login">
      <EvalBanner />
      <SignInCard />
    </main>
  );
}
