import { Bad, Box } from "./box";
import { need } from "../load";
import { MovePerson, TeamMaker } from "../owner/people";
import { listTeams, listWithoutTeam } from "@/backend/actions/admin";

/** The Teams page, the same for everyone. Only the owner also gets the team maker and Move a person. */
export async function TeamsView({ owner }: { owner: boolean }) {
  const [teamList, others] = await Promise.all([listTeams(), listWithoutTeam()]);
  const teams = need(teamList);
  const alone = need(others);
  return (
    <main>
      <h1>Teams</h1>
      {owner && (
        <div className="duo">
          <Box name="Team maker"><TeamMaker /></Box>
          <Box name="Move a person">{teamList.ok ? <MovePerson teams={teamList.data} /> : <Bad message={teamList.message} />}</Box>
        </div>
      )}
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
