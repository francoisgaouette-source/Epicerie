// Les illustrations de « Ce soir, Catherine a trouvé » : des dessins (SVG), jamais de fausses photos.
// Usage, depuis la racine du dépôt : node recettes/illustrations.js   → écrit web/recettes-img/*.svg
// Le hasard est fixé par recette : le même dessin sort à chaque fois.
const fs = require("fs"), path = require("path");
let g = 1;
const h = () => (g = (g * 16807) % 2147483647) / 2147483647, ent = (a, b) => a + h() * (b - a), un = (t) => t[Math.floor(h() * t.length)];
const f = (x) => Number(x.toFixed(1));
const T = (x, y, r, c, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r)}) scale(${f(s * 100) / 100})">${c}</g>`;
const CX = 400, CY = 250;
// n points répartis dans un disque, sans se chevaucher (distance d)
function semer(n, R, d, cx = CX, cy = CY, aplat = 1) {
  const P = []; let k = 0;
  while (P.length < n && k++ < 9000) { const a = h() * 6.2832, r = R * Math.sqrt(h()), x = cx + r * Math.cos(a), y = cy + r * Math.sin(a) * aplat; if (P.every((p) => Math.hypot(p[0] - x, p[1] - y) > d)) P.push([x, y]); }
  return P;
}
const table = (fond, linge) => `<rect width="800" height="500" fill="${fond}"/><g transform="translate(690 70) rotate(24)"><rect x="-150" y="-190" width="300" height="420" rx="6" fill="#FFF9EE"/>${[-120, -104, 88, 104].map((x) => `<rect x="${x}" y="-190" width="8" height="420" fill="${linge}"/>`).join("")}<rect x="-150" y="170" width="300" height="10" fill="${linge}"/></g>`;
const ombre = (r, dy = 14) => `<ellipse cx="${CX + 8}" cy="${CY + dy}" rx="${r + 6}" ry="${r + 4}" fill="#1D1B18" opacity=".16"/>`;
const assiette = (r = 212) => ombre(r) + `<circle cx="${CX}" cy="${CY}" r="${r}" fill="#FFFDF8"/><circle cx="${CX}" cy="${CY}" r="${r - 5}" fill="none" stroke="#E6DCC8" stroke-width="2"/><circle cx="${CX}" cy="${CY}" r="${r * 0.76}" fill="#F7F0E2"/><circle cx="${CX}" cy="${CY}" r="${r * 0.73}" fill="#FCF8EF"/>`;
const bol = (bord, dedans, r = 212) => ombre(r, 18) + `<circle cx="${CX}" cy="${CY}" r="${r}" fill="${bord}"/><circle cx="${CX}" cy="${CY}" r="${r - 7}" fill="#fff" opacity=".14"/><circle cx="${CX}" cy="${CY}" r="${r - 20}" fill="#1D1B18" opacity=".22"/><circle cx="${CX}" cy="${CY + 4}" r="${r - 24}" fill="${dedans}"/>`;
const fourchette = (x, y, r) => T(x, y, r, `<g fill="#8E8A80"><rect x="-7" y="-20" width="14" height="190" rx="7"/><path d="M-24-130h9v62h7v-62h16v62h7v-62h9v78q0 34-24 40-24-6-24-40z"/></g>`);
const couteau = (x, y, r) => T(x, y, r, `<g fill="#8E8A80"><rect x="-8" y="20" width="16" height="150" rx="8"/><path d="M-8 20v-150q26 14 24 90l-2 60z"/></g>`);
const citron = (x, y, r, s = 1) => T(x, y, r, `<circle r="36" fill="#E9B91F"/><circle r="31" fill="#FFF3C0"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a})" d="M0-4L9-25Q0-30-9-25Z" fill="#F6D14B"/>`).join("")}`, s);
const anneau = (x, y, s) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(6 * s)}" fill="#EAF3CF" stroke="#6E9A3C" stroke-width="${f(3.6 * s)}"/>`;
const feuille = (x, y, r, s, c = "#5E8238", n = "#86A85B") => T(x, y, r, `<path d="M0 34C-26 18-26-18 0-40 26-18 26 18 0 34Z" fill="${c}"/><path d="M0 40V-28M0 8L-12-6M0 8L12-6M0-10L-9-20M0-10L9-20" stroke="${n}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`, s);
const herbe = (x, y, r, s) => [0, 1, 2].map((k) => feuille(x, y, r + (k - 1) * 48, s, "#54763A", "#7E9E58")).join("");
const champignon = (x, y, r, s) => T(x, y, r, `<path d="M-34 2C-36-34 36-34 34 2 24 12 13 8 12 6L13 34Q0 42-13 34L-12 6C-13 8-24 12-34 2Z" fill="#F3E3CB" stroke="#B08A5E" stroke-width="3.5"/><path d="M-24-2Q0 12 24-2" stroke="#A57B52" stroke-width="5" fill="none" stroke-linecap="round"/>`, s);
const brocoli = (x, y, r, s) => T(x, y, r, `<path d="M-9 4L-13 46Q0 52 13 46L9 4Z" fill="#9BBB62"/>${[[-24, -4, 18], [24, -4, 18], [0, -24, 21], [-14, -18, 18], [15, -18, 18], [0, 0, 19]].map(([a, b, c], k) => `<circle cx="${a}" cy="${b}" r="${c}" fill="${k % 2 ? "#4E7A35" : "#5C8B3E"}"/>`).join("")}${[[-18, -14], [-4, -30], [10, -22], [22, -8], [-28, -2], [2, -8]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4" fill="#7FA957"/>`).join("")}`, s);
const oignon = (x, y, r, s) => T(x, y, r, `<path d="M-40 10A40 40 0 0 1 40 10Q0 22-40 10Z" fill="#9C4A78"/><path d="M-32 8A32 32 0 0 1 32 8Q0 17-32 8Z" fill="#E9CBDD"/><path d="M-22 8A22 22 0 0 1 22 8Q0 14-22 8Z" fill="#B7699A"/><path d="M-14 7A14 14 0 0 1 14 7Q0 11-14 7Z" fill="#F1DDE8"/>`, s);
const vapeur = `<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".55"><path d="M352 170q-18-26 0-50t0-50"/><path d="M400 160q-18-26 0-50t0-50"/><path d="M448 170q-18-26 0-50t0-50"/></g>`;

const D = {
  "omelette-champignons-cheddar"() {
    let s = table("#E7B95A", "#C4511B") + assiette() + fourchette(118, 270, -4);
    s += `<path d="M250 262C248 160 330 112 408 116 496 120 556 178 552 262 548 290 520 300 490 296 400 310 320 308 276 296 258 292 250 282 250 262Z" fill="#1D1B18" opacity=".12" transform="translate(5 12)"/>`;
    s += `<path d="M262 262Q400 340 540 262Q520 326 400 332 290 328 262 262Z" fill="#E08A1E"/>`;
    for (const [x, y, r] of [[300, 306, -20], [352, 322, 10], [408, 326, -8], [462, 320, 20], [508, 300, -14]]) s += champignon(x, y, r, 0.72);
    s += `<path d="M250 262C248 160 330 112 408 116 496 120 556 178 552 262 546 296 500 290 470 298 440 306 420 294 392 302 350 312 320 296 292 298 264 296 250 288 250 262Z" fill="#F7CB4D"/><path d="M262 252C266 170 336 128 408 130 480 132 534 182 540 250" fill="none" stroke="#FBDD83" stroke-width="9" stroke-linecap="round"/>`;
    for (const [x, y] of semer(16, 120, 24, 402, 218, 0.6)) s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(ent(6, 15))}" ry="${f(ent(3, 7))}" transform="rotate(${f(ent(-30, 30))} ${f(x)} ${f(y)})" fill="#D9902B" opacity=".6"/>`;
    for (const [x, y] of semer(15, 125, 28, 402, 216, 0.62)) s += anneau(x, y, ent(0.8, 1.2));
    return s + herbe(530, 352, 60, 0.7) + herbe(268, 358, -50, 0.6);
  },
  "riz-saute-oeufs-legumes"() {
    let s = table("#DCE2C2", "#575E21") + bol("#3F5E5A", "#EFE3C8");
    for (const [x, y] of semer(330, 178, 11)) s += `<rect x="-9" y="-3.6" width="18" height="7.2" rx="3.6" fill="${un(["#FBF3DF", "#F4E7C8", "#FFFAEE", "#E9D7AE"])}" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 180))})"/>`;
    for (const [x, y] of semer(14, 160, 56)) s += T(x, y, ent(0, 360), `<path d="M-26 4C-30-18-6-24 4-16 20-24 32-4 22 8 24 22-2 24-8 16-18 20-26 14-26 4Z" fill="#F6C33F"/><path d="M-14-4Q0-12 12-3" stroke="#FCE08A" stroke-width="5" fill="none" stroke-linecap="round"/>`, ent(0.75, 1.1));
    for (const [x, y] of semer(26, 172, 32)) s += `<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="#6E9A3C"/><circle cx="${f(x - 3)}" cy="${f(y - 3)}" r="3" fill="#A9C873"/>`;
    for (const [x, y] of semer(22, 170, 36)) s += T(x, y, ent(0, 90), `<rect x="-9" y="-9" width="18" height="18" rx="3" fill="#E0762B"/><rect x="-9" y="-9" width="18" height="6" rx="3" fill="#F09A52"/>`);
    for (const [x, y] of semer(18, 165, 36)) s += anneau(x, y, 1.1);
    return s + T(612, 210, 28, `<rect x="-8" y="-230" width="11" height="420" rx="5" fill="#7A4A2B"/><rect x="14" y="-226" width="11" height="420" rx="5" fill="#8C5835"/>`);
  },
  "pates-tomates-epinards"() {
    let s = table("#D98F63", "#8A3412") + assiette() + fourchette(118, 270, -4);
    for (const [x, y] of semer(24, 132, 34)) s += `<path d="M-26 0C-30-20-8-26 2-18 18-28 34-6 24 6 22 24-2 22-8 16-20 20-26 12-26 0Z" fill="#C9402B" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 360))})"/>`;
    const penne = `<path d="M-38-13H32L42 13H-28Z" fill="#F0C568" stroke="#D29E3C" stroke-width="2"/><path d="M-30-6H30M-26 1H33M-24 7H36" stroke="#DDAF52" stroke-width="2"/><ellipse cx="-33" cy="0" rx="7" ry="14" transform="rotate(-20 -33 0)" fill="#B57C25"/>`;
    for (const [x, y] of semer(38, 138, 30)) s += T(x, y, ent(0, 360), penne, ent(0.85, 1));
    for (const [x, y] of semer(13, 130, 50)) s += T(x, y, ent(0, 360), `<path d="M-20 0C-20-18 18-20 21-1 20 18-20 18-20 0Z" fill="#D9472F"/><path d="M-11-6Q0-13 11-6" stroke="#F08068" stroke-width="5" fill="none" stroke-linecap="round"/>`);
    for (const [x, y] of semer(12, 138, 56)) s += feuille(x, y, ent(0, 360), ent(0.6, 0.85));
    for (const [x, y] of semer(34, 125, 20)) s += `<rect width="${f(ent(8, 16))}" height="5" rx="2" fill="#FFF6DD" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 180))})"/>`;
    return s;
  },
  "poulet-brocoli-plaque"() {
    let s = `<rect width="800" height="500" fill="#C9D0A8"/><rect x="92" y="56" width="632" height="408" rx="34" fill="#1D1B18" opacity=".18"/><rect x="84" y="40" width="632" height="408" rx="34" fill="#5A5E60"/><rect x="102" y="58" width="596" height="372" rx="22" fill="#74797B"/><path d="M116 74L690 66 684 420 112 414Z" fill="#F6EEDC"/><path d="M116 74L150 92 136 396 112 414Z" fill="#E7DBC0"/>`;
    const poulet = `<path d="M-92 6C-96-44-40-62 10-54 70-48 104-16 92 16 78 46 40 40 0 52-44 62-88 48-92 6Z" fill="#C97F35"/><path d="M-80 0C-80-40-34-52 10-45 60-40 90-14 80 8 66 32 36 28 0 38-38 46-76 36-80 0Z" fill="#E0A14E"/><path d="M-50-26L-22 22M-14-36L14 24M24-36L48 14" stroke="#9A5A20" stroke-width="9" stroke-linecap="round"/><path d="M-62-14Q-30-40 10-36" stroke="#F2C784" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    for (const [x, y, r, k] of [[190, 130, -20, 1], [306, 122, 25, 0.9], [176, 250, 30, 0.95], [300, 350, -15, 1], [180, 360, 15, 0.9], [486, 126, -30, 1], [614, 140, 20, 0.95], [620, 256, -10, 1], [610, 362, 18, 0.9], [420, 372, 0, 0.9], [520, 350, 24, 0.85]]) s += brocoli(x, y, r, k);
    for (const [x, y, r] of [[250, 190, 40], [400, 108, -10], [556, 208, 130], [470, 338, -60], [236, 300, 200], [548, 306, 10]]) s += oignon(x, y, r, 0.75);
    s += T(340, 244, -24, poulet, 0.98) + T(480, 246, 18, poulet, 0.94) + citron(404, 178, 10, 0.85) + citron(390, 318, 50, 0.8);
    for (const [x, y] of semer(60, 230, 20, CX, CY, 0.62)) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(ent(1.4, 2.8))}" fill="${un(["#8A3412", "#54763A", "#5A3A1A"])}"/>`;
    return s;
  },
  "tacos-dinde-poivrons"() {
    let s = table("#E2A07A", "#575E21") + `<rect x="128" y="112" width="548" height="310" rx="40" fill="#1D1B18" opacity=".17"/><rect x="122" y="96" width="548" height="310" rx="40" fill="#A86B3C"/><path d="M140 150H650M140 220H652M140 300H650M140 356H650" stroke="#96592E" stroke-width="3" opacity=".6"/>`;
    const taco = () => {
      let c = `<path d="M-100 62A100 112 0 0 1 100 62Z" fill="#D69A36" transform="translate(0 -16)"/>`;
      for (let k = 0; k < 9; k++) { const a = Math.PI * (0.1 + k * 0.1), x = -Math.cos(a) * 92, y = 52 - Math.sin(a) * 104; c += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(ent(17, 23))}" fill="${k % 2 ? "#7FA94A" : "#98BD5C"}"/>`; }
      for (let k = 0; k < 11; k++) { const a = Math.PI * (0.1 + k * 0.08), x = -Math.cos(a) * 82, y = 56 - Math.sin(a) * 92; c += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(ent(10, 14))}" fill="${un(["#8C5530", "#9D6339"])}"/>`; }
      for (let k = 0; k < 7; k++) { const a = Math.PI * (0.16 + k * 0.115), x = -Math.cos(a) * 88, y = 54 - Math.sin(a) * 98; c += `<rect x="-5" y="-17" width="10" height="34" rx="5" fill="${k % 2 ? "#D0402B" : "#E86A3A"}" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(-60, 60))})"/>`; }
      for (let k = 0; k < 9; k++) { const a = Math.PI * ent(0.12, 0.88), x = -Math.cos(a) * 84, y = 56 - Math.sin(a) * 92; c += `<rect x="-14" y="-3" width="28" height="6" rx="3" fill="#F6B73C" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 180))})"/>`; }
      c += `<path d="M-100 78A100 104 0 0 1 100 78Q0 92-100 78Z" fill="#F0BC58"/><path d="M-86 70A88 88 0 0 1 86 70" fill="none" stroke="#F8D58A" stroke-width="6" stroke-linecap="round"/>`;
      for (const [x, y] of [[-44, 42], [-12, 14], [26, 36], [54, 58], [-66, 66], [6, 60], [-26, 70]]) c += `<ellipse cx="${x}" cy="${y}" rx="${f(ent(6, 11))}" ry="${f(ent(4, 6))}" fill="#CF9236" opacity=".75"/>`;
      return c;
    };
    s += T(246, 250, -12, taco(), 0.98) + T(396, 236, 4, taco(), 1.02) + T(552, 252, 12, taco(), 0.98);
    const lime = (x, y, r) => T(x, y, r, `<path d="M-38 0A38 38 0 0 0 38 0Z" fill="#6E9A3C"/><path d="M-31 2A31 31 0 0 0 31 2Z" fill="#DCEBA8"/><path d="M0 3L-20 20M0 3V31M0 3L20 20" stroke="#A8C860" stroke-width="3"/>`);
    return s + lime(200, 372, -14) + lime(618, 366, 30) + herbe(330, 384, 80, 0.5);
  },
  "saumon-poele-haricots"() {
    let s = table("#A9C1BC", "#2F5D57") + assiette() + fourchette(118, 270, -4) + couteau(682, 270, 4);
    for (let k = 0; k < 26; k++) { const y = 300 + (k % 7) * 9 + ent(-5, 5), x = ent(330, 470); s += T(x, y, ent(-16, 16), `<path d="M-74 3Q0-13 74 2Q0 9-74 3Z" fill="${un(["#5C8B3E", "#4E7A35", "#6E9A3C"])}" stroke="#3D6329" stroke-width="1.5"/>`); }
    s += T(400, 218, -8, `<path d="M-130 10C-134-42-70-60 0-56 76-54 136-40 132 0 130 42 70 52 0 54-70 56-126 50-130 10Z" fill="#1D1B18" opacity=".15" transform="translate(5 12)"/><path d="M-130 10C-134-42-70-60 0-56 76-54 136-40 132 0 130 42 70 52 0 54-70 56-126 50-130 10Z" fill="#E77F5B"/><path d="M-118 4C-118-38-66-50 0-46 66-44 124-34 120-4 112 28 66 38 0 40-62 42-114 38-118 4Z" fill="#F29A78"/>${[-84, -50, -16, 18, 52, 86].map((x) => `<path d="M${x}-40Q${x + 24}-2 ${x - 2} 38" fill="none" stroke="#FBD3C0" stroke-width="5" stroke-linecap="round"/>`).join("")}<path d="M-96-32L-70-38M-30-46L0-44M44-42L74-36" stroke="#B8532E" stroke-width="8" stroke-linecap="round"/>`);
    s += citron(490, 176, 20, 0.95) + citron(530, 218, 60, 0.85) + herbe(392, 206, 20, 0.5);
    for (const [x, y] of semer(26, 120, 18)) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(ent(1.5, 2.8))}" fill="#4A3A28"/>`;
    return s;
  },
  "potage-legumes"() {
    let s = table("#E9D7AE", "#C4511B") + bol("#8A3B1E", "#E58A35") + `<circle cx="${CX}" cy="${CY + 4}" r="172" fill="#EE9A45"/>`;
    s += `<g fill="none" stroke="#FFF3DC" stroke-linecap="round"><path d="M300 262C300 180 420 160 468 220 506 276 452 344 388 330 336 316 338 254 392 250 424 250 430 282 408 290" stroke-width="15"/><path d="M286 300Q300 352 352 380" stroke-width="8"/></g>`;
    for (const [x, y, r] of [[322, 190, 15], [474, 320, 40], [500, 196, -20], [340, 356, 60], [290, 240, 5]]) s += T(x, y, r, `<rect x="-19" y="-19" width="38" height="38" rx="6" fill="#B9772F"/><rect x="-15" y="-15" width="30" height="30" rx="5" fill="#DCA055"/><circle cx="-5" cy="-4" r="3" fill="#B9772F"/><circle cx="6" cy="5" r="3.5" fill="#B9772F"/>`);
    for (const [x, y] of semer(30, 155, 26)) s += `<rect width="11" height="5" rx="2.5" fill="#5E8238" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 180))})"/>`;
    return s + herbe(424, 226, 30, 0.75) + T(628, 270, 10, `<g fill="#8E8A80"><rect x="-8" y="-10" width="16" height="190" rx="8"/><ellipse cx="0" cy="-60" rx="34" ry="52"/></g><ellipse cx="-4" cy="-62" rx="24" ry="40" fill="#A9A59A"/>`);
  },
  "chili-haricots-rouges"() {
    let s = table("#D9B27C", "#A3271F") + `<rect x="132" y="216" width="536" height="72" rx="30" fill="#26302E"/>` + bol("#2E3B38", "#8E2E1C");
    for (const [x, y] of semer(44, 168, 30)) s += T(x, y, ent(0, 360), `<path d="M-18 4C-20-16 18-18 20 2 18 18 8 4 0 6-8 8-16 18-18 4Z" fill="${un(["#6E1D1A", "#7E2620", "#5C1715"])}"/><path d="M-9-5Q0-10 9-5" stroke="#B35A4E" stroke-width="3" fill="none" stroke-linecap="round"/>`, 1.05);
    for (const [x, y] of semer(18, 168, 40)) s += T(x, y, ent(0, 360), `<path d="M-18 0C-18-16 18-16 18 0 18 16-18 16-18 0Z" fill="#C9402B"/><path d="M-9-5Q0-11 9-5" stroke="#E8765E" stroke-width="4" fill="none" stroke-linecap="round"/>`);
    for (const [x, y] of semer(34, 168, 28)) s += T(x, y, ent(0, 360), `<path d="M-7 8Q-9-9 0-9 9-9 7 8Q0 11-7 8Z" fill="#F6C33F"/>`);
    s += `<path d="M340 238C340 196 408 188 440 208 478 222 470 276 430 284 386 302 340 282 340 238Z" fill="#FFF8EA"/><path d="M362 236Q380 208 424 222" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/>`;
    for (const [x, y] of semer(34, 92, 16)) s += `<rect x="-16" y="-3" width="32" height="6" rx="3" fill="${un(["#F0A22E", "#F6B73C"])}" transform="translate(${f(x)} ${f(y)}) rotate(${f(ent(0, 180))})"/>`;
    for (const [x, y] of semer(16, 120, 36)) s += anneau(x, y, 1.1);
    return s + herbe(404, 240, -20, 0.6);
  },
  generique() {
    return `<rect width="800" height="500" fill="#DCE2C2"/><rect y="372" width="800" height="128" fill="#C9A878"/><rect y="372" width="800" height="8" fill="#B58F5E"/><ellipse cx="400" cy="404" rx="210" ry="16" fill="#1D1B18" opacity=".18"/>${vapeur.replace('opacity=".55"', 'opacity=".8"')}
<rect x="176" y="252" width="448" height="30" rx="15" fill="#3C4218"/><path d="M214 226H586V350Q586 398 538 398H262Q214 398 214 350Z" fill="#575E21"/><path d="M240 250V350Q240 376 262 380" stroke="#8B9450" stroke-width="10" fill="none" stroke-linecap="round"/><rect x="200" y="204" width="400" height="28" rx="14" fill="#6B7330"/><path d="M228 204Q236 150 400 148 564 150 572 204Z" fill="#8B9450"/><path d="M262 190Q290 166 360 162" stroke="#B5BE6E" stroke-width="8" fill="none" stroke-linecap="round"/><rect x="384" y="126" width="32" height="24" rx="8" fill="#3C4218"/><circle cx="400" cy="122" r="18" fill="#D9662F"/>
${T(680, 372, 0, `<path d="M-34 10Q-40-40 0-46 40-40 34 10 0 34-34 10Z" fill="#D9472F"/><path d="M-18-22Q-8-34 6-34" stroke="#F08068" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M0-46L-18-54M0-46L18-54M0-46V-62" stroke="#54763A" stroke-width="7" stroke-linecap="round"/>`)}${T(112, 360, -14, brocoli(0, 0, 0, 1.15))}`;
  },
};
const sortie = path.join(__dirname, "..", "web", "recettes-img");
fs.mkdirSync(sortie, { recursive: true });
Object.entries(D).forEach(([nom, dessin], k) => { g = 7919 * (k + 3); fs.writeFileSync(path.join(sortie, nom + ".svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">${dessin()}</svg>\n`); });
