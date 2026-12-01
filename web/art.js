// Tell Mapper — drawn art (SVG strings): the 12 fruits, Mr. Whiskers, the water pistol.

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

// ---------------------------------------------------------------- Mr. Whiskers
// level 0 dry & smug · 1 damp & annoyed · 2 soaked & slicked · 3 drenched, towel on head.
// shock = the instant the water hits (fur puffs up).
export function catSVG(level, shock = false) {
  const id = nid("k");
  const wet = level >= 2 && !shock;
  const line = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
  const thin = `stroke="${INK}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"`;
  const furA = wet ? "#f39a4a" : "#ffb25e", furB = wet ? "#c4621c" : "#e7812a", stripe = wet ? "#9e4c12" : "#c9681a";
  const defs = `<defs>
    <radialGradient id="${id}f" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="${furA}"/><stop offset="1" stop-color="${furB}"/></radialGradient>
    <radialGradient id="${id}c" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3dcc0"/></radialGradient>
    <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3c7"/><stop offset="1" stop-color="#ff7fa0"/></linearGradient>
    <radialGradient id="${id}w" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#bff0ff"/><stop offset="1" stop-color="#58c4f0"/></radialGradient>
  </defs>`;

  const shadow = `<ellipse cx="58" cy="104" rx="40" ry="4.5" fill="${INK}" opacity=".18"/>`;
  const puddle = level >= 2 ? `<ellipse cx="58" cy="104" rx="${level === 3 ? 54 : 42}" ry="6.5" fill="url(#${id}w)" opacity=".9" ${thin}/>
    <ellipse cx="40" cy="104" rx="9" ry="2" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/><ellipse cx="80" cy="105" rx="6" ry="1.5" fill="none" stroke="#fff" stroke-width="1" opacity=".6"/>` : "";

  const tailUp = `<path d="M84 92 Q112 88 106 58 Q103 46 95 50" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/>
    <path d="M84 92 Q112 88 106 58 Q103 46 95 50" fill="none" stroke="url(#${id}f)" stroke-width="8.5" stroke-linecap="round"/>
    <path d="M105 68 l5 -1 M104 78 l5 1" stroke="${stripe}" stroke-width="2.4" stroke-linecap="round"/>`;
  const tailDown = `<path d="M84 98 Q104 100 114 104" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
    <path d="M84 98 Q104 100 114 104" fill="none" stroke="url(#${id}f)" stroke-width="6" stroke-linecap="round"/>`;
  const tail = wet ? tailDown : tailUp;

  // Body: smooth & fluffy when dry, slicked with drip points when wet, puffed spikes on shock.
  const body = shock
    ? `<path d="M30 102 L25 92 L31 89 L26 79 L34 77 L32 67 L42 69 L44 59 L52 65 L58 56 L63 65 L72 59 L74 69 L84 67 L82 77 L90 79 L85 89 L91 92 L86 102 Z" fill="url(#${id}f)" ${line}/>`
    : wet
      ? `<path d="M34 102 Q30 72 58 66 Q86 72 82 102 L78 106 L76 101 L70 106 L66 101 L58 107 L50 101 L46 106 L40 101 L36 106 Z" fill="url(#${id}f)" ${line}/>`
      : `<path d="M30 102 Q26 66 58 62 Q90 66 86 102 Q72 106 58 105 Q44 106 30 102 Z" fill="url(#${id}f)" ${line}/>`;
  const chest = `<path d="M47 102 Q44 80 58 76 Q72 80 69 102 Q58 104 47 102 Z" fill="url(#${id}c)" ${thin}/>`;
  const bodyStripes = `<path d="M36 82 q5 -2 8 1 M35 92 q5 -2 9 1 M81 82 q-5 -2 -8 1 M82 92 q-5 -2 -9 1" fill="none" stroke="${stripe}" stroke-width="2.4" stroke-linecap="round"/>`;
  const paws = `<ellipse cx="50" cy="102" rx="7" ry="4.5" fill="url(#${id}c)" ${line}/><ellipse cx="66" cy="102" rx="7" ry="4.5" fill="url(#${id}c)" ${line}/>
    <path d="M48 100 v3 M52 100 v3 M64 100 v3 M68 100 v3" stroke="${INK}" stroke-width="1" opacity=".6"/>`;

  // Ears: perky when dry, flattened sideways when wet or angry.
  const flat = level >= 1 && !shock;
  const earL = flat ? `<path d="M30 44 L14 30 L36 30 Z" fill="url(#${id}f)" ${line}/><path d="M28 39 L20 32 L32 32 Z" fill="url(#${id}e)"/>`
    : `<path d="M33 40 L30 12 L48 26 Z" fill="url(#${id}f)" ${line}/><path d="M35 34 L34 19 L44 27 Z" fill="url(#${id}e)"/>`;
  const earR = flat ? `<path d="M86 44 L102 30 L80 30 Z" fill="url(#${id}f)" ${line}/><path d="M88 39 L96 32 L84 32 Z" fill="url(#${id}e)"/>`
    : `<path d="M83 40 L86 12 L68 26 Z" fill="url(#${id}f)" ${line}/><path d="M81 34 L82 19 L72 27 Z" fill="url(#${id}e)"/>`;

  const head = wet
    ? `<path d="M30 44 Q30 20 58 20 Q86 20 86 44 Q86 62 70 66 L67 71 L63 66 L58 71 L53 66 L49 71 L46 66 Q30 62 30 44 Z" fill="url(#${id}f)" ${line}/>`
    : `<path d="M28 46 Q26 20 58 19 Q90 20 88 46 Q92 56 84 58 Q78 68 58 68 Q38 68 32 58 Q24 56 28 46 Z" fill="url(#${id}f)" ${line}/>`;
  const headStripes = `<path d="M52 22 q2 5 0 9 M58 21 q2 6 0 10 M64 22 q2 5 0 9" fill="none" stroke="${stripe}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M30 48 l7 1 M30 53 l6 -0.5 M86 48 l-7 1 M86 53 l-6 -0.5" stroke="${stripe}" stroke-width="2" stroke-linecap="round"/>`;
  const muzzle = `<path d="M47 58 Q47 50 58 50 Q69 50 69 58 Q69 65 58 65 Q47 65 47 58 Z" fill="url(#${id}c)" ${thin}/>`;

  const glossyEye = (x, y, r, pupil, lid = 0) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.05}" fill="#d9f27a" ${thin}/>
    <ellipse cx="${x}" cy="${y + 0.5}" rx="${pupil}" ry="${r * 0.85}" fill="${INK}"/>
    <circle cx="${x - r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.28}" fill="#fff"/>
    ${lid ? `<path d="M${x - r - 1} ${y - r + lid} Q${x} ${y - r - 1 + lid} ${x + r + 1} ${y - r + lid} L${x + r + 1} ${y - r - 3} L${x - r - 1} ${y - r - 3} Z" fill="url(#${id}f)" stroke="${INK}" stroke-width="1.6"/>` : ""}`;
  let eyes;
  if (shock) eyes = `${glossyEye(46, 42, 7.5, 1.3)}${glossyEye(70, 42, 7.5, 1.3)}`;
  else if (level === 0) eyes = `<path d="M39 44 Q46 37 53 44 M63 44 Q70 37 77 44" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M40 43 l-2.5 -2 M76 43 l2.5 -2" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  else if (level === 1) eyes = `${glossyEye(46, 44, 5.5, 2.2, 4.5)}${glossyEye(70, 44, 5.5, 2.2, 4.5)}`;
  else eyes = `${glossyEye(46, 45, 5.2, 2, 3)}${glossyEye(70, 45, 5.2, 2, 3)}
    <path d="M38 36 L53 41 M78 36 L63 41" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`;

  const nose = `<path d="M54.5 53.5 Q58 51 61.5 53.5 Q61 57 58 58.5 Q55 57 54.5 53.5 Z" fill="#ff8fab" ${thin}/><ellipse cx="56.8" cy="53.6" rx="1.3" ry=".7" fill="#fff" opacity=".8"/>`;
  const mouth = shock
    ? `<path d="M51 61 Q58 74 65 61 Z" fill="#7a1f2a" ${thin}/><path d="M53 62 l1.5 3 l1.5 -3 M60 62 l1.5 3 l1.5 -3" fill="#fff"/>`
    : level >= 2 ? `<path d="M51 63 Q58 59 65 63" fill="none" ${line}/>`
      : level === 1 ? `<path d="M53 61.5 L63 61.5" fill="none" ${line}/>`
        : `<path d="M52 60 Q55 63.5 58 60 Q61 63.5 64 60" fill="none" ${line}/>`;
  const whiskers = `<path d="M45 57 Q32 53 18 54 M45 60 Q32 60 19 63 M71 57 Q84 53 98 54 M71 60 Q84 60 97 63" fill="none" stroke="#3a3340" stroke-width="1.1" stroke-linecap="round"/>`;

  const sheen = level >= 1 && !shock
    ? `<path d="M38 30 Q44 24 52 23" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/>
       <path d="M36 74 Q40 70 46 69" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="${level >= 2 ? 0.55 : 0.3}"/>` : "";
  const drips = level >= 1 && !shock
    ? [[34, 48], [82, 48], [40, 70], [78, 74], [58, 70], [30, 90]].slice(0, level * 2)
        .map(([x, y], i) => `<path class="drip d${i}" d="M${x} ${y} q-3.6 6 0 8 q3.6 -2 0 -8 Z" fill="url(#${id}w)" ${thin}/>`).join("")
    : "";
  const towel = level === 3 && !shock
    ? `<path d="M24 40 Q24 8 58 8 Q92 8 92 40 L95 62 Q90 64 86 60 L84 38 Q80 22 58 22 Q36 22 32 38 L30 60 Q26 64 21 62 Z" fill="#fffaf0" ${line}/>
       <path d="M27 30 Q58 2 89 30" fill="none" stroke="#ff8bd8" stroke-width="4"/><path d="M25 36 Q58 8 91 36" fill="none" stroke="#2fbf71" stroke-width="2.6"/>
       <path d="M44 14 Q48 20 46 24 M70 14 Q66 20 68 24" fill="none" stroke="#e5d8c4" stroke-width="2"/>
       <path d="M21 62 l1 4 M25 63 l0 4 M91 62 l-1 4 M95 61 l0 4" stroke="#e5d8c4" stroke-width="1.6" stroke-linecap="round"/>` : "";
  const splash = shock
    ? `<g class="splash">${[[104, 34, 4.2], [108, 50, 3.4], [100, 20, 3], [96, 64, 3.6], [112, 40, 2.4], [92, 12, 2.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}w)" ${thin}/>`).join("")}</g>`
    : "";

  return `<svg class="cat-art" viewBox="0 0 124 112" aria-hidden="true">${defs}${shadow}${puddle}${tail}${body}${chest}${bodyStripes}${paws}${earL}${earR}${head}${headStripes}${muzzle}${eyes}${nose}${mouth}${whiskers}${sheen}${towel}${drips}${splash}</svg>`;
}

// ---------------------------------------------------------------- the water pistol
export function pistolSVG() {
  const id = nid("p");
  const line = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`;
  return `<svg class="pistol-art" viewBox="0 0 70 48" aria-hidden="true">
    <defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff0c2"/><stop offset="1" stop-color="#22b87c"/></linearGradient>
    <radialGradient id="${id}t" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#bff0ff"/><stop offset="1" stop-color="#3aaee0"/></radialGradient></defs>
    <path d="M8 16 L46 16 Q50 16 50 20 L50 25 L8 25 Q5 25 5 20.5 Q5 16 8 16 Z" fill="url(#${id}g)" ${line}/>
    <rect x="0" y="17.5" width="7" height="6" rx="1.5" fill="#ff8bd8" ${line}/>
    <path d="M30 25 L46 25 L53 44 Q53 46 51 46 L40 46 Q38 46 37.6 44 Z" fill="url(#${id}g)" ${line}/>
    <path d="M32 25 Q32 34 26 34 L24 34" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="55" cy="14" r="11" fill="url(#${id}t)" ${line}/>
    <path d="M50 10 Q53 6 58 7" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>
    <path d="M12 19 L44 19" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>
  </svg>`;
}
