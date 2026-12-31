import type { Cue } from "./samples.ts";
export const voices: Record<number, readonly [Cue, number]> = {
  6: ["pip", 0.78],
  7: ["trill", 1],
  8: ["snarl", 1.02],
  9: ["frog", 0.66],
  13: ["frog", 1.32],
  14: ["hiss", 1.18],
  15: ["roar", 0.83],
  16: ["bark", 1.42],
  17: ["grr", 1.17],
  18: ["snarl", 0.7],
};
export const gestures: readonly Cue[] = ["hi", "laugh", "clap", "grr", "ooh", "whistle"];
// Départ, impact. Les nuances de puissance et d'élément sont appliquées à la lecture.
export const spells: readonly (readonly (readonly [Cue, Cue])[])[] = [
  [
    ["snap", "thump"],
    ["hiss", "blast"],
    ["crack", "gravel"],
    ["spark", "hiss"],
    ["snap", "blast"],
  ],
  [
    ["metal", "crack"],
    ["glass", "metal"],
    ["spark", "glass"],
    ["snap", "crack"],
    ["metal", "blast"],
  ],
  [
    ["pip", "crack"],
    ["hiss", "blast"],
    ["spark", "pip"],
    ["whistle", "hiss"],
    ["crack", "glass"],
  ],
  [
    ["snap", "metal"],
    ["tick", "hiss"],
    ["hiss", "spark"],
    ["snap", "grr"],
    ["metal", "thump"],
  ],
  [
    ["stone", "thump"],
    ["gravel", "stone"],
    ["metal", "stone"],
    ["thump", "blast"],
    ["snap", "metal"],
  ],
  [
    ["snap", "gravel"],
    ["pip", "spark"],
    ["crack", "stones"],
    ["trill", "glass"],
    ["crack", "thump"],
  ],
  [
    ["step", "thump"],
    ["pip", "hiss"],
  ],
  [
    ["tick", "gravel"],
    ["trill", "spark"],
  ],
  [
    ["metal", "thump"],
    ["boot", "blast"],
    ["grr", "stone"],
  ],
  [
    ["stone", "metal"],
    ["snap", "stone"],
    ["crack", "glass"],
  ],
  [
    ["tick", "metal"],
    ["gravel", "glass"],
    ["spark", "tick"],
    ["tick", "spark"],
    ["metal", "glass"],
  ],
  [
    ["snap", "crack"],
    ["thump", "spark"],
    ["hiss", "blast"],
    ["crack", "spark"],
    ["blast", "stone"],
  ],
  [
    ["whistle", "metal"],
    ["hiss", "thump"],
    ["spark", "hiss"],
    ["whistle", "blast"],
    ["hiss", "glass"],
  ],
  [
    ["snap", "pip"],
    ["thump", "crack"],
    ["trill", "gravel"],
  ],
  [
    ["spark", "tick"],
    ["metal", "glass"],
    ["hiss", "spark"],
    ["snap", "glass"],
  ],
  [
    ["hiss", "blast"],
    ["snap", "stone"],
    ["crack", "gravel"],
    ["metal", "crack"],
  ],
  [
    ["crack", "tick"],
    ["trill", "hiss"],
    ["gravel", "thump"],
  ],
  [
    ["metal", "crack"],
    ["grr", "hiss"],
    ["snap", "glass"],
  ],
  [
    ["tick", "blast"],
    ["stone", "crack"],
    ["grr", "metal"],
  ],
];
