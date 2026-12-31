import type { Metadata } from "next";
import { need } from "@/frontend/components/load";
import { listTeams, listWithoutTeam } from "@/backend/actions/admin";

export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  const [teamList, others] = await Promise.all([listTeams(), listWithoutTeam()]);
  const teams = need(teamList);
  const alone = need(others);
  return (
    <main>
      <h1>Teams</h1>
      <section className="stack">
        <h2>Without a team ({alone.length})</h2>
        {!alone.length && <p>Everyone has a team.</p>}
        {alone.length > 0 && (
          <ul className="list rows two">
            {alone.map((p) => <li key={p.id}><span><b>{p.name}</b><br />{p.enrollment}<br /><span className="muted">{p.code}</span></span><a className="lk" href={`tel:${p.phone}`}>{p.phone}</a></li>)}
          </ul>
        )}
      </section>
      <section className="stack">
        <h2>Teams ({teams.length})</h2>
        {!teams.length && <p>No teams yet.</p>}
        {teams.length > 0 && (
          <div className="cards">
            {teams.map((t) => (
              <div key={t.id} className="card">
                <p className="row"><b className="code">{t.code}</b>{t.incomplete && <b className="tag">Incomplete</b>}</p>
                <p className="muted">{t.joinCode}</p>
                <ul>
                  {t.members.map((m) => <li key={m.id}>{m.name} {m.leader && <b className="tag q">Leader</b>} <span className="muted">{m.code}</span></li>)}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
