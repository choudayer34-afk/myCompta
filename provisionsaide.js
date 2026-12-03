// Aides à la saisie d'une provision : modèles prédéfinis et analyse d'une phrase dictée ou écrite.
// Aucun accès au DOM ni à Firebase.
import { ajouterMois } from "./provisions.js";

// Modèles proposés par défaut (les modèles personnels s'ajoutent à cette liste). `mot` : mot-clé pour retrouver une catégorie.
export const MODELES_DEFAUT = [
  { id: "d-assurance", nom: "Assurance annuelle", nb: 12, cycle: 12, renouvelable: true, mot: "assurance" },
  { id: "d-taxe", nom: "Taxe annuelle", nb: 12, cycle: 12, renouvelable: true, mot: "taxe" },
  { id: "d-abonnement", nom: "Abonnement annuel", nb: 12, cycle: 12, renouvelable: true, mot: "abonnement" },
  { id: "d-semestre", nom: "Dépense semestrielle", nb: 6, cycle: 6, renouvelable: true },
  { id: "d-trimestre", nom: "Dépense trimestrielle", nb: 3, cycle: 3, renouvelable: true }
];

const MOIS = { janvier: 1, janv: 1, fevrier: 2, fevr: 2, fev: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7, aout: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11, decembre: 12, dec: 12 };
const p2 = (n) => String(n).padStart(2, "0");
const CARTE = { à: "a", â: "a", ä: "a", é: "e", è: "e", ê: "e", ë: "e", î: "i", ï: "i", ô: "o", ö: "o", ù: "u", û: "u", ü: "u", ç: "c", "’": "'" };
// Minuscules sans accents, en conservant la même longueur (les positions restent valables dans le texte d'origine)
export const plat = (t) => [...String(t || "").toLowerCase()].map((c) => CARTE[c] || c).join("");
const dateIso = (a, m, j) => { if (!(a >= 1990 && a <= 2100 && m >= 1 && m <= 12 && j >= 1 && j <= 31)) return null; const d = new Date(Date.UTC(a, m - 1, j)); return d.getUTCMonth() === m - 1 ? `${a}-${p2(m)}-${p2(j)}` : null; };
// Nombre de mois entiers entre deux dates AAAA-MM-JJ
export const moisEntre = (a, b) => { const [ya, ma, ja] = a.split("-").map(Number), [yb, mb, jb] = b.split("-").map(Number); return (yb - ya) * 12 + (mb - ma) - (jb < ja ? 1 : 0); };

const MOTS_VIDES = new Set(["le", "la", "les", "l", "un", "une", "du", "de", "des", "d", "pour", "par", "chaque", "tous", "toutes", "a", "au", "aux", "en", "sur", "et", "montant", "euro", "euros", "eur", "total", "avis", "provision", "provisionner", "preleve", "prelevee", "preleves", "prelevees", "prelevement", "cree", "creer", "ajoute", "ajouter", "mettre", "cote", "mois", "an", "ans", "annee", "fois", "il", "faut", "je", "veux", "dois", "qui", "est", "sont", "fin", "debut", "environ", "soit", "cout", "coute", "mon", "ma", "mes"]);

