import { COMMON_OPTIONS, DISCLAIMER, buildSavingsPicture, buildSpendingIdeas } from '../lib/ideas.js';

export default function SavingsIdeas({ trend, byCat, fmt }) {
  const picture = buildSavingsPicture(trend, fmt);
  const spending = buildSpendingIdeas(byCat);
  if (!picture && spending.length === 0) return null;
  return (
    <section className="card" aria-label="Ideas to consider">
      <h3>Ideas to consider</h3>

      {picture && (
        <>
          <h4 className="sub">Your savings picture</h4>
          <ul className="bullets">{picture.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </>
      )}

      {spending.length > 0 && (
        <>
          <h4 className="sub">Ways to trim spending</h4>
          <ul className="bullets">
            {spending.map((s) => <li key={s.category}><strong>{s.category}</strong> ({s.percent}% of spending): {s.tip}</li>)}
          </ul>
        </>
      )}

      {picture && (
        <>
          <h4 className="sub">Where people commonly keep savings</h4>
          <ul className="bullets">
            {COMMON_OPTIONS.map(([name, note]) => <li key={name}><strong>{name}.</strong> {note}</li>)}
          </ul>
        </>
      )}
      <p className="hint">{DISCLAIMER}</p>
    </section>
  );
}
