import { KINDS, type Battle } from "./battle.ts";
// Motifs des sorts, dans le même ordre que le catalogue de combat.
export const repertoire = [
  ["arrow", "wind", "vine", "mist", "meteor"],
  ["cut", "lance", "sun", "rope", "cross"],
  ["drop", "tide", "guard", "drain", "gate"],
  ["cut", "needle", "mist", "fang", "cross"],
  ["crush", "stone", "guard", "rift", "crush"],
  ["leaf", "heal", "vine", "bloom", "rose"],
  ["crush", "spores"],
  ["leaf", "vine"],
  ["fang", "rush", "wind"],
  ["crush", "stone", "guard"],
  ["needle", "hour", "rewind", "gate", "midnight"],
  ["ember", "blood", "wings", "guard", "flame"],
  ["lance", "wind", "wings", "rush", "tornado"],
  ["rope", "fang", "rain"],
  ["web", "fang", "guard", "crystal"],
  ["flame", "cut", "rain", "rush"],
  ["leaf", "spores", "rush"],
  ["fang", "frost", "cross"],
  ["ember", "rift", "fang"],
];

// Plusieurs actions peuvent parvenir dans une même réponse du duel à distance.
// Reprendre uniquement le dernier lancer observé pendant cette relève, jamais un ancien tour.
export function latestSpell(old: Battle, b: Battle) {
  const actor = old.units[old.active];
  if (b.rev <= old.rev || b.units[old.active].ap >= actor.ap) return -1;
  const lines = b.log.slice(-Math.min(b.log.length, b.rev - old.rev + Number(b.winner !== null)));
  const prefix = actor.name + " lance ";
  for (const entry of lines.reverse()) {
    if (!entry.startsWith(prefix)) continue;
    return KINDS[actor.kind].spells.findIndex(
      (s) => entry === prefix + s.name || entry.startsWith(prefix + s.name + " · "),
    );
  }
  return -1;
}