// Retourne { nom, total (centimes) | null, nb | null, cycle | null, renouvelable, premier, prelevement | null, mode ("duo" | null), categorieId | null, avertissements }
export function analyserPhraseProvision(texte, aujourdhui, { categories = [] } = {}) {
  const brut = String(texte || "").replace(/[«»“”"]/g, " ").replace(/\s+/g, " ").trim();
  const n = plat(brut);
  const coupes = [];
  const avertissements = [];
  const [ya, ma] = aujourdhui.split("-").map(Number);
  const masque = () => { const t = n.split(""); for (const [a, b] of coupes) for (let i = a; i < b; i++) t[i] = " "; return t.join(""); };
  const cherche = (re) => { const m = masque().match(re); if (m) coupes.push([m.index, m.index + m[0].length]); return m; };
  const prochaine = (mm, jj) => { let d = dateIso(ya, mm, jj); if (!d || d < aujourdhui) d = dateIso(ya + 1, mm, jj); return d; };
  const noms = Object.keys(MOIS).sort((x, y) => y.length - x.length).join("|");

  // Date du prélèvement
  let prelevement = null, m;
  if ((m = cherche(/(?<!\d)(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}|\d{2}))?(?!\d)/))) {
    const an = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null;
    prelevement = an ? dateIso(an, +m[2], +m[1]) : prochaine(+m[2], +m[1]);
  }
  if (!prelevement && (m = cherche(new RegExp(`(?<!\\d)(\\d{1,2})(?:er)?\\s+(${noms})\\.?(?:\\s+(\\d{4}))?(?!\\d)`)))) {
    prelevement = m[3] ? dateIso(+m[3], MOIS[m[2]], +m[1]) : prochaine(MOIS[m[2]], +m[1]);
  }
  if (!prelevement && (m = cherche(new RegExp(`\\b(?:en|au mois de|mois de|fin|debut)\\s+(${noms})\\.?(?:\\s+(\\d{4}))?`)))) {
    prelevement = m[2] ? dateIso(+m[2], MOIS[m[1]], 15) : prochaine(MOIS[m[1]], 15);
    avertissements.push("Jour du prélèvement supposé : le 15.");
  }
  if (!prelevement && (m = cherche(/\bpreleve\w*\s+(?:le\s+)?(\d{1,2})(?:er)?(?![\d])/))) {
    const j = +m[1];
    let d = dateIso(ya, ma, j);
    if (!d || d < aujourdhui) { const s = ajouterMois(`${ya}-${p2(ma)}-01`, 1); const [y2, m2] = s.split("-").map(Number); d = dateIso(y2, m2, j); }
    prelevement = d;
  }

  // Montant
  let total = null;
  const essais = [
    [/(?<![\d,.])(\d+)\s*virgule\s*(\d{1,2})(?!\d)/, (x) => [x[1], x[2]]],
    [/(?<![\d,.])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[,.](\d{1,2})(?!\d)\s*(?:euros?|eur|€)?/, (x) => [x[1], x[2]]],
    [/(?<![\d,.])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)\s*(?:euros?|eur|€)\s*(?:et\s*)?(\d{1,2})?(?!\d)/, (x) => [x[1], x[2]]],
    [/(?<![\d,.])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{2,})(?![\d,.])/, (x) => [x[1], null]]
  ];
  for (const [re, lire] of essais) {
    const x = cherche(re);
    if (!x) continue;
    const [ent, dec] = lire(x);
    const e = parseInt(String(ent).replace(/[\s\u00a0\u202f]/g, ""), 10);
    const d = dec ? parseInt(String(dec).padEnd(2, "0").slice(0, 2), 10) : 0;
    if (Number.isFinite(e) && e * 100 + d > 0) { total = e * 100 + d; break; }
    coupes.pop();
  }

  // Durée et renouvellement
  let nb = null, renouvelable = false;
  const periodes = [
    [/\b(?:par an|annuel(?:le)?s?|chaque annee|tous les ans|par annee|une fois par an|1 fois par an)\b/, 12, true],
    [/\b(?:par trimestre|trimestriel(?:le)?s?|tous les trimestres|chaque trimestre)\b/, 3, true],
    [/\b(?:par semestre|semestriel(?:le)?s?|tous les semestres|chaque semestre)\b/, 6, true],
    [/\btous les (\d{1,3}) mois\b/, null, true],
    [/\b(?:sur|pendant) (\d{1,3}) mois\b/, null, false]
  ];
  for (const [re, valeur, renouv] of periodes) {
    const x = cherche(re);
    if (x) { nb = valeur || +x[1]; renouvelable = renouv; break; }
  }

  // Versement dans la provision du compte commun
  const mode = cherche(/\b(?:compte commun|duo|en commun|a deux)\b/) ? "duo" : null;

  // Catégorie : la plus longue dont le nom figure dans la phrase
  const cat = categories.filter((c) => plat(c.nom).length >= 3 && n.includes(plat(c.nom))).sort((x, y) => plat(y.nom).length - plat(x.nom).length)[0];

  // Nom : ce qui reste de la phrase, sans les mots de liaison en tête et en queue
  const gardes = [];
  let pos = 0;
  for (const [a, b] of [...coupes].sort((x, y) => x[0] - y[0])) { if (a > pos) gardes.push(brut.slice(pos, a)); pos = Math.max(pos, b); }
  gardes.push(brut.slice(pos));
  const mots = gardes.join(" ").split(/[\s,;.:!?]+/).filter((w) => w && !/^[€\d]+$/.test(w));
  const vide = (w) => MOTS_VIDES.has(plat(w));
  while (mots.length && vide(mots[0])) mots.shift();
  while (mots.length && vide(mots[mots.length - 1])) mots.pop();
  if (mots.length) mots[0] = mots[0].replace(/^(?:l|d|qu)['’]/i, "");   // « l'assurance » en tête devient « assurance » ; « taxe d'habitation » reste intacte
  const nom = mots.join(" ").replace(/^./, (c) => c.toUpperCase());

  // Dates de versement : le prélèvement tombe le mois qui suit le dernier versement
  let premier = aujourdhui, cycle = renouvelable ? nb : null;
  const fr = (d) => d.split("-").reverse().join("/");
  if (prelevement && nb) {
    let ideal = ajouterMois(prelevement, -nb, +prelevement.slice(8, 10));
    // Prélèvement récurrent déjà imminent : la provision vise le suivant
    if (ideal < aujourdhui && renouvelable && moisEntre(aujourdhui, prelevement) <= 1) {
      const ancien = prelevement;
      prelevement = ajouterMois(prelevement, nb, +prelevement.slice(8, 10));
      avertissements.push(`Le prochain prélèvement (${fr(ancien)}) est trop proche : la provision vise le suivant, le ${fr(prelevement)}.`);
      ideal = ajouterMois(prelevement, -nb, +prelevement.slice(8, 10));
    }
    if (ideal >= aujourdhui) premier = ideal;
    else {
      const reste = Math.max(1, moisEntre(aujourdhui, prelevement));
      if (reste < nb) { avertissements.push(`Il ne reste que ${reste} mois avant le prélèvement : ${reste} versement${reste > 1 ? "s" : ""} au lieu de ${nb}.`); nb = reste; }
    }
  } else if (prelevement && !nb) {
    nb = Math.min(12, Math.max(1, moisEntre(aujourdhui, prelevement)));
    avertissements.push(`Durée non précisée : ${nb} mois jusqu'au prélèvement.`);
  }
  if (!total) avertissements.push("Montant non reconnu.");
  if (!prelevement) avertissements.push("Date de prélèvement non reconnue : une date sera proposée.");
  if (!nb) avertissements.push("Durée non précisée : 12 mois par défaut.");
  return { nom, total, nb, cycle, renouvelable, premier, prelevement, mode, categorieId: cat ? cat.id : null, avertissements };
}
