/**
 * The twenty NEW worlds — realms 50 to 69, levels 1001 to 1400 — built on the lab's mechanics
 * (resting gates, pressure plates, chameleon gates, interlocking shapes) mixed with some of the old
 * ones. The first fifty worlds live in `generator/realms.js` and are frozen; nothing here touches
 * them. This file only DESCRIBES the new worlds; `build.js` makes the levels and
 * `tools/neuf-niveaux.mjs` writes them.
 *
 * The plan, and why each mix is allowed (the user's rule: no mechanic mix that can wedge a player):
 *  - at most TWO new mechanics in a world, never three;
 *  - resting gates never beside capacity or late gates (two timers on the gates);
 *  - plates never beside capacity, sliders, or a key behind a plate;
 *  - chameleon gates never beside jokers, two-colour blocks, shared gates, colour seals or capacity
 *    (the colour of "the last block out" would be ambiguous);
 *  - interlocking shapes never beside narrow gates, sliders or capacity.
 * Past that, a level is kept only if the search finds no dead end (see `build.js`).
 *
 * A world is three things, as in `realms.js`: an identity (name, hue, palette — the map's branch
 * images are drawn from them), the features it is built around, and a difficulty (parks, ramping
 * inside the world along the same sawtooth as the others — `core/sawtooth.js`, shared with the
 * game; the last level of each world is its summit).
 */

import { EXTRA_SHAPES } from '../../prototype/src/core/block.js';
import { FEATURES, profileOf, REALMS } from '../realms.js';

export const FIRST_REALM = 50;
export const LEVELS_PER_REALM = 20;

const MECH = {
  rest: { fr: 'portes qui se reposent', en: 'resting gates', es: 'puertas que descansan', it: 'porte che riposano', zh: '休憩之门' },
  plate: { fr: 'plaques de pression', en: 'pressure plates', es: 'placas de presión', it: 'piastre a pressione', zh: '压力板' },
  chameleon: { fr: 'portes caméléon', en: 'chameleon gates', es: 'puertas camaleón', it: 'porte camaleonte', zh: '变色门' },
  shapes: { fr: 'formes enlacées', en: 'interlocking shapes', es: 'formas entrelazadas', it: 'forme intrecciate', zh: '交错形状' },
};
const INTRO = {
  rest: { fr: 'Des portes qui se reposent après chaque sortie', en: 'Gates that rest after every exit', es: 'Puertas que descansan tras cada salida', it: 'Porte che riposano dopo ogni uscita', zh: '每次出块后都会休息的门' },
  plate: { fr: 'Des portes qui attendent un bloc sur leur plaque', en: 'Gates that wait for a block on their plate', es: 'Puertas que esperan un bloque en su placa', it: 'Porte che aspettano un blocco sulla piastra', zh: '等待方块踩上压力板的门' },
  chameleon: { fr: 'Des portes qui prennent la couleur du dernier bloc sorti', en: 'Gates that wear the colour of the last block out', es: 'Puertas que toman el color del último bloque salido', it: 'Porte che prendono il colore dell’ultimo blocco uscito', zh: '会变成最后出块颜色的门' },
  shapes: { fr: 'Des pièces en L, en U, en zigzag et en croix', en: 'L, U, zigzag and cross pieces', es: 'Piezas en L, en U, en zigzag y en cruz', it: 'Pezzi a L, a U, a zigzag e a croce', zh: 'L形、U形、之字形和十字形方块' },
};
const AND = { fr: ' et ', en: ' and ', es: ' y ', it: ' e ', zh: '与' };
const COMMA = { fr: ', ', en: ', ', es: ', ', it: ', ', zh: '、' };
const LANGS = ['fr', 'en', 'es', 'it', 'zh'];
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Resting gates and walls" — in every language. */
function combination(mechs, features) {
  const out = {};
  for (const l of LANGS) {
    const names = [...mechs.map((m) => MECH[m][l]), ...features.map((f) => FEATURES[f].name[l])];
    const text = names.length === 1 ? names[0] : names.slice(0, -1).join(COMMA[l]) + AND[l] + names[names.length - 1];
    out[l] = l === 'zh' ? text : capital(text);
  }
  return out;
}

