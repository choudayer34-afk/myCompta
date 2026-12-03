// Tri et regroupement des opérations d'un compte (aucun accès au DOM ni à Firebase).
import { rapprocherRemboursements } from "./remboursements.js";
// Regrouper : jour, mois, catégorie, tranche de montant, ou rien. Trier : date, montant (valeur absolue), catégorie, nom.
export const OPTIONS_GROUPE = [["jour", "Regrouper : jour"], ["mois", "Regrouper : mois"], ["categorie", "Regrouper : catégorie"], ["montant", "Regrouper : tranche de montant"], ["identique", "Regrouper : montants identiques"], ["rembourse", "Regrouper : remboursements (partiels compris)"], ["aucun", "Sans regroupement"]];
export const OPTIONS_TRI = [["date_desc", "Trier : date ↓"], ["date_asc", "Trier : date ↑"], ["montant_desc", "Trier : montant ↓ (valeur absolue)"], ["montant_asc", "Trier : montant ↑ (valeur absolue)"], ["categorie_az", "Trier : catégorie A-Z"], ["nom_az", "Trier : nom A-Z"]];
export const GROUPE_DEFAUT = "jour", TRI_DEFAUT = "date_desc";

// Tranches de montant (valeur absolue, en centimes), de la plus grande à la plus petite
const TRANCHES = [[100000, "1 000 € et plus"], [50000, "De 500 à 1 000 €"], [10000, "De 100 à 500 €"], [2000, "De 20 à 100 €"], [0, "Moins de 20 €"]];
const absM = (o) => Math.abs(o.montant);
const plusRecent = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

// `libCat(o)` : libellé « parent › sous-catégorie » ou chaîne vide. Retourne une nouvelle liste triée (tri stable).
export function trierOperations(lignes, tri, libCat) {
  const lib = (o) => libCat(o) || "";
  const parCat = (a, b) => { const ca = lib(a), cb = lib(b); return ca === cb ? 0 : !ca ? 1 : !cb ? -1 : ca.localeCompare(cb, "fr"); };
  const cmps = {
    date_desc: (a, b) => plusRecent(a, b) || parCat(a, b),
    date_asc: (a, b) => -plusRecent(a, b) || parCat(a, b),
    // Valeur absolue : une dépense et son remboursement (même montant, signes opposés) se suivent ; à égalité, la dépense d'abord
    montant_desc: (a, b) => absM(b) - absM(a) || a.montant - b.montant || plusRecent(a, b),
    montant_asc: (a, b) => absM(a) - absM(b) || a.montant - b.montant || plusRecent(a, b),
    categorie_az: (a, b) => parCat(a, b) || plusRecent(a, b),
    nom_az: (a, b) => (a.nom || "").localeCompare(b.nom || "", "fr") || plusRecent(a, b)
  };
  return [...lignes].sort(cmps[tri] || cmps[TRI_DEFAUT]);
}

const statsDe = (ops, euros) => {
  const actives = ops.filter((o) => o.statut !== "annule");
  const sorties = actives.filter((o) => o.montant < 0).reduce((t, o) => t - o.montant, 0);
  const entrees = actives.filter((o) => o.montant > 0).reduce((t, o) => t + o.montant, 0);
  return [`${ops.length} opération${ops.length > 1 ? "s" : ""}`, sorties > 0 ? `sorties ${euros(sorties)}` : "", entrees > 0 ? `entrées ${euros(entrees)}` : ""].filter(Boolean).join(" · ");
};

