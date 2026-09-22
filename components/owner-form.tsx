import { saveOwner } from "@/lib/actions";
import type { SessionUser } from "@/lib/types";

export function OwnerForm({
  entity,
  id,
  ownerUserId,
  admins,
  returnTo,
}: {
  entity: "partner" | "deal" | "application";
  id: string;
  ownerUserId: string | null;
  admins: SessionUser[];
  returnTo: string;
}) {
  const active = admins.filter((person) => person.active);
  return (
    <form action={saveOwner}>
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <label className="field">
        <span>Partnerships owner</span>
        <select name="ownerUserId" defaultValue={ownerUserId ?? ""} required>
          {ownerUserId && !active.some((person) => person.id === ownerUserId) ? (
            <option value={ownerUserId}>Current owner is inactive</option>
          ) : null}
          {active.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
        <small>Owners are Partnerships people. A partner login cannot own the record.</small>
      </label>
      <button className="secondary" type="submit">Update owner</button>
    </form>
  );
}
