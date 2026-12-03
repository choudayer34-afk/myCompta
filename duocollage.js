// Lecture de lignes collées dans le tableau de la provision du compte commun.
// Une ligne par dépense : « nom ; montant ; périodicité ; répartition ; crédit » (séparateurs : point-virgule, tabulation ou barre verticale ;
// les colonnes d'un tableur collées avec Tab fonctionnent). Seuls le nom et le montant sont obligatoires.
import { versCentimes, sansAccent } from "./format.js";

export function lireLignesCollees(texte, { nomChr = "Moi", nomAle = "Partenaire" } = {}) {
  const lignes = [], rejets = [];
  const chr = sansAccent(nomChr).trim(), ale = sansAccent(nomAle).trim();
  for (const brut of String(texte || "").split(/\r?\n/)) {
    const ligne = brut.trim();
    if (!ligne) continue;
    const cols = ligne.split(/\t|;|\|/).map((c) => c.trim());
    const nom = cols[0];
    if (!nom) { rejets.push({ ligne, raison: "nom manquant" }); continue; }
    const m = versCentimes(String(cols[1] || "").replace(/€|eur(os)?/gi, ""));
    if (m === null || !(Math.abs(m) > 0)) { rejets.push({ ligne, raison: "montant manquant ou illisible" }); continue; }
    const tp = sansAccent(cols[2] || "");
    const periode = /(^|[^a-z])avis([^a-z]|$)/.test(tp) ? "avis" : /(^|[^a-z])(an|annuel|annuelle|annee)([^a-z]|$)/.test(tp) ? "annuel" : "mensuel";
    const sr = sansAccent(cols[3] || "").trim();
    let mode = "prorata";
    if (sr) {
      if (/50/.test(sr)) mode = "5050";
      else if (/(^|[^a-z])(chr|moi)([^a-z]|$)/.test(sr) || (chr && sr.includes(chr))) mode = "chr";
      else if (/(^|[^a-z])(ale|partenaire|conjoint|compagne|compagnon)([^a-z]|$)/.test(sr) || (ale && sr.includes(ale))) mode = "ale";
    }
    const credit = /^(oui|o|x|1|vrai|true|credit)$/.test(sansAccent(cols[4] || "").trim());
    lignes.push({ nom, montant: Math.abs(m), periode, mode, credit });
  }
  return { lignes, rejets };
}
