// Tell Mapper — drawn art (SVG strings): court cards, Mr. Whiskers, the water pistol.
// Original designs. Each suit has its own robe, trim, hair and prop so all 12 cards differ.

const INK = "#151018";
const PAPER = "#fffdf6";
let uid = 0;
const nid = (p) => `${p}${++uid}`;

const SUIT = {
  "♥": { ink: "#d1203a", robe: "#d1203a", robeDark: "#8f1022", trim: "#ffd23f", hair: "#b4532a", hairDark: "#7c3415", tint: "#fff0f0", prop: "rose" },
  "♦": { ink: "#d1203a", robe: "#f07a2f", robeDark: "#b54313", trim: "#ffd23f", hair: "#e9b54c", hairDark: "#b7832a", tint: "#fff4e8", prop: "sceptre" },
  "♣": { ink: INK, robe: "#2a2731", robeDark: "#0c0b10", trim: "#2fbf71", hair: "#6b4426", hairDark: "#3f2614", tint: "#eef8f1", prop: "clover" },
  "♠": { ink: INK, robe: "#2f2c38", robeDark: "#0d0c12", trim: "#cfd4dc", hair: "#24222a", hairDark: "#09080c", tint: "#f2f2f6", prop: "sword" },
};
export const suitInk = (s) => SUIT[s].ink;

