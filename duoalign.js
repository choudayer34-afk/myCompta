// Alignement de « à exporter » sur le Duo : ce qui compte dans le Duo est exactement ce qui est « à exporter ».
// Calcule, à partir des listes « retirées » et « ajoutées à la main » de chaque mois, les opérations dont l'export doit changer
// pour que les montants du Duo restent identiques. Aucun accès au DOM ni à Firebase.

export function planAlignement(operations, planifiees, reglages) {
  const docs = reglages.filter((r) => /^duo_\d{4}-\d{2}$/.test(r.id));
  const exclus = new Set(docs.flatMap((d) => d.exclus || []));
  const inclus = new Set(docs.flatMap((d) => d.inclus || []));
  const ecritures = [];
  const resume = { depensesRetirees: 0, depensesAjoutees: 0, recettesRetirees: 0, remboursementsDeduits: 0, echeancesRecettes: 0 };
  for (const o of operations) {
    if (o.virementId || o.statut === "annule" || !o.montant) continue;
    // Règle actuelle du Duo : une dépense compte si « à exporter » ou ajoutée à la main, sauf si retirée ; une recette ne compte que si ajoutée à la main
    const partage = !exclus.has(o.id) && (o.montant < 0 ? !!o.aExporter || inclus.has(o.id) : inclus.has(o.id));
    if (!!o.aExporter === partage) continue;
    ecritures.push(["operations", o.id, { aExporter: partage }]);
    if (o.montant < 0) resume[partage ? "depensesAjoutees" : "depensesRetirees"]++;
    else resume[partage ? "remboursementsDeduits" : "recettesRetirees"]++;
  }
  // Les recettes planifiées créeraient des opérations « à exporter » donc déduites : elles ne le sont pas aujourd'hui
  for (const p of planifiees) if (!p.virementCompteId && p.montant > 0 && p.aExporter) { ecritures.push(["planifiees", p.id, { aExporter: false }]); resume.echeancesRecettes++; }
  return { ecritures, resume };
}

// Phrase résumant les changements (pour la confirmation)
export function phraseAlignement(r) {
  const p = [
    r.depensesRetirees && `${r.depensesRetirees} dépense(s) retirée(s) du Duo passent en « non exportée »`,
    r.depensesAjoutees && `${r.depensesAjoutees} dépense(s) ajoutée(s) à la main passent en « à exporter »`,
    r.recettesRetirees && `${r.recettesRetirees} recette(s) non déduite(s) passent en « non exportée »`,
    r.remboursementsDeduits && `${r.remboursementsDeduits} remboursement(s) déduit(s) passent en « à exporter »`,
    r.echeancesRecettes && `${r.echeancesRecettes} échéance(s) de recette passent en « non exportée »`
  ].filter(Boolean);
  return p.length ? p.join(" ; ") + "." : "Aucune opération à modifier.";
}
