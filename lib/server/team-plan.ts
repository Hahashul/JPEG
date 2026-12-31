export type Person = { id: string; name: string };
export type TeamsState = {
  key: string; min: number; max: number;
  teams: { id: string; code: string; joinCode: string; members: Person[] }[];
  loose: Person[]; // registered for the Treasure Hunt, without a team
};

/** Fills short teams that can reach `min`, then makes teams, then gives leftovers a free place in a team it just touched. */
export function planTeams({ min, max, teams, loose }: Omit<TeamsState, "key">) {
  const rest = [...loose];
  const short = teams.filter((t) => t.members.length < min).sort((a, b) => b.members.length - a.members.length);
  const filled: { team: (typeof teams)[number]; added: Person[] }[] = [];
  for (const team of short) {
    const need = min - team.members.length;
    if (need <= rest.length) filled.push({ team, added: rest.splice(0, need) });
  }

  // As few teams as possible, but none below `min`: 5 people make one team of 4, and 6 make two of 3.
  const count = Math.min(Math.ceil(rest.length / max), Math.floor(rest.length / min));
  const people = rest.splice(0, count * max);
  const made: Person[][] = Array.from({ length: count }, () => []);
  people.forEach((p, i) => made[i % count].push(p));

  for (const { team, added } of filled) while (rest.length && team.members.length + added.length < max) added.push(rest.shift()!);
  for (const team of made) while (rest.length && team.length < max) team.push(rest.shift()!);
  return { filled, made, left: rest };
}
