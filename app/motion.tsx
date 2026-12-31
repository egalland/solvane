import { memo, useId } from "react";
import "./motion.css";

// Repère commun 200 × 230. Chaque costume a son propre bassin, ses genoux,
// son épaule et ses contours, y compris les armes plus longues que le bras.
type Rig = {
  hip: [number, number, number];
  left: string;
  right: string;
  arm: string;
  pivot: [number, number];
  lining: string;
};
const rigs: Record<number, Rig> = {
  0: {
    hip: [91, 128, 161],
    left: "M77 162L105 164 93 183 94 230H42L48 199 59 173Z",
    right: "M117 162L137 163 136 178 143 191 144 200 162 207 162 230H106V178Z",
    arm: "M140 112L157 124 163 97 168 39 200 39V190L152 203 135 202 139 185 155 150 136 137Z",
    pivot: [141, 122],
    lining: "#754631",
  },
  1: {
    hip: [81, 132, 161],
    left: "M60 167L90 152 101 168 94 193 94 230H41L53 177Z",
    right: "M116 181L147 164 153 197 169 197 172 230H106L108 193Z",
    arm: "M137 114L152 103 146 84 162 69 183 0 200 0V169L149 141 136 128Z",
    pivot: [145, 117],
    lining: "#604039",
  },
  2: {
    hip: [78, 130, 194],
    left: "M55 194L84 196 83 230H46V209Z",
    right: "M116 200L131 191 144 202 161 218 161 230H110Z",
    arm: "M151 115L158 108 152 89 153 0H200V230H151L141 190 148 157 150 135 146 130Z",
    pivot: [152, 120],
    lining: "#4273a1",
  },
  3: {
    hip: [102, 133, 164],
    left: "M81 177L109 157 116 171 105 191 106 230H52L58 196Z",
    right: "M120 159L137 168 151 161 158 202 175 203 179 230H111V188Z",
    arm: "M142 109L153 110 200 141V201L161 172 148 153Z",
    pivot: [147, 128],
    lining: "#39314b",
  },
  4: {
    hip: [68, 127, 171],
    left: "M40 170L68 159 88 171 77 191 82 230H22L28 181Z",
    right: "M107 172L137 168 158 186 172 230H103Z",
    arm: "M129 102L139 80 153 72 185 64 200 66V191L178 188 153 182 136 165Z",
    pivot: [139, 131],
    lining: "#634537",
  },
  5: {
    hip: [70, 119, 178],
    left: "M39 184L68 173 83 182 78 230H28L30 196Z",
    right: "M103 173L133 178 147 200 157 230H91L94 190Z",
    arm: "M128 112L141 106 151 89 149 69 161 29 200 24V139L175 159 157 146 139 145 135 134 122 129Z",
    pivot: [129, 120],
    lining: "#913f4a",
  },
  10: {
    hip: [93, 132, 178],
    left: "M82 182L106 175 103 230H49L58 198 73 196Z",
    right: "M116 166L143 166 148 198 170 218 170 230H114Z",
    arm: "M139 119L148 102 153 76 147 44 185 35 200 36V119L153 130 139 137Z",
    pivot: [142, 125],
    lining: "#422634",
  },
  11: {
    hip: [99, 141, 174],
    left: "M78 175L100 161 117 173 108 230H60L70 195Z",
    right: "M126 184L154 170 160 194 181 204 181 230H119Z",
    arm: "M150 105L163 101 158 55 170 37 200 34V140L155 132Z",
    pivot: [157, 117],
    lining: "#69322c",
  },
  12: {
    hip: [92, 134, 170],
    left: "M73 174L89 165 101 170 93 230H52Z",
    right: "M118 186L143 174 145 190 170 218 170 230H116Z",
    arm: "M150 118L158 102 161 40 158 28 184 0H200V230H154L151 211 148 178 156 135 149 131Z",
    pivot: [153, 122],
    lining: "#4a5d83",
  },
};
export const Puppet = memo(function Puppet({ kind, src }: { kind: number; src: string }) {
  const key = "rig" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const {
    hip: [l, r, y],
    pivot: [sx, sy],
    left,
    right,
    arm,
    lining,
  } = rigs[kind];
  const clip = (id: string) => "url(#" + key + id + ")";
  const origin = (x: number, y: number) => ({ transformOrigin: x + "px " + y + "px" });
  const grid = "M0 0H200V230H0Z";
  const skin = <use href={"#" + key + "art"} />;
  function leg(x: number, id: string, far: boolean) {
    const knee = y + (215 - y) * 0.42;
    const shift = far ? 7 : -8;
    return (
      <g className={"leg " + (far ? "far" : "near")} style={origin(x, y)}>
        <path
          d={"M" + x + " " + (y - 3) + "l" + (far ? 7 : -7) + " " + (knee - y + 4)}
          stroke={lining}
          strokeWidth={kind === 4 ? 29 : 19}
          strokeLinecap="round"
        />
        <g clipPath={clip("upper")}>
          <g clipPath={clip(id)}>{skin}</g>
        </g>
        <g className="shin" style={origin(x + shift, knee)}>
          <g clipPath={clip("lower")}>
            <g clipPath={clip(id)}>{skin}</g>
          </g>
        </g>
      </g>
    );
  }
  const knee = y + (215 - y) * 0.42;
  return (
    <span className="puppet" aria-hidden="true">
      <img className={"sprite sp" + kind} src={src} draggable="false" alt="" />
      <svg className="rig" viewBox="0 0 200 230" aria-hidden="true">
        <defs>
          <image id={key + "art"} href={src} width="200" height="230" preserveAspectRatio="xMidYMid meet" />
          <clipPath id={key + "left"}>
            <path d={left} />
          </clipPath>
          <clipPath id={key + "right"}>
            <path d={right} />
          </clipPath>
          <clipPath id={key + "upper"}>
            <rect width="200" height={knee + 4} />
          </clipPath>
          <clipPath id={key + "lower"}>
            <rect y={knee - 4} width="200" height="95" />
          </clipPath>
          <clipPath id={key + "torso"}>
            <path clipRule="evenodd" d={grid + left + right} />
          </clipPath>
          <clipPath id={key + "chest"}>
            <path clipRule="evenodd" d={grid + arm} />
          </clipPath>
          <clipPath id={key + "hand"}>
            <path d={arm} />
          </clipPath>
        </defs>
        <g className="undercoat" stroke={lining} strokeLinecap="round" strokeWidth={kind === 4 ? 32 : 22}>
          <path d={"M" + l + " " + (y - 5) + "v16M" + r + " " + (y - 5) + "v16"} />
        </g>
        {leg(r, "right", true)}
        {leg(l, "left", false)}
        <g className="trunk" style={origin((l + r) / 2, y)}>
          <ellipse cx={sx - 5} cy={sy + 1} rx="13" ry="15" fill={lining} />
          <g clipPath={clip("torso")}>
            <g clipPath={clip("chest")}>{skin}</g>
          </g>
          <g className="weapon" style={origin(sx, sy)}>
            <g clipPath={clip("hand")}>{skin}</g>
          </g>
        </g>
      </svg>
    </span>
  );
});
// Pattes, ailes et appuis des créatures dans un cadre carré de 130 unités.
const creatures: Record<number, [string, string, string, string]> = {
  6: [
    "hop",
    "M14 110L40 102 58 112 57 130H14Z",
    "M66 110L93 104 104 130H62Z",
    "M0 0H130V103L120 87 90 81 63 65 34 56 0 82Z",
  ],
  7: ["hover", "M0 40L30 53 38 86 0 87Z", "M97 70L130 47V84L96 92Z", "M33 0H103V44L50 53Z"],
  8: ["gallop", "M41 94L70 96 65 130H35Z", "M94 87L115 89 124 130H88Z", "M0 0H48L72 24 61 80 38 95 0 83Z"],
  9: ["stomp", "M16 90L38 89 31 130H0V99Z", "M48 91L68 95 65 130H40Z", "M81 63L129 55 130 130H81L74 96Z"],
  13: ["hop", "M18 98L45 96 41 130H14Z", "M73 105L91 100 107 130H67Z", "M0 0H24L31 92 14 95 0 91Z"],
  14: [
    "skitter",
    "M0 78L23 67 35 82 25 130H0Z",
    "M81 80L98 72 130 98V130H76Z",
    "M26 0H130V68L90 59 56 70 27 59Z",
  ],
  15: ["hover", "M46 96L72 95 65 130H36Z", "M77 91L100 97 108 130H68Z", "M79 0H130V74L104 65 92 79 82 56Z"],
  16: ["gallop", "M31 101L62 104 58 130H17Z", "M73 106L97 103 110 130H66Z", "M66 0H130V60L106 48 73 43Z"],
  17: ["gallop", "M28 94L56 97 53 130H12Z", "M60 99L82 96 83 130H53Z", "M96 0H130V75L93 79 84 54Z"],
  18: ["skitter", "M32 98L63 94 60 130H27Z", "M75 99L100 86 119 130H76Z", "M92 0H130V82L109 64 95 60Z"],
};
export const Creature = memo(function Creature({ kind, src }: { kind: number; src: string }) {
  const key = "beast" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [gait, a, b, c] = creatures[kind],
    paths = ["M0 0H130V130H0Z" + a + b + c, a, b, c];
  return (
    <span className={"puppet critter " + gait} aria-hidden="true">
      <img className={"sprite sp" + kind} src={src} draggable="false" alt="" />
      <svg className="rig" viewBox="0 0 130 130">
        <defs>
          <image id={key + "art"} href={src} width="130" height="130" preserveAspectRatio="xMidYMid meet" />
          {paths.map((d, i) => (
            <clipPath key={i} id={key + i}>
              <path clipRule="evenodd" d={d} />
            </clipPath>
          ))}
        </defs>
        {[2, 1, 0, 3].map((i) => (
          <g key={i} className={"limb" + i} clipPath={"url(#" + key + i + ")"}>
            <use href={"#" + key + "art"} />
          </g>
        ))}
      </svg>
    </span>
  );
});
