import { rupees, showDay } from "../format";
import type { Money } from "@/backend/types";

export function MoneySummary({ money }: { money: Money }) {
  const most = Math.max(1, ...money.signUpsPerDay.map((d) => d.people));
  return (
    <div className="duo">
      <section className="stack">
        <h3>Total claimed</h3>
        <p className="total">{rupees(money.total)}</p>
        <p className="muted">This is what people say they paid, not what the bank received. Compare it with the bank statement.</p>
        <dl className="facts">
          {money.perEvent.map((e) => <div key={e.id}><dt>{e.name} ({e.people})</dt><dd>{rupees(e.amount)}</dd></div>)}
          <div><dt>All-three discount</dt><dd>-{rupees(money.allThreeDiscount)}</dd></div>
          <div><dt>Paid for events later taken off (not in the total)</dt><dd>{rupees(money.removedEvents)}</dd></div>
        </dl>
      </section>
      <section className="stack">
        <h3>Sign-ups per day</h3>
        {!money.signUpsPerDay.length && <p>Nobody has registered yet.</p>}
        <ul className="days">
          {money.signUpsPerDay.map((d) => (
            <li key={d.day}>
              {showDay(d.day)}: {d.people}
              <i style={{ width: `${(d.people / most) * 100}%` }} />
            </li>
          ))}
        </ul>
        <dl className="facts"><div><dt>People in all three events</dt><dd>{money.allThreePeople}</dd></div><div><dt>Other people</dt><dd>{money.otherPeople}</dd></div></dl>
      </section>
    </div>
  );
}
