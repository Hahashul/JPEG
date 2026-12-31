"use client";

import { useState } from "react";
import { listPeople } from "@/backend/actions/admin";
import { addClubMember, confirmTeams, movePerson, previewTeams } from "@/backend/actions/super-admin";
import type { AdminPerson, Team, TeamPlan } from "@/backend/types";
import { checkDetails, DetailsFields, readDetails } from "../details";
import { ActionButton, ActionForm, Field, Select, text } from "../form";

export function ClubMemberForm() {
  return (
    <ActionForm check={checkDetails} reset submit="Add club member" busy="Adding…" done="Added. The login email is in the queue." action={(data) => addClubMember(readDetails(data))}>
      <DetailsFields />
    </ActionForm>
  );
}

export function TeamMaker() {
  const [plan, setPlan] = useState<TeamPlan | null>(null);
  const [done, setDone] = useState(false);
  const nothing = plan && !plan.filled.length && !plan.made.length;
  return (
    <div className="stack">
      <p>It fills short teams first, then makes teams from people without one. Nothing changes until you confirm.</p>
      <ActionButton action={previewTeams} busy="Working it out…" onDone={(p) => { setPlan(p); setDone(false); }}>{plan ? "Preview again" : "Preview teams"}</ActionButton>
      {done && <p className="note note-good" role="status">The teams are saved.</p>}
      {plan && (
        <div className="sub stack">
          {nothing && <p>There is nothing to change.</p>}
          {plan.filled.map((t) => <p key={t.teamId}>Team <strong>{t.joinCode}</strong>: {t.members.join(", ")} <strong>+ {t.added.join(", ")}</strong></p>)}
          {plan.made.map((t, i) => <p key={i}>New team: {t.members.join(", ")}</p>)}
          {plan.left.length > 0 && <p>Still without a team: {plan.left.join(", ")}</p>}
          {!nothing && <ActionButton className="btn" action={() => confirmTeams({ previewId: plan.previewId })} busy="Saving…" onDone={() => { setPlan(null); setDone(true); }}>Confirm these teams</ActionButton>}
        </div>
      )}
    </div>
  );
}

export function MovePerson({ teams }: { teams: Team[] }) {
  const [found, setFound] = useState<AdminPerson[] | null>(null);
  return (
    <div className="stack">
      <ActionForm submit="Find" busy="Searching…" action={(data) => listPeople({ search: text(data, "search") })} onDone={(list) => setFound(list.rows)}>
        <Field name="search" label="Name, enrollment number, email or phone" type="search" required />
      </ActionForm>
      {found?.length === 0 && <p>Nobody matches this search.</p>}
      {found?.map((p) => {
        const current = teams.find((t) => t.members.some((m) => m.id === p.id));
        return (
          <div key={p.id} className="sub stack">
            <p><strong>{p.name}</strong>, {p.enrollment}. {current ? `In team ${current.joinCode}.` : "No team."}</p>
            <ActionForm key={current?.id} submit="Move" busy="Moving…" done="Moved." action={(data) => movePerson({ personId: p.id, teamId: text(data, "teamId") || null })}>
              <Select name="teamId" label="Team" defaultValue={current?.id ?? ""}>
                <option value="">No team</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.joinCode} ({t.members.map((m) => m.name).join(", ")})</option>)}
              </Select>
            </ActionForm>
          </div>
        );
      })}
    </div>
  );
}
