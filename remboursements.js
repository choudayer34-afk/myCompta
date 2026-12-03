// Rapprochement dépenses / remboursements, totaux ou partiels, parmi les opérations affichées d'un compte.
// Un remboursement (recette) est rattaché à la dépense qui le précède, sans la dépasser, d'après le montant, le nom et la catégorie.
// C'est une proposition à vérifier. Aucun accès au DOM ni à Firebase.
import { sansAccent } from "./format.js";

const MOTS_VIDES = new Set(["remboursement", "rembt", "remb", "rbt", "virement", "vir", "paiement", "carte", "achat", "prelevement", "prlv", "cb", "avoir", "retour", "les", "des", "pour", "sur", "avec", "par", "aux", "une", "dans", "chez"]);
const mots = (o) => new Set(sansAccent(o.nom || "").split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m) && !/^\d+$/.test(m)));
const jours = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const parDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

// Retourne [{ depense, remboursements: [...], total, reste, taux }] (reste ≤ 0 : remboursée en totalité)
export function rapprocherRemboursements(lignes, { fenetre = 120 } = {}) {
  const actives = lignes.filter((o) => o.statut !== "annule" && !o.virementId && o.montant);
  const depenses = actives.filter((o) => o.montant < 0).map((o) => ({ o, mots: mots(o) }));
  const groupes = new Map();
  for (const r of actives.filter((o) => o.montant > 0)) {
    const rm = mots(r);
    let meilleur = null;
    for (const { o: d, mots: dm } of depenses) {
      const ecart = jours(d.date, r.date), dAbs = -d.montant;
      if (ecart < 0 || ecart > fenetre || r.montant > dAbs * 1.005) continue;   // après la dépense, sans la dépasser
      const ratio = r.montant / dAbs;
      const exact = r.montant === dAbs;
      const nom = [...rm].some((m) => dm.has(m));
      const memeCat = !!d.categorieId && d.categorieId === r.categorieId;
      if (!(exact || nom || (memeCat && ratio >= 0.3 && ecart <= 60))) continue;
      const score = (exact ? 4 : 0) + (nom ? 3 : 0) + (memeCat ? 2 : 0) + (ratio >= 0.5 ? 1 : 0) + (ecart <= 30 ? 1 : 0);
      if (!meilleur || score > meilleur.score || (score === meilleur.score && ecart < meilleur.ecart)) meilleur = { d, score, ecart };
    }
    if (!meilleur) continue;
    if (!groupes.has(meilleur.d.id)) groupes.set(meilleur.d.id, { depense: meilleur.d, remboursements: [] });
    groupes.get(meilleur.d.id).remboursements.push(r);
  }
  return [...groupes.values()].map(({ depense, remboursements }) => {
    const total = remboursements.reduce((t, r) => t + r.montant, 0);
    return { depense, remboursements: remboursements.sort(parDate), total, reste: -depense.montant - total, taux: total / -depense.montant };
  });
}
