import { redirect } from "next/navigation";

export default function HiddenScopePage() {
  redirect("/admin");
}
