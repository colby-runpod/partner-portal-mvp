import { notFound } from "next/navigation";
import { canCompleteOnboarding } from "@/lib/access";
import { toggleTask } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { getPartner, listTasks } from "@/lib/domain";
import { formatWhen, label } from "@/lib/format";
import { PARTNER_TYPE_GUIDE } from "@/lib/onboarding";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Onboarding" };

export default async function OnboardingPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const tasks = listTasks(partner.id);
  const required = tasks.filter((task) => task.required);
  const done = required.filter((task) => task.completedAt).length;
  const nextId = required.find((task) => !task.completedAt)?.id;
  const sections = [...new Set(tasks.map((task) => task.section || "Checklist"))];
  const typeName = PARTNER_TYPE_GUIDE.find((type) => type.matches.includes(partner.partnerType))?.title ?? label(partner.partnerType);
  const canUpdate = canCompleteOnboarding(user.role);
  return (
    <>
      <PageHeader
        kicker={partner.name}
        title="Onboarding"
        lede="Learn the partner types, then finish the required steps. Completing them does not change your tier or certification. Partnerships moves the lifecycle when the gates are met."
      />
      <section className="card">
        <h2>Partner types</h2>
        <p className="muted">
          Qualification does not mean a signed or active partnership. Open the company record for the current status. Motions can overlap.
          Your stored type is {typeName}. Your motion is {label(partner.motion)}.
        </p>
        <div className="type-grid">
          {PARTNER_TYPE_GUIDE.map((type) => {
            const current = type.matches.includes(partner.partnerType);
            return (
              <article key={type.id} className={current ? "type-card current" : "type-card"}>
                <div className="card-head">
                  <h3>{type.title}</h3>
                  {current ? <span className="badge accent">Your type</span> : null}
                </div>
                <p>{type.body}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="card">
        <div className="card-head">
          <div>
            <h2>Checklist</h2>
            <p>
              {done} of {required.length} required
              {done === required.length ? ". Required steps are complete." : ""}
            </p>
          </div>
        </div>
        <div className="progress" aria-hidden="true"><i style={{ width: `${required.length ? (done / required.length) * 100 : 0}%` }} /></div>
        {sections.map((section) => (
          <div key={section}>
            <h3 className="section-label">{section}</h3>
            {tasks.filter((task) => (task.section || "Checklist") === section).map((task) => (
              <form key={task.id} action={toggleTask} className={`task-row${task.id === nextId ? " task-next" : ""}`}>
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="orgId" value={partner.id} />
                <input type="hidden" name="completed" value={task.completedAt ? "0" : "1"} />
                <span>
                  <b>{task.title}</b>
                  {task.detail ? <span className="muted">{task.detail}</span> : null}
                  <span className="muted">
                    {task.completedAt ? `Completed ${formatWhen(task.completedAt)}` : task.required ? (task.id === nextId ? "Do this next" : "Required") : "Optional"}
                  </span>
                </span>
                {canUpdate ? <button className="secondary" type="submit">{task.completedAt ? "Reopen" : "Mark done"}</button> : null}
              </form>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