// ---------------------------------------------------------------- court cards
// A full card face (viewBox 100×140): inner frame with a faint suit pattern, stacked
// corner indices, and a shaded portrait clipped to the frame.
export function cardSVG(c) {
  const S = SUIT[c.s];
  const id = nid("c");
  const line = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;
  const thin = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;

  const defs = `<defs>
    <clipPath id="${id}f"><rect x="15" y="17" width="70" height="106" rx="5"/></clipPath>
    <radialGradient id="${id}sk" cx="45%" cy="38%" r="70%"><stop offset="0" stop-color="#ffe6cf"/><stop offset="1" stop-color="#f0b48a"/></radialGradient>
    <linearGradient id="${id}rb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${S.robe}"/><stop offset="1" stop-color="${S.robeDark}"/></linearGradient>
    <linearGradient id="${id}au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a6"/><stop offset=".55" stop-color="#ffcf2e"/><stop offset="1" stop-color="#d99a00"/></linearGradient>
    <linearGradient id="${id}hr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${S.hair}"/><stop offset="1" stop-color="${S.hairDark}"/></linearGradient>
  </defs>`;

  // Frame + faint suit pattern
  let pattern = "";
  for (let y = 26; y < 124; y += 14) for (let x = 22 + ((y / 14) % 2) * 7; x < 86; x += 14) pattern += `<text x="${x}" y="${y}" font-size="8" text-anchor="middle" fill="${S.ink}" opacity=".07">${c.s}</text>`;
  const frame = `<rect x="15" y="17" width="70" height="106" rx="5" fill="${S.tint}"/>${pattern}`;
  const frameLines = `<rect x="15" y="17" width="70" height="106" rx="5" fill="none" stroke="${S.ink}" stroke-width="1.6"/>
    <rect x="17.5" y="19.5" width="65" height="101" rx="3.5" fill="none" stroke="${S.trim === "#cfd4dc" ? "#9aa1ad" : S.trim}" stroke-width="1"/>`;
  const corner = (rot) => `<g ${rot ? `transform="rotate(180 50 70)"` : ""} font-family="Bungee, Impact, 'Arial Black', sans-serif" text-anchor="middle" fill="${S.ink}">
      <text x="8.2" y="15" font-size="12">${c.r}</text><text x="8.2" y="27" font-size="11">${c.s}</text></g>`;

  // Robe (shoulders), trim and chest emblem
  const robe = `<path d="M10 128 Q12 96 50 90 Q88 96 90 128 Z" fill="url(#${id}rb)" ${line}/>
    <path d="M30 95 Q50 112 70 95" fill="none" stroke="${S.trim}" stroke-width="4.5"/>
    <path d="M30 95 Q50 112 70 95" fill="none" ${thin} opacity=".6"/>
    <circle cx="50" cy="112" r="6.5" fill="${S.trim}" ${thin}/>
    <text x="50" y="115.6" font-size="9" text-anchor="middle" fill="${S.ink === INK ? INK : S.ink}">${c.s}</text>`;
  const lattice = c.s === "♦"
    ? `<path d="M14 118 L26 104 L38 118 L50 104 L62 118 L74 104 L86 118 M20 128 L32 114 L44 128 L56 114 L68 128 L80 114" fill="none" stroke="${S.trim}" stroke-width="1.2" opacity=".7"/>` : "";

  // Face (shared), then rank-specific parts
  const face = `<ellipse cx="50" cy="62" rx="15.5" ry="17.5" fill="url(#${id}sk)" ${line}/>
    <ellipse cx="38.5" cy="68" rx="3.6" ry="2.4" fill="#ff7f9a" opacity=".35"/><ellipse cx="61.5" cy="68" rx="3.6" ry="2.4" fill="#ff7f9a" opacity=".35"/>
    <ellipse cx="44" cy="60" rx="2.6" ry="3" fill="#fff"/><ellipse cx="56" cy="60" rx="2.6" ry="3" fill="#fff"/>
    <circle cx="44.4" cy="60.6" r="1.8" fill="${INK}"/><circle cx="56.4" cy="60.6" r="1.8" fill="${INK}"/>
    <circle cx="45" cy="59.8" r=".6" fill="#fff"/><circle cx="57" cy="59.8" r=".6" fill="#fff"/>
    <path d="M50 62 Q48.6 66.5 50.6 67" fill="none" stroke="#c98a63" stroke-width="1.3" stroke-linecap="round"/>`;
  const brows = (y, tilt = 0) => `<path d="M40.5 ${y + tilt} Q44 ${y - 2} 47.5 ${y}" fill="none" stroke="${S.hairDark}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M52.5 ${y} Q56 ${y - 2} 59.5 ${y + tilt}" fill="none" stroke="${S.hairDark}" stroke-width="1.8" stroke-linecap="round"/>`;

  let behind = "", front = "";
  if (c.r === "K") {
    const ermine = `<path d="M24 98 Q50 86 76 98 L76 104 Q50 94 24 104 Z" fill="#fffaf0" ${thin}/>
      ${[30, 38, 46, 54, 62, 70].map((x, i) => `<path d="M${x} ${99 - (i % 2)} l1.2 2.6 l-2.4 0 z" fill="${INK}"/>`).join("")}`;
    behind = `<path d="M33 56 Q33 44 50 43 Q67 44 67 56 L67 64 L33 64 Z" fill="url(#${id}hr)" ${line}/>`;
    front = `${ermine}
      <path d="M35 66 Q35 90 50 93 Q65 90 65 66 Q60 75 50 75 Q40 75 35 66 Z" fill="url(#${id}hr)" ${line}/>
      <path d="M43 70.5 Q46.5 68 50 70 Q53.5 68 57 70.5 Q53.5 73 50 71.5 Q46.5 73 43 70.5 Z" fill="${S.hairDark}" ${thin}/>
      <path d="M44 80 q6 4 12 0" fill="none" stroke="${S.hairDark}" stroke-width="1" opacity=".6"/>
      ${brows(55, 1)}
      <path d="M32 47 L33 27 L41.5 37 L50 22 L58.5 37 L67 27 L68 47 Z" fill="url(#${id}au)" ${line}/>
      <path d="M33 43 L67 43" stroke="${INK}" stroke-width="1.2" opacity=".5"/>
      <circle cx="50" cy="38" r="3.2" fill="${S.ink === INK ? S.trim : S.ink}" ${thin}/><circle cx="49" cy="37" r="1" fill="#fff" opacity=".8"/>
      <circle cx="33" cy="27" r="1.8" fill="#fff6c9" ${thin}/><circle cx="50" cy="22" r="1.8" fill="#fff6c9" ${thin}/><circle cx="67" cy="27" r="1.8" fill="#fff6c9" ${thin}/>`;
  } else if (c.r === "Q") {
    behind = `<path d="M33 58 Q30 38 50 38 Q70 38 67 58 Q72 80 78 96 Q66 98 62 86 L38 86 Q34 98 22 96 Q28 80 33 58 Z" fill="url(#${id}hr)" ${line}/>`;
    front = `<path d="M34.5 56 Q36 42 50 43 Q64 42 65.5 56 Q60 48 50 49.5 Q40 48 34.5 56 Z" fill="url(#${id}hr)" ${line}/>
      ${brows(55)}
      <path d="M45.5 71 Q50 74.5 54.5 71 Q50 72.4 45.5 71 Z" fill="#d1203a" stroke="#8f1022" stroke-width="1"/>
      <circle cx="34.6" cy="68" r="1.9" fill="#fff6c9" ${thin}/><circle cx="65.4" cy="68" r="1.9" fill="#fff6c9" ${thin}/>
      ${[[39, 92.5], [43.5, 95.2], [48, 96.6], [52.5, 96.6], [57, 95.2], [61.5, 92.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#fffaf0" stroke="${INK}" stroke-width=".9"/><circle cx="${x - 0.6}" cy="${y - 0.6}" r=".55" fill="#fff"/>`).join("")}
      <path d="M38 44 L40 32 L45 38 L50 29 L55 38 L60 32 L62 44 Z" fill="url(#${id}au)" ${line}/>
      <circle cx="40" cy="31.5" r="1.7" fill="#fffaf0" ${thin}/><circle cx="50" cy="28.5" r="1.9" fill="#fffaf0" ${thin}/><circle cx="60" cy="31.5" r="1.7" fill="#fffaf0" ${thin}/>
      <circle cx="50" cy="39.5" r="2.2" fill="${S.ink === INK ? S.trim : S.ink}" ${thin}/>`;
  } else {
    behind = `<path d="M34 54 Q30 64 34 72 M66 54 Q70 64 66 72" fill="none" stroke="url(#${id}hr)" stroke-width="7" stroke-linecap="round"/>`;
    front = `<path d="M43 70 Q50.5 75.5 57.5 68.5" fill="none" ${line}/>
      ${brows(55.5, -0.5)}
      <path d="M33 30 Q50 21 67 30 Q73 38 69 48 L31 48 Q27 38 33 30 Z" fill="url(#${id}rb)" ${line}/>
      <path d="M30.5 46.5 L69.5 46.5" stroke="${S.trim}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M30.5 46.5 L69.5 46.5" ${thin} opacity=".5"/>
      <path d="M62 34 Q80 20 79 6 Q73 12 70 20 Q66 27 58 33 Z" fill="${S.trim}" ${line}/>
      <path d="M61 31 Q72 22 77 10" fill="none" stroke="${INK}" stroke-width="1" opacity=".5"/>
      <circle cx="40" cy="46.5" r="2.4" fill="${S.ink === INK ? S.trim : S.ink}" ${thin}/>`;
  }

  // Suit prop, held by the right shoulder (viewer's right)
  const props = {
    rose: `<path d="M74 122 Q72 106 76 96" fill="none" stroke="#2f8f4e" stroke-width="2.2"/>
      <path d="M74 108 q-6 -3 -6 -8 q5 1 6 8 Z" fill="#3cae62" ${thin}/>
      <path d="M70.5 95 Q70 87 76.5 86.5 Q83 87 82.5 95 Q79 99.5 76.5 99.5 Q74 99.5 70.5 95 Z" fill="#c81d36" ${thin}/>
      <path d="M72.5 92 Q73 88 76.5 88 Q80 88 80.5 92 Q78 95 76.5 95 Q75 95 72.5 92 Z" fill="#ef4560" stroke="#8f1022" stroke-width=".9"/>
      <path d="M74.6 91 Q76.5 89 78.4 91 Q76.5 92.6 74.6 91 Z" fill="#ff8fa3"/>
      <path d="M71 94.5 Q76.5 98 82 94.5" fill="none" stroke="#8f1022" stroke-width=".9"/>`,
    sceptre: `<path d="M76 124 L77 92" stroke="url(#${id}au)" stroke-width="3.4" stroke-linecap="round"/><path d="M76 124 L77 92" ${thin} fill="none" opacity=".5"/>
      <path d="M77 80 L83 87 L77 94 L71 87 Z" fill="#7fe0ff" ${thin}/><path d="M77 80 L77 94 M71 87 L83 87" stroke="#fff" stroke-width=".9" opacity=".8"/>`,
    clover: `<path d="M75 124 Q74 108 77 97" fill="none" stroke="#2f8f4e" stroke-width="2.2"/>
      <circle cx="77" cy="88.5" r="4.4" fill="#2fbf71" ${thin}/><circle cx="72.6" cy="94" r="4.4" fill="#2fbf71" ${thin}/><circle cx="81.4" cy="94" r="4.4" fill="#2fbf71" ${thin}/>
      <circle cx="77" cy="93" r="1.4" fill="#1d7a46"/>`,
    sword: `<path d="M79 75 L74 120" stroke="#e8ebf0" stroke-width="3.6" stroke-linecap="round"/><path d="M79 75 L74 120" stroke="${INK}" stroke-width="1" fill="none" opacity=".6"/>
      <path d="M69 108 L81 110" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M74.5 114 q-4 5 0 9 q4 -4 0 -9 Z" fill="${INK}"/>`,
  };

  const portrait = `<g clip-path="url(#${id}f)">${behind}${robe}${lattice}${face}${front}${props[S.prop]}</g>`;
  return `<svg class="card-art" viewBox="0 0 100 140" aria-hidden="true">${defs}${frame}${portrait}${frameLines}${corner(false)}${corner(true)}</svg>`;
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
