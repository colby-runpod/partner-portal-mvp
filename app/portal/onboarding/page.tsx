import { notFound } from "next/navigation";
import { toggleTask } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { getPartner, listTasks } from "@/lib/domain";
import { formatWhen } from "@/lib/format";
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
  return (
    <>
      <PageHeader
        kicker="ON-04"
        title="Onboarding"
        lede="Activation waits on a signed agreement and every required item. Finishing the list does not change your tier or certification."
      />
      <section className="card">
        <p className="muted">
          {done} of {required.length} required
          {done === required.length ? ". Required steps are complete. Partnerships moves the lifecycle when the gates are met." : ""}
        </p>
        <div className="progress" aria-hidden="true"><i style={{ width: `${required.length ? (done / required.length) * 100 : 0}%` }} /></div>
        {tasks.map((task) => (
          <form key={task.id} action={toggleTask} className={`row${task.id === nextId ? " task-next" : ""}`} style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="orgId" value={partner.id} />
            <input type="hidden" name="completed" value={task.completedAt ? "0" : "1"} />
            <span>
              <b>{task.title}</b>
              <div className="muted">
                {task.completedAt ? `Completed ${formatWhen(task.completedAt)}` : task.required ? (task.id === nextId ? "Do this next" : "Required") : "Optional"}
              </div>
            </span>
            <button className="secondary" type="submit">{task.completedAt ? "Reopen" : "Mark done"}</button>
          </form>
        ))}
      </section>
    </>
  );
}
