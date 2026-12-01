// Tell Mapper — drawn art (SVG strings): the 12 fruit tiles.

const INK = "#151018";
const PAPER = "#fffdf6";
let uid = 0;
const nid = (p) => `${p}${++uid}`;

// ---------------------------------------------------------------- fruit tiles
// A fruit on a card-shaped tile (viewBox 100×140): tinted by its colour group, the fruit
// drawn with shading and a highlight, and its name underneath so nobody has to guess.
const TINT = { red: "#fff0ef", yellow: "#fff8dc", green: "#eefaf0", orange: "#fff1e4", purple: "#f5effc" };
const EDGE = { red: "#d1203a", yellow: "#e0a800", green: "#2f9b55", orange: "#ef7a1f", purple: "#7b3fb8" };

const grad = (id, kind, stops, attrs = "") => `<${kind}Gradient id="${id}" ${attrs}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</${kind}Gradient>`;
const shine = (cx, cy, rx, ry, rot = -25) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="#fff" opacity=".55"/>`;
const LEAF = "#3cae62", LEAF_D = "#1d7a46", STALK = "#7a4a22";
const leaf = (d, id) => `<path d="${d}" fill="url(#${id}lf)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;

const FRUIT_ART = {
  apple: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#ff6b6b"], [0.6, "#e3263b"], [1, "#9e1022"]], 'cx="38%" cy="35%" r="75%"')}</defs>
    <path d="M50 44 C38 32 20 38 21 60 C22 82 37 100 50 95 C63 100 78 82 79 60 C80 38 62 32 50 44 Z" fill="url(#${id}a)" ${L}/>
    <path d="M50 44 Q52 32 57 25" fill="none" stroke="${STALK}" stroke-width="3.5" stroke-linecap="round"/>
    ${leaf("M55 32 Q68 22 75 30 Q66 39 55 32 Z", id)}${shine(35, 56, 6, 10)}`,
  strawberry: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#ff5a6a"], [1, "#c0122c"]], 'cx="40%" cy="35%" r="75%"')}</defs>
    <path d="M50 99 C33 88 21 68 23 54 C25 42 39 39 50 43 C61 39 75 42 77 54 C79 68 67 88 50 99 Z" fill="url(#${id}a)" ${L}/>
    ${[[38, 56], [50, 54], [62, 56], [33, 68], [45, 66], [57, 66], [68, 68], [40, 78], [52, 77], [62, 79], [47, 88], [56, 88]]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.4" ry="2.2" fill="#ffe14d" stroke="#a8761a" stroke-width=".6"/>`).join("")}
    ${leaf("M30 46 L38 36 L44 44 L50 30 L56 44 L62 36 L70 46 Q60 52 50 47 Q40 52 30 46 Z", id)}${shine(34, 58, 4, 8)}`,
  cherries: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#ff5a6a"], [0.7, "#b5122a"], [1, "#6e0818"]], 'cx="35%" cy="35%" r="75%"')}</defs>
    <path d="M37 72 Q42 46 57 28 M63 70 Q61 48 57 28" fill="none" stroke="${STALK}" stroke-width="3" stroke-linecap="round"/>
    ${leaf("M57 29 Q70 18 78 26 Q68 35 57 29 Z", id)}
    <circle cx="36" cy="80" r="14" fill="url(#${id}a)" ${L}/><circle cx="64" cy="78" r="14" fill="url(#${id}a)" ${L}/>
    ${shine(31, 75, 3, 5)}${shine(59, 73, 3, 5)}`,
  banana: (id, L) => `<defs>${grad(`${id}a`, "linear", [[0, "#fff19a"], [0.6, "#ffd23f"], [1, "#e0a800"]], 'x1="0" y1="0" x2="0" y2="1"')}</defs>
    <path d="M24 40 Q22 78 54 90 Q72 96 84 86 Q86 82 82 80 Q62 86 46 72 Q34 60 32 40 Z" fill="url(#${id}a)" ${L}/>
    <path d="M30 44 Q31 70 52 82" fill="none" stroke="#c9900a" stroke-width="1.6" opacity=".8"/>
    <path d="M24 40 L26 32 L32 33 L32 40 Z" fill="#7a4a22" ${L}/><circle cx="84" cy="84" r="2.6" fill="#4a2a12"/>
    ${shine(36, 62, 3, 10, -30)}`,
  lemon: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#fff6a8"], [0.6, "#ffdf33"], [1, "#d9b100"]], 'cx="40%" cy="35%" r="75%"')}</defs>
    <path d="M20 66 Q16 62 21 58 Q28 38 50 38 Q72 38 79 58 Q84 62 80 66 Q73 90 50 90 Q27 90 20 66 Z" fill="url(#${id}a)" ${L}/>
    ${[[36, 52], [46, 48], [58, 50], [66, 58], [40, 64], [54, 62], [62, 72], [44, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#c9a000"/>`).join("")}
    ${shine(36, 54, 5, 9)}`,
  pineapple: (id, L) => `<defs>${grad(`${id}a`, "linear", [[0, "#ffd75a"], [0.6, "#f0a822"], [1, "#b8700e"]], 'x1="0" y1="0" x2="1" y2="1"')}
      <clipPath id="${id}c"><ellipse cx="50" cy="78" rx="21" ry="25"/></clipPath></defs>
    <path d="M50 56 L36 30 L46 40 L44 18 L50 34 L56 18 L54 40 L64 30 Z" fill="url(#${id}lf)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M50 56 L28 38 L42 46 M50 56 L72 38 L58 46" fill="url(#${id}lf)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="50" cy="78" rx="21" ry="25" fill="url(#${id}a)" ${L}/>
    <g clip-path="url(#${id}c)" stroke="#8a520a" stroke-width="1.5" opacity=".75">
      ${[-30, -18, -6, 6, 18, 30].map((o) => `<path d="M${20 + o} 50 L${80 + o} 110 M${80 - o} 50 L${20 - o} 110"/>`).join("")}</g>
    <ellipse cx="50" cy="78" rx="21" ry="25" fill="none" ${L}/>${shine(40, 70, 3, 8)}`,
  pear: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#d8f27a"], [0.6, "#8fcf3c"], [1, "#4f8f1f"]], 'cx="40%" cy="45%" r="75%"')}</defs>
    <path d="M50 34 C41 34 42 50 39 57 C28 64 24 78 28 87 C34 99 66 99 72 87 C76 78 72 64 61 57 C58 50 59 34 50 34 Z" fill="url(#${id}a)" ${L}/>
    <path d="M50 34 Q51 26 55 20" fill="none" stroke="${STALK}" stroke-width="3.2" stroke-linecap="round"/>
    ${leaf("M53 26 Q64 16 72 23 Q63 31 53 26 Z", id)}${shine(38, 74, 5, 9)}`,
  watermelon: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#7ad46f"], [0.7, "#2f9b45"], [1, "#16602a"]], 'cx="40%" cy="35%" r="80%"')}
      <clipPath id="${id}c"><ellipse cx="50" cy="66" rx="32" ry="26"/></clipPath></defs>
    <ellipse cx="50" cy="66" rx="32" ry="26" fill="url(#${id}a)" ${L}/>
    <g clip-path="url(#${id}c)" fill="none" stroke="#0f4a1f" stroke-width="4" stroke-linecap="round">
      ${[28, 40, 52, 64, 76].map((x) => `<path d="M${x} 36 q-5 8 0 15 q5 8 0 15 q-5 8 0 15 q5 8 0 15"/>`).join("")}</g>
    <ellipse cx="50" cy="66" rx="32" ry="26" fill="none" ${L}/>
    <path d="M50 40 Q52 34 56 32" fill="none" stroke="${STALK}" stroke-width="2.5" stroke-linecap="round"/>${shine(34, 54, 6, 9, -35)}`,
  lime: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#c9f27a"], [0.6, "#6cc22f"], [1, "#2f7f1a"]], 'cx="40%" cy="35%" r="75%"')}</defs>
    <circle cx="50" cy="66" r="25" fill="url(#${id}a)" ${L}/><path d="M74 63 q5 3 0 7" fill="#6cc22f" ${L}/>
    ${[[38, 56], [50, 52], [60, 58], [42, 70], [56, 72], [48, 82]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#2f7f1a"/>`).join("")}
    ${leaf("M50 41 Q58 30 66 34 Q60 43 50 41 Z", id)}${shine(40, 58, 5, 8)}`,
  orange: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#ffc27a"], [0.6, "#ff8c1a"], [1, "#d25d00"]], 'cx="40%" cy="35%" r="75%"')}</defs>
    <circle cx="50" cy="66" r="27" fill="url(#${id}a)" ${L}/>
    ${[[38, 54], [50, 50], [62, 55], [36, 68], [48, 64], [60, 68], [44, 80], [56, 80], [66, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#c45200" opacity=".7"/>`).join("")}
    <path d="M50 39 Q51 34 54 32" fill="none" stroke="${STALK}" stroke-width="2.5" stroke-linecap="round"/>
    ${leaf("M53 34 Q64 24 72 30 Q63 39 53 34 Z", id)}${shine(38, 56, 6, 9)}`,
  peach: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#ffd9a0"], [0.5, "#ffa36b"], [1, "#e0485f"]], 'cx="40%" cy="40%" r="80%"')}</defs>
    <path d="M50 42 C29 37 21 58 25 72 C29 90 45 96 50 96 C55 96 71 90 75 72 C79 58 71 37 50 42 Z" fill="url(#${id}a)" ${L}/>
    <path d="M50 44 Q42 66 50 94" fill="none" stroke="#c0485a" stroke-width="2" opacity=".8"/>
    <path d="M50 42 Q51 36 54 33" fill="none" stroke="${STALK}" stroke-width="2.5" stroke-linecap="round"/>
    ${leaf("M53 35 Q64 26 72 31 Q63 40 53 35 Z", id)}${shine(35, 60, 5, 8)}
    <g fill="#fff" opacity=".5">${[[30, 70], [34, 80], [62, 62], [66, 74], [58, 86]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8"/>`).join("")}</g>`,
  grapes: (id, L) => `<defs>${grad(`${id}a`, "radial", [[0, "#c79bff"], [0.6, "#8a3fd1"], [1, "#4f1a8a"]], 'cx="35%" cy="35%" r="75%"')}</defs>
    <path d="M50 40 Q50 32 54 26" fill="none" stroke="${STALK}" stroke-width="3" stroke-linecap="round"/>
    ${leaf("M53 30 Q66 20 74 27 Q65 36 53 30 Z", id)}
    ${[[38, 48], [50, 46], [62, 48], [32, 60], [44, 60], [56, 60], [68, 60], [38, 72], [50, 72], [62, 72], [44, 84], [56, 84], [50, 95]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="url(#${id}a)" stroke="${INK}" stroke-width="2"/><circle cx="${x - 2.5}" cy="${y - 2.5}" r="1.8" fill="#fff" opacity=".6"/>`).join("")}`,
};

export function fruitSVG(f) {
  const id = nid("f");
  const L = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
  const tint = TINT[f.colour], edge = EDGE[f.colour];
  const defs = `<defs>${grad(`${id}lf`, "linear", [[0, "#6fd889"], [1, LEAF_D]], 'x1="0" y1="0" x2="1" y2="1"')}</defs>`;
  let dots = "";
  for (let y = 24; y < 106; y += 14) for (let x = 22 + ((y / 14) % 2) * 7; x < 86; x += 14) dots += `<circle cx="${x}" cy="${y}" r="1.3" fill="${edge}" opacity=".12"/>`;
  return `<svg class="card-art" viewBox="0 0 100 140" aria-hidden="true">${defs}
    <rect x="9" y="9" width="82" height="100" rx="8" fill="${tint}"/>${dots}
    <ellipse cx="50" cy="101" rx="26" ry="4" fill="${INK}" opacity=".12"/>
    ${FRUIT_ART[f.id](id, L)}
    <rect x="9" y="9" width="82" height="100" rx="8" fill="none" stroke="${edge}" stroke-width="1.6"/>
    <text x="50" y="127" text-anchor="middle" font-family="Bungee, Impact, 'Arial Black', sans-serif" font-size="${f.name.length > 8 ? 10 : 12}" fill="${INK}">${f.name.toUpperCase()}</text>
  </svg>`;
}