const TIER = [
  { fr: 'découverte', en: 'discovery', es: 'descubrimiento', it: 'scoperta', zh: '初探' },
  { fr: 'astucieux', en: 'clever', es: 'ingenioso', it: 'astuto', zh: '机巧' },
  { fr: 'retors', en: 'tricky', es: 'retorcido', it: 'ingegnoso', zh: '诡谲' },
  { fr: 'sournois', en: 'devious', es: 'sibilino', it: 'subdolo', zh: '阴险' },
  { fr: 'virtuose', en: 'virtuoso', es: 'virtuoso', it: 'virtuoso', zh: '大师' },
];

/**
 * One line per world. `mech` = the new mechanics; `features` = the old ones (names from
 * `FEATURES` in realms.js); `parks` = what the easiest and the hardest level need.
 * The first four are the introductions, on 7×7; the rest are on 8×8.
 */
const PLAN = [
  // Each new mechanic alone, to learn it
  { name: { fr: 'Glycine Endormie', en: 'Sleeping Wisteria', es: 'Glicina Dormida', it: 'Glicine Dormiente', zh: '沉睡紫藤' }, hue: 275, mech: ['rest'], features: [], size: 7, parks: [8, 16] },
  { name: { fr: 'Nénuphar Tendre', en: 'Gentle Water Lily', es: 'Nenúfar Tierno', it: 'Ninfea Tenera', zh: '温柔睡莲' }, hue: 200, mech: ['plate'], features: [], size: 7, parks: [8, 16] },
  { name: { fr: 'Feuille Changeante', en: 'Changing Leaf', es: 'Hoja Cambiante', it: 'Foglia Cangiante', zh: '变色叶' }, hue: 145, mech: ['chameleon'], features: [], size: 7, parks: [8, 16] },
  { name: { fr: 'Bonsaï Entrelacé', en: 'Interlaced Bonsai', es: 'Bonsái Entrelazado', it: 'Bonsai Intrecciato', zh: '交错盆景' }, hue: 55, mech: ['shapes'], features: [], size: 7, parks: [8, 16] },
  // One new mechanic and one old one
  { name: { fr: 'Lotus au Repos', en: 'Resting Lotus', es: 'Loto en Reposo', it: 'Loto a Riposo', zh: '休憩莲花' }, hue: 345, mech: ['rest'], features: ['walls'], parks: [9, 19] },
  { name: { fr: 'Pierre de Rivière', en: 'River Stone', es: 'Piedra de Río', it: 'Pietra di Fiume', zh: '河石' }, hue: 225, mech: ['plate'], features: ['narrow'], parks: [9, 19] },
  { name: { fr: 'Iris Miroitant', en: 'Shimmering Iris', es: 'Iris Tornasolado', it: 'Iris Cangiante', zh: '流光鸢尾' }, hue: 275, mech: ['chameleon'], features: ['walls'], parks: [9, 19] },
  { name: { fr: 'Rocaille Fleurie', en: 'Blooming Rockery', es: 'Rocalla Florida', it: 'Giardino Roccioso', zh: '花石园' }, hue: 30, mech: ['shapes'], features: ['large'], parks: [9, 19] },
  { name: { fr: 'Courant du Saule', en: 'Willow Current', es: 'Corriente del Sauce', it: 'Corrente del Salice', zh: '柳溪' }, hue: 145, mech: ['rest'], features: ['oneway'], parks: [10, 20] },
  { name: { fr: 'Pivoine Joueuse', en: 'Playful Peony', es: 'Peonía Juguetona', it: 'Peonia Giocosa', zh: '顽皮牡丹' }, hue: 345, mech: ['plate'], features: ['joker'], parks: [10, 20] },
  { name: { fr: 'Clé de Jasmin', en: 'Jasmine Key', es: 'Llave de Jazmín', it: 'Chiave di Gelsomino', zh: '茉莉之钥' }, hue: 55, mech: ['chameleon'], features: ['key'], parks: [10, 20] },
  { name: { fr: 'Camélia Enlacé', en: 'Entwined Camellia', es: 'Camelia Enlazada', it: 'Camelia Intrecciata', zh: '缠绕山茶' }, hue: 5, mech: ['shapes'], features: ['anchors'], parks: [10, 20] },
  // One new mechanic and two old ones
  { name: { fr: 'Sommeil de Cerisier', en: 'Cherry Slumber', es: 'Sueño de Cerezo', it: 'Sonno di Ciliegio', zh: '樱之眠' }, hue: 345, mech: ['rest'], features: ['anchors', 'locks'], parks: [10, 22] },
  { name: { fr: 'Dalle de Bambou', en: 'Bamboo Flagstone', es: 'Losa de Bambú', it: 'Lastra di Bambù', zh: '竹石板' }, hue: 145, mech: ['plate'], features: ['walls', 'oneway'], parks: [10, 22] },
  { name: { fr: 'Orchidée Changeante', en: 'Shifting Orchid', es: 'Orquídea Cambiante', it: 'Orchidea Cangiante', zh: '变色兰' }, hue: 275, mech: ['chameleon'], features: ['key', 'oneway'], parks: [10, 22] },
  { name: { fr: 'Labyrinthe de Thuya', en: 'Thuja Maze', es: 'Laberinto de Tuya', it: 'Labirinto di Tuia', zh: '侧柏迷宫' }, hue: 200, mech: ['shapes'], features: ['walls', 'oneway'], parks: [10, 22] },
  // Two new mechanics together
  { name: { fr: 'Prisme de Magnolia', en: 'Magnolia Prism', es: 'Prisma de Magnolia', it: 'Prisma di Magnolia', zh: '木兰棱镜' }, hue: 30, mech: ['plate', 'chameleon'], features: ['walls'], parks: [11, 23] },
  { name: { fr: 'Étang des Songes', en: 'Pond of Dreams', es: 'Estanque de Sueños', it: 'Stagno dei Sogni', zh: '梦之池' }, hue: 225, mech: ['rest', 'plate'], features: ['walls'], parks: [11, 23] },
  { name: { fr: 'Brume Changeante', en: 'Shifting Mist', es: 'Niebla Cambiante', it: 'Nebbia Cangiante', zh: '变幻薄雾' }, hue: 200, mech: ['rest', 'chameleon'], features: ['oneway'], parks: [11, 23] },
  { name: { fr: 'Jardin des Énigmes', en: 'Garden of Riddles', es: 'Jardín de Enigmas', it: 'Giardino degli Enigmi', zh: '谜语花园' }, hue: 40, mech: ['shapes', 'plate'], features: ['anchors', 'walls'], parks: [11, 23] },
];