// Retourne [{ cle, titre, stats, ops }] dans l'ordre d'affichage. `lignes` est déjà triée (trierOperations).
// outils : { libCat, jourTitre, moisTitre, euros }. Les statistiques portent sur toutes les opérations du groupe.
export function grouperOperations(lignes, regroupe, tri, { libCat, jourTitre, moisTitre, euros }) {
  if (regroupe === "aucun") return [{ cle: "tout", titre: null, stats: null, ops: lignes }];
  if (regroupe === "rembourse") {
    // Chaque groupe : une dépense et les remboursements rattachés (totaux ou partiels), avec le reste à charge
    const g = rapprocherRemboursements(lignes).map((p) => ({ cle: p.depense.id, ops: [p.depense, ...p.remboursements], p }));
    const dAbs = (x) => -x.p.depense.montant;
    g.sort((a, b) => (tri === "montant_desc" ? dAbs(b) - dAbs(a) : tri === "montant_asc" ? dAbs(a) - dAbs(b) : (a.p.depense.date < b.p.depense.date ? 1 : a.p.depense.date > b.p.depense.date ? -1 : 0) * (tri === "date_asc" ? -1 : 1)));
    for (const x of g) {
      const { depense, total, reste, taux } = x.p;
      x.titre = `↔ ${depense.nom || "Dépense"} · ${euros(-depense.montant)}`;
      x.stats = reste <= 0 ? (reste < 0 ? `remboursé ${euros(total)}, plus que la dépense : à vérifier` : "remboursée en totalité") : `remboursé ${euros(total)} (${Math.round(taux * 100)} %) · reste à charge ${euros(reste)}`;
    }
    return g;
  }
  if (regroupe === "identique") {
    // Montants retrouvés au moins deux fois (valeur absolue) ; « ↔ » quand il y a à la fois une dépense et une recette : remboursement possible
    const m = new Map();
    for (const o of lignes) { const k = String(absM(o)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
    const g = [...m.entries()].filter(([, ops]) => ops.length >= 2).map(([cle, ops]) => ({ cle, ops }));
    g.sort((a, b) => (+b.cle - +a.cle) * (tri === "montant_asc" ? -1 : 1));
    for (const x of g) {
      const actives = x.ops.filter((o) => o.statut !== "annule");
      const deuxSens = actives.some((o) => o.montant < 0) && actives.some((o) => o.montant > 0);
      x.titre = (deuxSens ? "↔ " : "") + euros(+x.cle); x.stats = statsDe(x.ops, euros);
    }
    return g;
  }
  const cleDe = {
    jour: (o) => o.date,
    mois: (o) => o.date.slice(0, 7),
    categorie: (o) => (o.virementId ? "~virement" : o.categorieId || "~sans"),
    montant: (o) => String(TRANCHES.find(([seuil]) => absM(o) >= seuil)[0])
  }[regroupe] || ((o) => o.date);
  const map = new Map();
  for (const o of lignes) { const k = cleDe(o); if (!map.has(k)) map.set(k, []); map.get(k).push(o); }
  let groupes = [...map.entries()].map(([cle, ops]) => ({ cle, ops }));
  if (regroupe === "jour" || regroupe === "mois") {
    groupes.sort((a, b) => (a.cle < b.cle ? 1 : a.cle > b.cle ? -1 : 0) * (tri === "date_asc" ? -1 : 1));
    for (const g of groupes) { g.titre = regroupe === "jour" ? jourTitre(g.cle) : moisTitre(g.cle); g.stats = regroupe === "mois" ? statsDe(g.ops, euros) : null; }
  } else if (regroupe === "categorie") {
    const sorties = (g) => g.ops.filter((o) => o.statut !== "annule" && o.montant < 0).reduce((t, o) => t - o.montant, 0);
    const special = (g) => (g.cle === "~sans" ? 2 : g.cle === "~virement" ? 1 : 0);
    groupes.sort((a, b) => special(a) - special(b) || sorties(b) - sorties(a));
    for (const g of groupes) { g.titre = g.cle === "~virement" ? "Virements" : g.cle === "~sans" ? "Sans catégorie" : libCat(g.ops[0]) || "Sans catégorie"; g.stats = statsDe(g.ops, euros); }
  } else {
    groupes.sort((a, b) => (+b.cle - +a.cle) * (tri === "montant_asc" ? -1 : 1));
    for (const g of groupes) { g.titre = TRANCHES.find(([seuil]) => String(seuil) === g.cle)[1]; g.stats = statsDe(g.ops, euros); }
  }
  return groupes;
}
