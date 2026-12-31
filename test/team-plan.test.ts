import assert from "node:assert/strict";
import { test } from "node:test";
import { planTeams } from "../backend/server/team-plan.ts";

const people = (n: number, from = "p") => Array.from({ length: n }, (_, i) => ({ id: `${from}${i}`, name: `${from}${i}` }));
const plan = (loose: number, sizes: number[] = []) => {
  const teams = sizes.map((n, i) => ({ id: `t${i}`, code: `TEAM-0${i}`, joinCode: `T${i}`, members: people(n, `t${i}m`) }));
  const { filled, made, left } = planTeams({ min: 3, max: 4, teams, loose: people(loose) });
  const used = [...filled.flatMap((f) => f.added), ...made.flat(), ...left].map((p) => p.id);
  assert.equal(new Set(used).size, loose, "everyone is placed or listed exactly once");
  assert.equal(used.length, loose);
  return { filled: filled.map((f) => [f.team.id, f.added.length]), made: made.map((m) => m.length), left: left.length };
};

test("team maker: 1 to 12 people without a team", () => {
  const expected: [number[], number][] = [
    [[], 1], [[], 2], [[3], 0], [[4], 0], [[4], 1], [[3, 3], 0], [[4, 3], 0], [[4, 4], 0], [[3, 3, 3], 0], [[4, 3, 3], 0], [[4, 4, 3], 0], [[4, 4, 4], 0],
  ];
  expected.forEach(([made, left], i) => assert.deepEqual(plan(i + 1), { filled: [], made, left }, `${i + 1} people`));
});

test("team maker: short teams first, whole teams never", () => {
  assert.deepEqual(plan(1, [2]), { filled: [["t0", 1]], made: [], left: 0 });
  assert.deepEqual(plan(2, [2]), { filled: [["t0", 2]], made: [], left: 0 }); // the leftover takes the fourth place
  assert.deepEqual(plan(3, [2]), { filled: [["t0", 2]], made: [], left: 1 });
  assert.deepEqual(plan(1, [1]), { filled: [], made: [], left: 1 }); // cannot reach 3
  assert.deepEqual(plan(2, [1, 2]), { filled: [["t1", 2]], made: [], left: 0 }); // the one that needs fewest
  assert.deepEqual(plan(3, [1, 2]), { filled: [["t1", 1], ["t0", 2]], made: [], left: 0 });
  assert.deepEqual(plan(1, [3, 4]), { filled: [], made: [], left: 1 });
  assert.deepEqual(plan(6, [2]), { filled: [["t0", 2]], made: [4], left: 0 });
});
