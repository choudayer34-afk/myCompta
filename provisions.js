// Provisions : mettre de côté chaque mois une part d'un avis réglé en une fois (aucun accès à Firebase ni au DOM).
// Une provision : { id, nom, total (centimes), nb (mois), premier (date du 1er versement), prelevement (date du prélèvement), compteId, sourceId, categorieId, echeanceId, operationId }
import { suivante } from "./planning.js";

// Mensualité = (total − report) ÷ nombre de mois ; `report` = excédent (+) ou manque (−) reporté du cycle précédent.
// `versements` (facultatif) : montants prévus mois par mois quand le dernier versement est ajusté.
export const mensualiteProvision = (p) => (p.versements && p.versements.length ? p.versements[0] : p.nb > 0 ? Math.round(((p.total || 0) - (p.report || 0)) / p.nb) : 0);
const cumulPlan = (p, faits, m) => (p.versements && p.versements.length ? p.versements.slice(0, faits).reduce((s, x) => s + x, 0) : faits * m);

// Ajoute n mois à une date AAAA-MM-JJ ; `ancre` = jour voulu (ramené au dernier jour si le mois est plus court).
export function ajouterMois(date, n, ancre) {
  const [y, m, j] = date.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  const yy = Math.floor(t / 12), mm = t - yy * 12 + 1;
  const dernier = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(ancre || j, dernier)).padStart(2, "0")}`;
}

// Dates des versements mensuels (le 1er est à `premier`, jour du mois conservé).
export function datesVersements(p) {
  const dates = [];
  let d = p.premier;
  const ancre = d ? +d.slice(8, 10) : 1;
  for (let i = 0; i < (p.nb || 0) && d; i++) { dates.push(d); d = suivante(d, "mensuel", ancre); }
  return dates;
}

const ecartMois = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

// Situation d'une provision à une date.
export function situationProvision(p, aujourdhui) {
  const dates = datesVersements(p);
  const m = mensualiteProvision(p);
  const faits = dates.filter((d) => d <= aujourdhui).length;
  const provisionne = Math.min(p.total || 0, (p.report || 0) + cumulPlan(p, faits, m));
  const preleve = !!p.prelevement && p.prelevement <= aujourdhui;
  return { mensuel: m, nb: dates.length, faits, restants: dates.length - faits, provisionne: preleve ? 0 : provisionne,
    reste: preleve ? 0 : Math.max(0, (p.total || 0) - provisionne), prochainVersement: dates.find((d) => d > aujourdhui) || null,
    dernierVersement: dates[dates.length - 1] || null, preleve,
    moisAvantPrelevement: p.prelevement && !preleve ? ecartMois(aujourdhui, p.prelevement) : null,
    ecartTotal: (p.total || 0) - (p.report || 0) - m * dates.length };   // écart d'arrondi
}

// Vue d'ensemble : effort mensuel, montant déjà provisionné, prélèvements à venir (du plus proche au plus lointain).
export function syntheseProvisions(liste, aujourdhui) {
  const lignes = liste.map((p) => ({ p, s: situationProvision(p, aujourdhui) }));
  const actives = lignes.filter((x) => !x.s.preleve);
  return {
    lignes,
    parMois: actives.filter((x) => x.s.restants > 0).reduce((t, x) => t + x.s.mensuel, 0),
    provisionne: actives.reduce((t, x) => t + x.s.provisionne, 0),
    reste: actives.reduce((t, x) => t + x.s.reste, 0),
    prelevements: actives.filter((x) => x.p.prelevement).map((x) => ({ nom: x.p.nom, date: x.p.prelevement, montant: x.p.total })).sort((a, b) => (a.date < b.date ? -1 : 1))
  };
}

// Provisionné « théorique » à une date, sans tenir compte du prélèvement (sert au règlement).
export function provisionneAu(p, jour) {
  const m = mensualiteProvision(p);
  const faits = datesVersements(p).filter((d) => d <= jour).length;
  return Math.min(p.total || 0, (p.report || 0) + cumulPlan(p, faits, m));
}

// Plan des versements du cycle suivant (centimes). `ecart` = provisionné − réglé (excédent > 0, manque < 0).
// - reporter : l'écart est lissé sur toutes les mensualités (versements = null, `cible` à répartir) ;
// - dernier  : mensualités régulières, le dernier versement (ou les derniers, jusqu'à `maxMois`) absorbe l'écart ;
// - solder   : l'écart est clos, le cycle repart du total.
export function planVersements({ total, ecart, mode, nb, maxMois }) {
  const n = Math.max(1, nb);
  if (mode === "dernier") {
    const m0 = Math.round(total / n);
    const cible = Math.max(0, total - ecart);
    const montants = Array(n).fill(m0);
    let adj = cible - m0 * n;
    if (adj >= 0) montants[n - 1] += adj;
    else for (let i = n - 1; i >= Math.max(0, n - (maxMois || n)) && adj < 0; i--) { const r = Math.min(montants[i], -adj); montants[i] -= r; adj += r; }
    return { montants, report: ecart, cible };
  }
  if (mode === "reporter") return { montants: null, report: ecart, cible: Math.max(0, total - ecart) };
  return { montants: null, report: 0, cible: total };
}

// Renouvelle une provision après son prélèvement : décale les dates d'un cycle, fixe le montant et le plan du cycle suivant.
// Retourne { suivant, plan }.
export function renouveler(p, { regle, provisionne, mode, totalSuivant, nouvelleOperationId, maxMois }) {
  const cycle = p.cycle || p.nb;
  const ecart = provisionne - regle;
  const plan = planVersements({ total: totalSuivant, ecart, mode, nb: p.nb, maxMois });
  const suivant = {
    ...p, total: totalSuivant, report: plan.report, versements: plan.montants,
    premier: ajouterMois(p.premier, cycle, +p.premier.slice(8, 10)),
    prelevement: ajouterMois(p.prelevement, cycle, +p.prelevement.slice(8, 10)),
    operationId: nouvelleOperationId || null,
    historique: [...(p.historique || []), { date: p.prelevement, regle, provisionne, ecart, mode,
      avant: { premier: p.premier, prelevement: p.prelevement, total: p.total, report: p.report || 0, operationId: p.operationId || null, versements: p.versements || null } }]
  };
  return { suivant, plan };
}

// ---- Provision du compte commun (Duo) : les lignes sont datées, l'historique n'est jamais modifié ----
const moisDe = (date) => date.slice(0, 7);

// Ferme les lignes Duo suivies par la provision : fin au dernier mois du cycle (sauf si déjà terminées avant).
export function fermerLignesDuo(lignes, provId, dernierMois) {
  const fermees = [];
  const res = lignes.map((l) => {
    if (l.provId !== provId || (l.jusqua && l.jusqua <= dernierMois)) return l;
    fermees.push({ nom: l.nom, jusquaAvant: l.jusqua || "" });
    return { ...l, jusqua: dernierMois };
  });
  return { lignes: res, fermees };
}

// Modèles des nouvelles lignes : une par ligne Duo active à la fin du cycle, avec son poids (mensualité) pour répartir le nouveau montant.
// `outils` : { ligneActive, mensualise } (fonctions de duo.js).
export function modelesDuo(lignes, provId, dernierMois, { ligneActive, mensualise }) {
  const base = (nom) => (nom || "").replace(/ \(cycle [^)]*\)(?: \([^)]*\))?$/, "");
  return lignes.filter((l) => l.provId === provId && ligneActive(l, dernierMois)).map((l) => ({ nom: base(l.nom), mode: l.mode, credit: !!l.credit, poids: mensualise(l) }));
}

// Lignes Duo du cycle suivant : pour chaque modèle, une ligne « avis » (reporter, solder) ou des lignes mensuelles datées (dernier versement ajusté).
// Le montant du plan est réparti entre les modèles selon leur poids ; chaque ligne garde sa répartition (prorata, 50/50…) et son indicateur crédit.
export function lignesDuoCycle(p, plan, modeles, libelleCycle) {
  const dates = datesVersements(p);
  const liste = modeles.length ? modeles : [{ nom: p.nom, mode: "prorata", credit: false, poids: 1 }];
  const somme = liste.reduce((t, x) => t + Math.max(0, x.poids || 0), 0);
  const parts = (montant) => {
    let reste = montant;
    return liste.map((x, i) => { const w = somme > 0 ? Math.max(0, x.poids || 0) / somme : 1 / liste.length; const v = i === liste.length - 1 ? reste : Math.round(montant * w); reste -= v; return v; });
  };
  const n = plan.montants ? plan.montants.length : 1;
  const parMois = plan.montants ? plan.montants.map(parts) : [parts(plan.cible)];   // [mois][ligne]
  const lignes = [];
  liste.forEach((m, k) => {
    const nom = `${m.nom} (cycle ${libelleCycle})`;
    const base = { mode: m.mode || "prorata", credit: !!m.credit, echeanceId: null, provId: p.id, cycle: p.premier };
    if (!plan.montants) { lignes.push({ ...base, nom, montant: parMois[0][k], periode: "avis", depuis: moisDe(dates[0]), jusqua: moisDe(dates[dates.length - 1]) }); return; }
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && parMois[j + 1][k] === parMois[i][k]) j++;
      const unique = i === 0 && j === n - 1;
      if (parMois[i][k] > 0) lignes.push({ ...base, nom: unique ? nom : `${nom} (${moisDe(dates[i])}${j > i ? " à " + moisDe(dates[j]) : ""})`, montant: parMois[i][k], periode: "mensuel", depuis: moisDe(dates[i]), jusqua: moisDe(dates[j]) });
      i = j + 1;
    }
  });
  return lignes;
}

// Annule un renouvellement : retire les lignes du cycle ajouté et rouvre celles qui avaient été fermées.
export function annulerLignesDuo(lignes, provId, cyclePremier, fermees) {
  return lignes.filter((l) => !(l.provId === provId && l.cycle === cyclePremier)).map((l) => {
    const f = l.provId === provId && fermees.find((x) => x.nom === l.nom);
    return f ? { ...l, jusqua: f.jusquaAvant || "" } : l;
  });
}

// Phrase en mots simples pour la carte d'une provision. `fmt` : { euros, dateFr }.
export function phraseProvision(p, s, { euros, dateFr }) {
  const duo = p.mode === "duo" ? " (inclus dans la provision du compte commun)" : "";
  if (s.preleve) return p.renouvelable ? `L'avis a été prélevé le ${dateFr(p.prelevement)}. Touche « Régler et renouveler » pour préparer le cycle suivant.` : `L'avis a été prélevé le ${dateFr(p.prelevement)}.`;
  if (s.faits === 0) return `Le premier versement de ${euros(s.mensuel)} aura lieu le ${dateFr(p.premier)}${duo}.`;
  const avant = p.prelevement ? ` avant le prélèvement du ${dateFr(p.prelevement)}` : "";
  if (!s.restants) return `Provision complète : ${euros(p.total)} mis de côté${avant}.`;
  const v = p.versements || [];
  const dernier = v.length && v[v.length - 1] !== v[0] ? ` Le dernier versement (${euros(v[v.length - 1])}) inclut un ajustement.` : "";
  const report = p.report ? ` Ce cycle ${p.report > 0 ? "tient compte d'un excédent" : "rattrape un manque"} de ${euros(Math.abs(p.report))}.` : "";
  return `Il reste ${s.restants} versement${s.restants > 1 ? "s" : ""} de ${euros(s.mensuel)}${duo}, soit ${euros(s.reste)} à mettre de côté${avant}.${dernier}${report}`;
}
