import { saveNote, saveNoteUpdate } from "@/lib/actions";
import { formatWhen } from "@/lib/format";
import type { Note } from "@/lib/types";

export function NotesPanel({
  notes,
  entityType,
  entityId,
  returnTo,
  allowInternal,
  editorId,
  canWrite = true,
}: {
  notes: Note[];
  entityType: "partner" | "deal";
  entityId: string;
  returnTo: string;
  allowInternal: boolean;
  editorId: string;
  canWrite?: boolean;
}) {
  return (
    <section className="card">
      <h2>Notes</h2>
      <p className="muted">
        {allowInternal
          ? "Shared notes are visible to the partner. Internal notes stay with Partnerships."
          : "Notes you add here are shared with Partnerships."}
      </p>
      {notes.length === 0 ? <p className="empty">No notes yet.</p> : null}
      {notes.map((note) => {
        const canEdit = canWrite && (allowInternal || note.authorUserId === editorId);
        return (
          <article key={note.id} className="note">
            <div className="row">
              <b>{note.authorName}</b>
              <span className="muted">{formatWhen(note.createdAt)}</span>
              {note.visibility === "internal" ? <span className="badge neutral">Internal</span> : null}
            </div>
            {canEdit ? (
              <form action={saveNoteUpdate}>
                <input type="hidden" name="noteId" value={note.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <label className="field">
                  <span>Revise</span>
                  <textarea name="body" required maxLength={2000} defaultValue={note.body} />
                </label>
                {allowInternal ? (
                  <label className="field">
                    <span>Visibility</span>
                    <select name="visibility" defaultValue={note.visibility}>
                      <option value="shared">Shared with the partner</option>
                      <option value="internal">Internal to Partnerships</option>
                    </select>
                  </label>
                ) : (
                  <input type="hidden" name="visibility" value="shared" />
                )}
                <button className="secondary" type="submit">Update note</button>
              </form>
            ) : (
              <p>{note.body}</p>
            )}
          </article>
        );
      })}
      {canWrite ? <form action={saveNote}>
        <input type="hidden" name="entityType" value={entityType} />
        <input type="hidden" name="entityId" value={entityId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <label className="field">
          <span>Add a note</span>
          <textarea name="body" required maxLength={2000} placeholder="What should the next person know?" />
        </label>
        {allowInternal ? (
          <label className="field">
            <span>Visibility</span>
            <select name="visibility" defaultValue="shared">
              <option value="shared">Shared with the partner</option>
              <option value="internal">Internal to Partnerships</option>
            </select>
          </label>
        ) : (
          <input type="hidden" name="visibility" value="shared" />
        )}
        <button type="submit">Save note</button>
      </form> : <p className="muted">Viewers can read notes. A company admin or member writes them.</p>}
    </section>
  );
}