/** The generator profile of a world: the old features' profile, the board, and the new mechanics. */
function profileFor(w) {
  const size = w.size ?? 8;
  const p = profileOf({ features: w.features, W: size, H: size, colors: 4, parks: w.parks });
  p.mech = {};
  for (const m of w.mech) if (m !== 'shapes') p.mech[m] = true;
  if (w.mech.includes('shapes')) {
    p.extraShapes = Object.keys(EXTRA_SHAPES);
  }
  // The second pass climbs longer: the first one stopped at the budget, well under the target.
  p.maxEvaluations = 15000;
  p.maxMs = 420000;
  p.stall = 3000;
  p.iterations = 8000;
  return p;
}

// The map's branch art cycles through ten hues by position (pink, violet, blue, sky blue, green, yellow,
// gold, orange, red, white — see `prototype/docs/decor-de-la-carte.md`), and the paper under the branch
// has to match the world's hue. So a world's hue is the one of its position, not the one of its name.
const HUE_CYCLE = [345, 275, 225, 200, 145, 55, 40, 25, 5, 30];

export const NEW_REALMS = PLAN.map((w0, k) => {
  const w = { ...w0, hue: HUE_CYCLE[(FIRST_REALM + k) % 10] };
  const id = FIRST_REALM + k;
  const single = w.mech.length === 1 && w.features.length === 0;
  const tier = TIER[Math.floor(k / 4)];
  // The palette of an old world of the same hue: the map's pictures are drawn from palette and hue.
  const like = REALMS.find((r) => r.hue === w.hue && r.id >= 30) ?? REALMS[0];
  return {
    id, hue: w.hue, name: w.name, difficulty: tier,
    palette: like.palette,
    mech: w.mech, features: w.features,
    size: w.size ?? 8, parks: w.parks,
    introduces: single ? INTRO[w.mech[0]] : combination(w.mech, w.features),
    profile: profileFor(w),
  };
});
