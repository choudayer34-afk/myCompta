// Onglet « Provisions » des Budgets : combien je mets de côté, où j'en suis, quand l'avis sera prélevé.
import { etat, pret, lot, nouvelId, serverTimestamp, categoriesTriees, comparerComptes } from "./store.js";
import { euros, versCentimes, versSaisie, aujourdhui, dateFr, sansAccent } from "./format.js";
import { h, modale, champ, selecteur } from "./ui.js";
import { situationProvision, syntheseProvisions, datesVersements, mensualiteProvision, provisionneAu, renouveler, ajouterMois, planVersements, phraseProvision, fermerLignesDuo, lignesDuoCycle, annulerLignesDuo, modelesDuo } from "./provisions.js";
import { PARAMS_DEFAUT, bilanDuo, ligneActive, mensualise } from "./duo.js";
import { aideChamp } from "./infochamp.js";
import { MODELES_DEFAUT, analyserPhraseProvision, plat } from "./provisionsaide.js";
import { VERSION } from "./version.js";
import { suivreBrouillon } from "./brouillon.js";
import { suivante } from "./planning.js";
import { blocCorrections, caseSuppression, appliquerAuxOps, recaler, supprimerOps, opsNonPointees } from "./corrections.js";
import { formPlanifiee } from "./echeancier.js";

const liste = () => ((etat.reglages.find((r) => r.id === "provisions") || {}).liste || []);
// Modèles personnels de provision (même document que la liste, clé distincte : l'écriture de l'une ne touche pas l'autre)
const modelesPerso = () => ((etat.reglages.find((r) => r.id === "provisions") || {}).modeles || []);
const sauverModeles = (modeles) => { const l = lot(); l.set("reglages", "provisions", { modeles }); l.envoyer(); };
const nomCompte = (id) => { const c = etat.comptes.find((x) => x.id === id); return c ? c.nom : "compte inconnu"; };
const lignesDuo = () => (((etat.reglages.find((r) => r.id === "duo")) || {}).lignes || []).map((x) => ({ ...x }));
const ecrireListe = (nouvelle, l = lot()) => { l.set("reglages", "provisions", { liste: nouvelle }); return l; };

// Valeurs de départ pour dupliquer une provision : même montant, dates décalées d'un cycle.
const copieDe = (p) => {
  const cy = p.cycle || p.nb;
  return { nom: `${p.nom} (copie)`, total: p.total, nb: p.nb, premier: ajouterMois(p.premier, cy, +p.premier.slice(8, 10)),
    prelevement: p.prelevement ? ajouterMois(p.prelevement, cy, +p.prelevement.slice(8, 10)) : "", compteId: p.compteId, sourceId: p.sourceId,
    categorieId: p.categorieId, renouvelable: !!p.renouvelable, cycle: p.cycle, mode: p.mode === "duo" ? "duo" : "propre" };
};

// Provision à l'origine d'une échéance (ou null).
export const provisionDeEcheance = (echeanceId) => (echeanceId ? liste().find((x) => x.echeanceId === echeanceId) || null : null);

// p : provision à modifier ; base : valeurs de départ d'une nouvelle provision (duplication).
export function formProvision(p = null, base = null) {
  const dv = p || base || {};
  const comptes = etat.comptes.filter((c) => !c.archive || c.id === p?.compteId).sort(comparerComptes);
  const optComptes = comptes.map((c) => [c.id, c.nom]);
  const iNom = h("input", { type: "text", value: dv.nom || "", placeholder: "Ex. Assurance habitation 2027" });
  const iTotal = h("input", { type: "text", inputmode: "decimal", value: dv.total ? versSaisie(dv.total) : "", placeholder: "1200,00" });
  const iNb = h("input", { type: "number", min: "1", max: "120", value: dv.nb || 12 });
  const iPremier = h("input", { type: "date", value: dv.premier || aujourdhui() });
  const iPrelev = h("input", { type: "date", value: dv.prelevement || "" });
  const iCompte = selecteur(optComptes, dv.compteId || (comptes[0] || {}).id);
  const iSource = selecteur([["", "Aucun : le versement est une recette du compte"], ...optComptes], dv.sourceId || "");
  const cSource = champ("Versement depuis le compte (facultatif)", iSource);
  // Versement : échéance propre, ou ligne de la provision du compte commun (Duo)
  const iMode = selecteur([["propre", "Échéance propre"], ["duo", "Dans la provision du compte commun (Duo)"]], dv.mode || "propre");
  const dejaLiee = p && p.mode === "duo";
  const nomsDuo = { ...PARAMS_DEFAUT, ...((etat.reglages.find((r) => r.id === "duo")) || {}) };
  const moisCourant = aujourdhui().slice(0, 7);
  const toutesLignes = lignesDuo().map((x, i) => [i, x]);
  // Lignes d'anciens cycles : créées par un renouvellement précédent, ou fermées par lui (historique). Les autres sont celles du cycle en cours.
  const fermeesAvant = new Set(p ? (p.historique || []).flatMap((e) => (e.duoFermees || []).map((f) => f.nom)) : []);
  const ancienne = (x) => (x.cycle && x.cycle !== p.premier) || fermeesAvant.has(x.nom);
  // Lignes retrouvées : marquées par le lien (provId) ou, si ce marqueur a été perdu, reconnues par leur nom (noms mémorisés dans la provision)
  const noms0 = new Set(p ? p.duoNoms || [] : []);
  const marquees = p ? toutesLignes.filter(([, x]) => x.provId === p.id && !ancienne(x)) : [];
  const orphelines = p ? toutesLignes.filter(([, x]) => !x.provId && noms0.has(x.nom) && !ancienne(x)) : [];
  const nbTerminees = p ? toutesLignes.filter(([, x]) => x.provId === p.id && ancienne(x)).length : 0;
  const idsLiees = new Set([...marquees, ...orphelines].map(([i]) => i));
  const libres = toutesLignes.filter(([i, x]) => !x.provId && !idsLiees.has(i));
  const libLigne = (x) => `${x.nom || "(sans nom)"} · ${euros(x.montant || 0)} ${x.periode === "annuel" ? "/an" : x.periode === "avis" ? "avis" : "/mois"}`;
  // Une case par ligne Duo : cochée = rattachée à cette provision (décocher détache la ligne)
  const casesLignes = [...marquees.map(([i, x]) => ({ i, x, lie: true, orpheline: false })), ...orphelines.map(([i, x]) => ({ i, x, lie: true, orpheline: true })), ...libres.map(([i, x]) => ({ i, x, lie: false, orpheline: false }))].map((e) => {
    const c = h("input", { type: "checkbox", checked: e.lie ? true : null });
    return { ...e, c, node: h("label", { class: "case" }, c, libLigne(e.x) + (e.lie ? " · rattachée" : "")) };
  });
  const iNouvelle = h("input", { type: "checkbox", checked: !dejaLiee && !libres.length ? true : null });
  const iRepart = selecteur([["prorata", "Prorata des salaires"], ["5050", "50/50"], ["chr", "100 % " + nomsDuo.nomChr], ["ale", "100 % " + nomsDuo.nomAle]], "prorata");
  const indiceLignes = h("p", { class: "note" });
  const iRecherche = h("input", { type: "search", placeholder: "Filtrer les lignes (ex. voiture)", autocomplete: "off" });
  const listeLignes = h("div", {});
  const racine = (nom) => { const i = (nom || "").indexOf("-"); return i > 0 ? nom.slice(0, i).trim() : "Autres"; };
  const motsNom = () => sansAccent(iNom.value).split(/[^a-z0-9]+/).filter((m) => m.length > 2);
  // Affichage : lignes rattachées, puis suggérées d'après le nom de la provision, puis le reste regroupé par préfixe (avant le tiret)
  const rendreLignes = () => {
    const q = sansAccent(iRecherche.value).trim();
    const vues = casesLignes.filter((e) => !q || q.split(/\s+/).every((m) => sansAccent(e.x.nom || "").includes(m)));
    const mots = motsNom();
    const rattachees = vues.filter((e) => e.lie);
    const suggerees = vues.filter((e) => !e.lie && mots.length && mots.some((m) => sansAccent(e.x.nom || "").includes(m)));
    const reste = vues.filter((e) => !e.lie && !suggerees.includes(e));
    const groupes = new Map();
    for (const e of reste) { const r = racine(e.x.nom); if (!groupes.has(r)) groupes.set(r, []); groupes.get(r).push(e); }
    const noeuds = [];
    const section = (titre, liste) => { if (liste.length) noeuds.push(h("h4", { class: "groupe-duo" }, titre), ...liste.map((e) => e.node)); };
    section("Rattachées", rattachees);
    section("Suggérées d'après le nom", suggerees);
    for (const [r, liste] of [...groupes.entries()].sort((x, y) => x[0].localeCompare(y[0], "fr"))) section(r, liste);
    listeLignes.replaceChildren(...(noeuds.length ? noeuds : [h("p", { class: "vide" }, casesLignes.length ? "Aucune ligne ne correspond." : "Aucune ligne dans le tableau Duo.")]));
  };
  rendreLignes();
  const cochees = () => casesLignes.filter((e) => e.c.checked).map((e) => e.x);
  const bTotal = h("button", { type: "button", class: "sec" }, "");
  const bNom = h("button", { type: "button", class: "sec" }, "");
  bTotal.hidden = true; bNom.hidden = true;
  bTotal.addEventListener("click", () => { const m = cochees().reduce((t, x) => t + mensualise(x), 0); const nb = courant().nb || 12; iTotal.value = versSaisie(Math.round(m * nb)); iNb.value = String(nb); aff(); majIndiceLignes(); majRecap(); });
  bNom.addEventListener("click", () => { const x = cochees()[0]; if (x) { iNom.value = x.nom; rendreLignes(); majIndiceLignes(); majRecap(); } });
  const zoneDuo = h("div", {},
    dejaLiee ? h("p", { class: "note" }, "Cette provision est suivie dans les lignes de « Provision du compte commun » (Duo). Les lignes rattachées sont cochées ; décoche une ligne pour la détacher, coche-en d'autres pour les rattacher.") : null,
    dejaLiee ? h("p", { class: "note" }, casesLignes.some((e) => e.lie) ? `Lignes rattachées : ${casesLignes.filter((e) => e.lie).map((e) => e.x.nom || "(sans nom)").join(", ")}.` : `Aucune ligne rattachée trouvée dans Duo : coche celles à rattacher ci-dessous. (application ${VERSION})`) : null,
    h("p", { class: "note" }, "Rattache une ou plusieurs lignes de la provision du compte commun : leurs montants s'additionnent."),
    iRecherche, listeLignes,
    nbTerminees ? h("p", { class: "note" }, `${nbTerminees} ligne(s) de cycles terminés restent dans Duo pour l'historique.`) : null,
    dejaLiee ? null : h("label", { class: "case" }, iNouvelle, "Créer une nouvelle ligne pour cette provision"),
    dejaLiee ? null : champ("Répartition de la nouvelle ligne", iRepart),
    indiceLignes, h("div", { class: "actions" }, bTotal, bNom),
    h("p", { class: "note" }, "Aucune échéance mensuelle n'est créée : le versement est déjà dans la provision du compte commun. Le prélèvement prévu reste créé si la case ci-dessous est cochée."));
  // Cohérence entre les lignes cochées et la mensualité de la provision, et raccourcis de saisie (appelée après l'initialisation du formulaire)
  const majIndiceLignes = () => {
    const toutes = cochees();
    bTotal.hidden = !toutes.length; bNom.hidden = !toutes.length || !!iNom.value.trim();
    if (!toutes.length) { indiceLignes.textContent = ""; return; }
    const mensuel = toutes.reduce((t, x) => t + mensualise(x), 0);
    const c = courant();
    const attendu = c.nb ? Math.round(c.total / c.nb) : 0;
    indiceLignes.textContent = `Lignes rattachées : ${euros(mensuel)} par mois au total. Provision : ${euros(attendu)} par mois${Math.abs(mensuel - attendu) > 1 ? " : écart à vérifier." : " : cohérent."}`;
    bTotal.textContent = `Reprendre le total des lignes : ${euros(Math.round(mensuel * (c.nb || 12)))} (${euros(mensuel)} × ${c.nb || 12} mois)`;
    bNom.textContent = `Nommer la provision « ${toutes[0].nom || "(sans nom)"} »`;
  };
  for (const e of casesLignes) e.c.addEventListener("change", () => { majIndiceLignes(); majRecap(); });
  for (const e of [iTotal, iNb]) e.addEventListener("input", () => majIndiceLignes());
  iRecherche.addEventListener("input", rendreLignes);
  iNom.addEventListener("input", () => { rendreLignes(); majIndiceLignes(); });
  queueMicrotask(() => { majIndiceLignes(); majRecap(); });
  const majMode = () => { zoneDuo.hidden = iMode.value !== "duo"; cSource.hidden = iMode.value === "duo"; };
  iMode.addEventListener("change", majMode);
  majMode();
  const iCat = selecteur([["", "— aucune —"], ...categoriesTriees(false, dv.categorieId).map((c) => [c.id, c.libelle])], dv.categorieId || "");
  const iCreer = h("input", { type: "checkbox", checked: p ? !!(p.echeanceId || p.operationId) : true });
  const iRenouv = h("input", { type: "checkbox", checked: !!dv.renouvelable });
  const iCycle = h("input", { type: "number", min: "1", max: "120", value: dv.cycle || dv.nb || 12 });
  const indice = h("p", { class: "note" });
  const bPropose = h("button", { type: "button", class: "sec" }, "");
  bPropose.hidden = true;
  const recapFinal = h("p", { class: "recap-prov" });
  const erreur = h("p", { class: "erreur" });
  const courant = () => ({ total: Math.abs(versCentimes(iTotal.value) || 0), nb: Math.floor(Number(iNb.value)) || 0, premier: iPremier.value });
  function aff() {
    const c = courant();
    const m = mensualiteProvision(c);
    const d = c.nb && c.premier ? datesVersements(c) : [];
    indice.textContent = m && d.length ? `${euros(m)} par mois du ${dateFr(d[0])} au ${dateFr(d[d.length - 1])}.` + (c.total - m * c.nb ? ` Écart d'arrondi : ${euros(c.total - m * c.nb)}.` : "") : "";
    const propose = d.length ? suivante(d[d.length - 1], "mensuel", +c.premier.slice(8, 10)) : "";
    if (!p && !iPrelev.value && propose) iPrelev.placeholder = dateFr(propose);
    bPropose.hidden = !!iPrelev.value || !propose;
    if (propose) { bPropose.textContent = "Utiliser la date proposée : " + dateFr(propose); bPropose.onclick = () => { iPrelev.value = propose; aff(); majRecap(); }; }
  }
  // Récapitulatif en clair de ce qui sera créé
  function majRecap() {
    const c = courant();
    if (!c.total || !c.nb || !c.premier) { recapFinal.textContent = ""; return; }
    const m = mensualiteProvision(c), d = datesVersements(c), n = cochees().length;
    const lieu = iMode.value === "duo" ? `dans la provision du compte commun (${n} ligne${n > 1 ? "s" : ""} rattachée${n > 1 ? "s" : ""})` : `échéance mensuelle vers ${nomCompte(iCompte.value)}`;
    recapFinal.textContent = `${c.nb} versement${c.nb > 1 ? "s" : ""} de ${euros(m)} du ${dateFr(d[0])} au ${dateFr(d[d.length - 1])}, ${lieu}` + (iPrelev.value ? ` · prélèvement de ${euros(c.total)} le ${dateFr(iPrelev.value)}` : "") + ".";
  }
  for (const e of [iTotal, iNb, iPremier, iPrelev]) e.addEventListener("input", () => { aff(); majRecap(); });
  for (const e of [iMode, iCompte]) e.addEventListener("change", () => majRecap());
  aff();
  const corr = p && p.echeanceId ? blocCorrections(p.echeanceId) : { noeud: null, valeurs: () => ({}) };
  const supp = p && p.echeanceId ? caseSuppression(p.echeanceId) : { noeud: null, coche: () => false, ops: [], nb: 0 };
  const opPrelev = p && p.operationId ? etat.operations.find((o) => o.id === p.operationId && o.statut === "encours") : null;
  const casePrelev = opPrelev ? h("label", { class: "case" }, h("input", { type: "checkbox", id: "supp-prelev" }), "Supprimer aussi le prélèvement prévu (non pointé)") : null;
  const btnSave = h("button", { type: "submit" }, "Enregistrer");
  const bPrec = h("button", { type: "button", class: "sec", onclick: () => allerA(etape - 1) }, "‹ Précédent");
  const bSuiv = h("button", { type: "button", onclick: () => suivant() }, "Suivant ›");
  const actions = h("div", { class: "actions" }, bPrec, bSuiv, btnSave,
    h("button", { type: "button", class: "sec", onclick: () => dialogue.close() }, "Annuler"),
    p && h("button", { type: "button", class: "danger", onclick: () => {
      const avecVersements = supp.coche(), avecPrelev = !!(casePrelev && casePrelev.querySelector("input").checked);
      if (!confirm("Supprimer cette provision ? L'échéance mensuelle est supprimée." + (avecVersements || avecPrelev ? " Les opérations non pointées cochées sont supprimées aussi." : " Les opérations déjà créées et le prélèvement prévu sont conservés."))) return;
      const l = lot();
      if (p.echeanceId) l.del("planifiees", p.echeanceId);
      if (p.mode === "duo") l.set("reglages", "duo", { lignes: lignesDuo().map((x) => (x.provId === p.id ? { ...x, provId: null } : x)) });
      if (avecVersements) supprimerOps(l, supp.ops);
      if (avecPrelev) l.del("operations", p.operationId);
      ecrireListe(liste().filter((x) => x.id !== p.id), l).envoyer();
      dialogue.close();
    } }, "Supprimer"));
  // ── Aides à la saisie : modèles (prédéfinis et personnels) et phrase dictée ou écrite ──
  let modelesLocaux = modelesPerso();
  const zoneModeles = h("div", { class: "chips-modeles" });
  const infoModele = h("p", { class: "note" });
  const appliquerModele = (m) => {
    if (!iNom.value.trim()) iNom.value = m.nom;
    if (m.total) iTotal.value = versSaisie(m.total);
    iNb.value = String(m.nb || 12);
    iCycle.value = String(m.cycle || m.nb || 12);
    iRenouv.checked = !!m.renouvelable;
    if (m.renouvelable) avancees.open = true;
    if (m.mode) { iMode.value = m.mode; majMode(); }
    let cat = m.categorieId;
    if (!cat && m.mot) { const k = etat.categories.find((c) => plat(c.nom).includes(m.mot)); cat = k && k.id; }
    if (cat && !iCat.value) iCat.value = cat;
    if (m.compteId && comptes.some((c) => c.id === m.compteId)) iCompte.value = m.compteId;
    if (m.sourceId !== undefined && (!m.sourceId || comptes.some((c) => c.id === m.sourceId))) iSource.value = m.sourceId || "";
    aff(); majRecap(); majIndiceLignes();
    infoModele.textContent = `Modèle « ${m.nom} » appliqué : ${m.nb || 12} mois${m.renouvelable ? ", renouvelable" : ""}. Complète le montant et les dates.`;
  };
  const rendreModeles = () => {
    zoneModeles.replaceChildren(
      ...MODELES_DEFAUT.map((m) => h("button", { type: "button", class: "sec chip", onclick: () => appliquerModele(m) }, m.nom)),
      ...modelesLocaux.map((m) => h("span", { class: "chip-perso" },
        h("button", { type: "button", class: "sec chip", onclick: () => appliquerModele(m) }, "⭐ " + m.nom),
        h("button", { type: "button", class: "sec chip chip-x", "aria-label": "Supprimer le modèle " + m.nom, onclick: () => {
          if (!confirm(`Supprimer le modèle « ${m.nom} » ?`)) return;
          modelesLocaux = modelesLocaux.filter((x) => x.id !== m.id); sauverModeles(modelesLocaux); rendreModeles();
        } }, "✕"))));
  };
  rendreModeles();
  const iNomModele = h("input", { type: "text", placeholder: "Nom du modèle (ex. Assurance voiture)", autocomplete: "off" });
  const infoSauve = h("p", { class: "note" });
  const bSauveModele = h("button", { type: "button", class: "sec", onclick: () => {
    const nomM = iNomModele.value.trim();
    if (!nomM) { infoSauve.textContent = "Donne un nom au modèle."; return; }
    const c = courant();
    const nouveau = { id: "m" + Date.now(), nom: nomM, total: c.total || 0, nb: c.nb || 12, cycle: Math.floor(Number(iCycle.value)) || c.nb || 12, renouvelable: iRenouv.checked,
      mode: iMode.value, categorieId: iCat.value || null, compteId: iCompte.value || null, sourceId: iSource.value || "" };
    modelesLocaux = [...modelesLocaux.filter((x) => x.nom !== nomM), nouveau];
    sauverModeles(modelesLocaux); rendreModeles();
    iNomModele.value = ""; infoSauve.textContent = `Modèle « ${nomM} » enregistré.`;
  } }, "Enregistrer comme modèle");
  const zoneSauveModele = h("details", { class: "plus" }, h("summary", {}, "Enregistrer ces réglages comme modèle"), iNomModele, bSauveModele, infoSauve);

  const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const iPhrase = h("textarea", { rows: "3", class: "dictee", placeholder: "Ex. Assurance voiture 1033,20 € par an, prélevée le 15 décembre", autocomplete: "off", "aria-label": "Phrase de provision" });
  const apercuPhrase = h("div", { class: "apercu-voix" });
  const erreurPhrase = h("p", { class: "erreur" });
  const infoPhrase = h("p", { class: "note" });
  const comprendre = () => analyserPhraseProvision(iPhrase.value, aujourdhui(), { categories: etat.categories });
  const bRemplir = h("button", { type: "button" }, "Remplir le formulaire");
  bRemplir.disabled = true;
  const majApercuPhrase = () => {
    if (!iPhrase.value.trim()) { apercuPhrase.replaceChildren(); bRemplir.disabled = true; return; }
    const r = comprendre();
    const ligne = (lib, val, ok) => h("div", { class: "ligne-voix" + (ok ? "" : " manque") }, h("span", { class: "lib" }, lib), h("span", { class: "val" }, val || "à compléter"));
    apercuPhrase.replaceChildren(ligne("Nom", r.nom, !!r.nom), ligne("Total", r.total ? euros(r.total) : "", !!r.total),
      ligne("Durée", r.nb ? `${r.nb} mois${r.renouvelable ? " · renouvelable" : ""}` : "", !!r.nb),
      ligne("Premier versement", r.prelevement ? dateFr(r.premier) : "", !!r.prelevement), ligne("Prélèvement", r.prelevement ? dateFr(r.prelevement) : "", !!r.prelevement),
      r.mode ? ligne("Versement", "Provision du compte commun", true) : null,
      ...r.avertissements.map((a) => h("p", { class: "note" }, "⚠ " + a)));
    bRemplir.disabled = false;
  };
  iPhrase.addEventListener("input", majApercuPhrase);
  let rec = null, ecoute = false;
  const bMicro = h("button", { type: "button", class: "sec" }, "🎤 Dicter");
  bMicro.addEventListener("click", () => {
    erreurPhrase.textContent = "";
    if (ecoute) { rec && rec.stop(); return; }
    try {
      rec = new SR();
      rec.lang = "fr-FR"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onresult = (ev) => { iPhrase.value = [...ev.results].map((x) => x[0].transcript).join(" ").trim(); majApercuPhrase(); };
      rec.onerror = (ev) => {
        erreurPhrase.textContent = ev.error === "not-allowed" || ev.error === "service-not-allowed"
          ? "Micro ou reconnaissance vocale non autorisés ici. Touche le micro du clavier pour dicter, ou autorise le micro dans les réglages."
          : ev.error === "no-speech" ? "Aucune voix détectée, réessaie." : "Reconnaissance vocale indisponible : " + ev.error;
      };
      rec.onend = () => { ecoute = false; bMicro.textContent = "🎤 Dicter"; bMicro.classList.remove("actif-filtre"); };
      rec.start();
      ecoute = true; bMicro.textContent = "⏹ Arrêter"; bMicro.classList.add("actif-filtre");
    } catch (e) { erreurPhrase.textContent = "Reconnaissance vocale indisponible : utilise le micro du clavier."; ecoute = false; }
  });
  if (!SR) bMicro.hidden = true;
  bRemplir.addEventListener("click", () => {
    const r = comprendre();
    try { if (rec && ecoute) rec.abort(); } catch (e) { /* sans effet */ }
    if (r.nom) iNom.value = r.nom;
    if (r.total) iTotal.value = versSaisie(r.total);
    if (r.nb) iNb.value = String(r.nb);
    iCycle.value = String(r.cycle || r.nb || 12);
    iRenouv.checked = r.renouvelable; if (r.renouvelable) avancees.open = true;
    iPremier.value = r.premier;
    if (r.prelevement) iPrelev.value = r.prelevement;
    if (r.mode) { iMode.value = r.mode; majMode(); }
    if (r.categorieId) iCat.value = r.categorieId;
    aff(); majRecap(); majIndiceLignes();
    infoPhrase.textContent = "Formulaire rempli d'après ta phrase : vérifie le récapitulatif.";
    if (vue === "assistant") {   // va directement au récapitulatif, ou à la première étape incomplète
      etape = 3;
      for (const n of [1, 2]) { const m = messageEtape(n); if (m) { etape = n; majVue(); erreur.textContent = m; return; } }
      majVue();
    }
  });
  const blocAides = h("div", {},
    h("p", { class: "note" }, "Pars d'un modèle :"), zoneModeles, infoModele,
    h("details", { class: "plus" }, h("summary", {}, "🎤 Dire ou écrire une phrase"),
      h("p", { class: "note" }, "Dis ou écris par exemple : « assurance voiture 1033,20 € par an, prélevée le 15 décembre ». Le formulaire se remplit, tu vérifies."),
      iPhrase, h("div", { class: "actions" }, bMicro, bRemplir), apercuPhrase, erreurPhrase, infoPhrase));
  const lireVue = () => { try { return localStorage.getItem("compta.provision.vue") === "complet" ? "complet" : "assistant"; } catch (e) { return "assistant"; } };
  const ecrireVue = (v) => { try { localStorage.setItem("compta.provision.vue", v); } catch (e) { /* sans effet */ } };
  let vue = p ? "complet" : lireVue();   // la modification d'une provision existante ouvre le formulaire complet
  let etape = 1;
  const titresEtapes = ["Quoi", "Quand", "Comment"];
  const etapes = h("p", { class: "etapes" });
  const bDepuisDuo = h("button", { type: "button", class: "sec", onclick: () => { iMode.value = "duo"; majMode(); majRecap(); if (vue === "assistant") { etape = 3; majVue(); } } }, "Partir de lignes du compte commun (Duo)…");
  const aideRenouv = aideChamp("Renouvelable et durée du cycle", h("p", {}, "Une provision renouvelable repart après chaque prélèvement : les dates avancent de la durée du cycle (12 mois pour un avis annuel, 3 ou 6 pour une période plus courte)."), h("p", {}, "Le cycle peut commencer n'importe quel mois : ce sont les dates du premier versement et du prélèvement qui le définissent."));
  const aideMode = aideChamp("Échéance propre ou compte commun ?", h("p", {}, "Échéance propre : l'application crée une échéance mensuelle qui verse la provision sur le compte choisi."), h("p", {}, "Compte commun : le versement est déjà compris dans les deux versements mensuels de la provision du compte commun (Duo). Aucune échéance n'est créée ; la provision est suivie à partir des lignes Duo rattachées (une ou plusieurs)."));
  const avancees = h("details", { class: "plus" }, h("summary", {}, "Options avancées : renouvellement"),
    h("label", { class: "case" }, iRenouv, "Renouvelable : le cycle repart après chaque prélèvement"),
    champ("Durée du cycle (mois) : décalage des dates au renouvellement", iCycle), aideRenouv);
  avancees.open = !!dv.renouvelable;
  const sec1 = h("div", {}, p ? null : blocAides, champ("Nom", iNom), champ("Total de l'avis (€)", iTotal), champ("Catégorie du prélèvement (facultatif)", iCat), p ? null : bDepuisDuo);
  const sec2 = h("div", {}, champ("Nombre de mois de versement", iNb), champ("Premier versement", iPremier), indice,
    champ("Date du prélèvement de l'avis", iPrelev), bPropose, avancees);
  const sec3 = h("div", {}, champ("Versement", iMode), aideMode, zoneDuo, champ("Compte qui reçoit la provision", iCompte), cSource,
    h("label", { class: "case" }, iCreer, p ? "Mettre à jour l'échéance mensuelle et le prélèvement" : "Créer l'échéance mensuelle et le prélèvement dans mes comptes"),
    h("p", { class: "note" }, "Les opérations créées ne sont pas marquées « à exporter »."), zoneSauveModele, corr.noeud, supp.noeud, casePrelev);
  const sections = [sec1, sec2, sec3];
  const bVue = h("button", { type: "button", class: "lien" }, "");
  bVue.addEventListener("click", () => { vue = vue === "assistant" ? "complet" : "assistant"; if (!p) ecrireVue(vue); etape = 1; majVue(); });
  // Brouillon : proposé à la réouverture si la fenêtre a été fermée avant l'enregistrement
  const brouillon = suivreBrouillon("provision", { nom: iNom, total: iTotal, nb: iNb, premier: iPremier, prelev: iPrelev, compte: iCompte, source: iSource, mode: iMode, cat: iCat, creer: iCreer, renouv: iRenouv, cycle: iCycle },
    { actif: !p, extra: { lire: () => ({ etape }), appliquer: (x) => { if (vue === "assistant" && x.etape) { etape = x.etape; majVue(); } } } });
  const { dialogue, formulaire } = modale(p ? "Provision" : "Nouvelle provision", [brouillon.banniere, bVue, etapes, sec1, sec2, sec3, recapFinal, erreur, actions]);
  function majVue() {
    const asst = vue === "assistant";
    sections.forEach((sec, i) => { sec.hidden = asst && etape !== i + 1; });
    etapes.hidden = !asst; etapes.textContent = `Étape ${etape}/3 · ${titresEtapes[etape - 1]}`;
    bPrec.hidden = !asst || etape === 1; bSuiv.hidden = !asst || etape === 3; btnSave.hidden = asst && etape !== 3;
    recapFinal.hidden = asst && etape !== 3;
    bVue.textContent = asst ? "Passer au formulaire complet" : "Passer à l'assistant";
    erreur.textContent = "";
  }
  // Vérification par étape (les champs ne portent plus d'attribut « required » : les étapes masquées bloqueraient l'enregistrement)
  function messageEtape(n) {
    const c = courant();
    if (n === 1) { if (!iNom.value.trim()) return "Indiquez un nom."; if (!c.total) return "Saisissez le total de l'avis."; }
    if (n === 2) { if (!c.nb || c.nb < 1) return "Indiquez le nombre de mois de versement."; if (!iPremier.value) return "Indiquez la date du premier versement."; if (!iPrelev.value) return "Indiquez la date du prélèvement de l'avis."; }
    return "";
  }
  function suivant() { const m = messageEtape(etape); if (m) { erreur.textContent = m; return; } etape = Math.min(3, etape + 1); majVue(); }
  function allerA(n) {
    for (let i = etape; i < n; i++) { const m = messageEtape(i); if (m) { erreur.textContent = m; return; } }
    etape = Math.max(1, Math.min(3, n)); majVue();
  }
  majVue();
  formulaire.addEventListener("submit", (e) => {
    e.preventDefault();
    if (vue === "assistant" && etape < 3) { suivant(); return; }
    for (const n of [1, 2]) { const m = messageEtape(n); if (m) { etape = n; majVue(); erreur.textContent = m; return; } }
    const c = courant();
    if (!c.total || !c.nb) { erreur.textContent = "Total ou nombre de mois invalide."; return; }
    if (iSource.value && iSource.value === iCompte.value) { erreur.textContent = "Choisissez deux comptes différents."; return; }
    const nom = iNom.value.trim();
    const fiche = { id: p?.id || nouvelId("reglages"), nom, total: c.total, nb: c.nb, premier: c.premier, prelevement: iPrelev.value, compteId: iCompte.value, sourceId: iSource.value || null,
      categorieId: iCat.value || null, echeanceId: p?.echeanceId || null, operationId: p?.operationId || null, duoNoms: p?.duoNoms || [],
      renouvelable: iRenouv.checked, cycle: Math.floor(Number(iCycle.value)) || c.nb, report: p?.report || 0, historique: p?.historique || [], versements: p?.versements || null,
      mode: iMode.value };
    const l = lot();
    const duo = iMode.value === "duo";
    if (duo) {
      const lignesD = lignesDuo();
      let touche = false;
      for (const e of casesLignes) {
        if (e.c.checked && (!e.lie || e.orpheline)) { lignesD[e.i] = { ...lignesD[e.i], provId: fiche.id }; touche = true; }
        else if (!e.c.checked && e.lie && !e.orpheline) { lignesD[e.i] = { ...lignesD[e.i], provId: null }; touche = true; }
      }
      if (!dejaLiee && (iNouvelle.checked || !lignesD.some((x) => x.provId === fiche.id))) {
        const dd = datesVersements(fiche);
        lignesD.push({ nom, montant: fiche.total, periode: "avis", mode: iRepart.value, credit: false, depuis: dd[0].slice(0, 7), jusqua: dd[dd.length - 1].slice(0, 7), echeanceId: null, provId: fiche.id });
        touche = true;
      }
      fiche.duoNoms = lignesD.filter((x) => x.provId === fiche.id && !(x.cycle && x.cycle !== fiche.premier)).map((x) => x.nom);
      if (touche) l.set("reglages", "duo", { lignes: lignesD });
    }
    if (iCreer.checked && !duo) {
      const m = mensualiteProvision(fiche), dates = datesVersements(fiche), ancre = +fiche.premier.slice(8, 10);
      fiche.echeanceId = fiche.echeanceId || nouvelId("planifiees");
      const virement = !!fiche.sourceId;
      const echeance = { nom, commentaire: "Provision", info: "", aExporter: false, montant: virement ? -m : m, compteId: virement ? fiche.sourceId : fiche.compteId,
        virementCompteId: virement ? fiche.compteId : null, nature: virement ? "virement" : "autre", categorieId: null, frequence: "mensuel",
        prochaine: p && p.premier === fiche.premier && p.nb === fiche.nb ? (etat.planifiees.find((x) => x.id === fiche.echeanceId) || {}).prochaine || fiche.premier : fiche.premier,
        jourAncre: ancre, dateFin: dates[dates.length - 1] };
      if (!p?.echeanceId) echeance.cree = serverTimestamp();
      const c = corr.valeurs();
      if (c.recaler) echeance.prochaine = fiche.premier;
      l.set("planifiees", fiche.echeanceId, echeance);
      if (p && p.echeanceId) {
        const suppr = new Set(c.recaler && c.depuis ? recaler(l, p.echeanceId, c.depuis).map((o) => o.id) : []);
        if (c.appliquer) appliquerAuxOps(l, { ...echeance, id: fiche.echeanceId }, opsNonPointees(p.echeanceId).filter((o) => !suppr.has(o.id)));
      }
    }
    if (iCreer.checked) {
      fiche.operationId = fiche.operationId || nouvelId("operations");
      const op = { nom: `${nom} (prélèvement)`, commentaire: "Provision", date: fiche.prelevement, statut: "encours", datePointage: null, info: "", aExporter: false,
        compteId: fiche.compteId, montant: -fiche.total, nature: "autre", categorieId: fiche.categorieId, aClasser: !fiche.categorieId, virementId: null };
      if (!p?.operationId) op.cree = serverTimestamp();
      const existante = p?.operationId && etat.operations.find((o) => o.id === p.operationId);
      if (!existante || existante.statut !== "pointe") l.set("operations", fiche.operationId, op);
    }
    ecrireListe(p ? liste().map((x) => (x.id === p.id ? fiche : x)) : [...liste(), fiche], l).envoyer();
    brouillon.effacer();
    dialogue.close();
  });
}

// Parts de chacun dans la provision du compte commun (mois en cours), d'après les lignes Duo suivies par cette provision.
function partsDuo(p) {
  const P = { ...PARAMS_DEFAUT, ...((etat.reglages.find((r) => r.id === "duo")) || {}) };
  const b = bilanDuo({ params: P, chrPartagees: 0, mois: aujourdhui().slice(0, 7) });
  const ls = b.lignes.filter((x) => x.provId === p.id);
  return ls.length ? { noms: ls.map((x) => x.nom), nomChr: P.nomChr, nomAle: P.nomAle, chr: ls.reduce((t, x) => t + x.chr, 0), ale: ls.reduce((t, x) => t + x.ale, 0) } : null;
}

// Règlement et renouvellement : écart entre le provisionné et le montant réellement réglé, report ou ajustement, montant du cycle suivant.
function formRenouvellement(p) {
  const duo = p.mode === "duo";
  const op = p.operationId ? etat.operations.find((o) => o.id === p.operationId && o.statut !== "annule") : null;
  const provisionne = provisionneAu(p, p.prelevement);
  const iRegle = h("input", { type: "text", inputmode: "decimal", autocomplete: "off", value: versSaisie(op ? Math.abs(op.montant) : p.total) });
  const iEcart = selecteur([["reporter", "Reporter : lisser l'écart sur les mensualités du cycle suivant"], ["dernier", "Solder sur le dernier versement du cycle suivant"], ["solder", "Solder : clore l'écart sans ajustement"]], "reporter");
  const iSuivant = selecteur([["regle", "Reprendre le montant réglé"], ["garde", `Garder le montant actuel (${euros(p.total)})`], ["autre", "Saisir un autre montant"]], "regle");
  const iAutre = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", autocomplete: "off" });
  const cAutre = champ("Autre montant (€)", iAutre);
  const majOp = op && op.statut === "encours" ? h("input", { type: "checkbox" }) : null;
  let majOpTouche = false;
  if (majOp) majOp.addEventListener("change", () => { majOpTouche = true; });
  const cMajOp = majOp ? h("label", { class: "case" }, majOp, "Mettre à jour le prélèvement prévu au montant réglé") : null;
  const recap = h("div", { class: "carte synthese-budget" });
  const apercu = h("p", { class: "note" });
  const comparatif = h("div", {});
  const erreur = h("p", { class: "erreur" });
  const ligne = (a, b, cls) => h("div", { class: "ligne-synthese" }, h("span", {}, a), h("strong", { class: cls || "" }, b));
  const regle = () => Math.abs(versCentimes(iRegle.value) || 0);
  const totalSuivant = () => (iSuivant.value === "regle" ? regle() : iSuivant.value === "garde" ? p.total : Math.abs(versCentimes(iAutre.value) || 0));
  const maxMois = () => (duo ? p.nb : 1);   // échéance propre : l'ajustement ne porte que sur le dernier versement
  function maj() {
    cAutre.hidden = iSuivant.value !== "autre";
    const r = regle(), e = provisionne - r;
    if (majOp && !majOpTouche) majOp.checked = r > 0 && r !== Math.abs(op.montant);
    recap.replaceChildren(ligne("Provisionné à la date du prélèvement", euros(provisionne)), ligne("Réglé", euros(r)),
      ligne(e >= 0 ? "Excédent" : "Manque", euros(Math.abs(e)), e >= 0 ? "pos" : "neg"),
      p.total && r ? ligne("Écart avec le montant prévu", `${r >= p.total ? "+" : ""}${(((r - p.total) / p.total) * 100).toFixed(1).replace(".", ",")} %`) : null);
    const t = totalSuivant();
    if (!(t > 0)) { apercu.textContent = ""; comparatif.replaceChildren(); return; }
    const montrer = (mode) => { const pl = planVersements({ total: t, ecart: e, mode, nb: p.nb, maxMois: maxMois() }); return pl.montants ? `${euros(pl.montants[0])} par mois, puis ${euros(pl.montants[pl.montants.length - 1])} le dernier mois` : `${euros(Math.round(pl.cible / p.nb))} par mois`; };
    comparatif.replaceChildren(h("p", {}, h("strong", {}, "Avec tes chiffres (" + (e >= 0 ? "excédent " : "manque ") + euros(Math.abs(e)) + ") :")),
      h("p", {}, `Reporter : ${montrer("reporter")}.`), h("p", {}, `Solder sur le dernier versement : ${montrer("dernier")}.`), h("p", {}, `Solder : ${montrer("solder")}.`));
    const plan = planVersements({ total: t, ecart: e, mode: iEcart.value, nb: p.nb, maxMois: maxMois() });
    const pre = dateFr(ajouterMois(p.prelevement, p.cycle || p.nb, +p.prelevement.slice(8, 10)));
    apercu.textContent = plan.montants
      ? `Cycle suivant : ${euros(plan.montants[0])} par mois, dernier versement ${euros(plan.montants[plan.montants.length - 1])} · prélèvement le ${pre}.`
      : `Cycle suivant : ${euros(Math.round(plan.cible / p.nb))} par mois · prélèvement le ${pre}.`;
  }
  for (const e of [iRegle, iAutre]) e.addEventListener("input", maj);
  for (const e of [iEcart, iSuivant]) e.addEventListener("change", maj);
  function valider() {
    const r = regle(), t = totalSuivant();
    if (!r) { erreur.textContent = "Saisissez le montant réglé."; return; }
    if (!t) { erreur.textContent = "Saisissez le montant du cycle suivant."; return; }
    const l = lot();
    const nouvelleOp = p.operationId ? nouvelId("operations") : null;
    const { suivant, plan } = renouveler(p, { regle: r, provisionne, mode: iEcart.value, totalSuivant: t, nouvelleOperationId: nouvelleOp, maxMois: maxMois() });
    const entree = suivant.historique[suivant.historique.length - 1];
    if (majOp && majOp.checked) l.set("operations", op.id, { montant: -r });
    if (nouvelleOp) l.set("operations", nouvelleOp, { nom: `${p.nom} (prélèvement)`, commentaire: "Provision", date: suivant.prelevement, statut: "encours", datePointage: null, info: "", aExporter: false,
      compteId: p.compteId, montant: -suivant.total, nature: "autre", categorieId: p.categorieId || null, aClasser: !p.categorieId, virementId: null, cree: serverTimestamp() });
    const dates = datesVersements(suivant);
    if (duo) {
      // Provision du compte commun : on ferme les lignes du cycle terminé et on en ouvre de nouvelles (les mois passés ne changent pas)
      const anciennes = datesVersements(p);
      const dernierMois = anciennes[anciennes.length - 1].slice(0, 7);
      const avant = lignesDuo();
      const modeles = modelesDuo(avant, p.id, dernierMois, { ligneActive, mensualise });
      const res = fermerLignesDuo(avant, p.id, dernierMois);
      const a1 = suivant.premier.slice(0, 4), a2 = dates[dates.length - 1].slice(0, 4);
      const nouvelles = lignesDuoCycle(suivant, plan, modeles, a1 === a2 ? a1 : a1 + "-" + a2);
      l.set("reglages", "duo", { lignes: [...res.lignes, ...nouvelles] });
      entree.duoFermees = res.fermees;
      entree.avant.duoNoms = p.duoNoms || [];
      suivant.duoNoms = [...new Set(nouvelles.map((x) => x.nom))];
    } else {
      const ech = p.echeanceId && etat.planifiees.find((x) => x.id === p.echeanceId);
      if (ech) {
        const signe = ech.montant < 0 ? -1 : 1;
        const regulier = mensualiteProvision(suivant);
        let dateFinEch = dates[dates.length - 1] || null;
        const dernier = plan.montants ? plan.montants[plan.montants.length - 1] : null;
        if (plan.montants && dernier !== regulier && dates.length >= 2) {
          dateFinEch = dates[dates.length - 2];
          const idAjust = nouvelId("planifiees");
          const dd = dates[dates.length - 1];
          l.set("planifiees", idAjust, { nom: `${p.nom} (ajustement)`, commentaire: "Provision", info: "", aExporter: false, montant: signe * dernier, compteId: ech.compteId, virementCompteId: ech.virementCompteId || null,
            nature: ech.nature || "autre", categorieId: null, frequence: "mensuel", prochaine: dd, jourAncre: +dd.slice(8, 10), dateFin: dd, cree: serverTimestamp() });
          entree.annexeId = idAjust;
        }
        l.set("planifiees", ech.id, { montant: signe * regulier, prochaine: !ech.prochaine || ech.prochaine < suivant.premier ? suivant.premier : ech.prochaine, dateFin: dateFinEch });
      }
    }
    ecrireListe(liste().map((x) => (x.id === p.id ? suivant : x)), l).envoyer();
    dialogue.close();
  }
  const { dialogue, formulaire } = modale(`Règlement : ${p.nom}`, h("div", {},
    h("p", { class: "note" }, op ? "Le montant réglé est celui de l'opération de prélèvement ; modifiez-le si le règlement réel est différent." : "Aucune opération de prélèvement liée : saisissez le montant réglé."),
    champ("Montant réglé (€)", iRegle), cMajOp, recap, champ("Écart", iEcart),
    aideChamp("Reporter, solder sur le dernier versement ou solder ?", h("p", {}, "Reporter : l'excédent ou le manque est réparti sur toutes les mensualités du cycle suivant."), h("p", {}, "Solder sur le dernier versement : les mensualités restent régulières, le dernier versement absorbe l'écart."), h("p", {}, "Solder : l'écart est clos, le cycle suivant repart du seul montant choisi."), comparatif), champ("Montant du cycle suivant", iSuivant), cAutre, apercu,
    duo ? h("p", { class: "note" }, "Les lignes de la provision du compte commun sont fermées au dernier mois du cycle puis rouvertes : les mois passés ne changent pas.") : null,
    erreur,
    h("div", { class: "actions" }, h("button", { type: "button", onclick: valider }, "Valider le règlement"), h("button", { type: "button", class: "sec", onclick: () => dialogue.close() }, "Annuler"))));
  formulaire.addEventListener("submit", (e) => e.preventDefault());
  maj();
}

// Retour au cycle précédent (annule le dernier renouvellement)
function annulerRenouvellement(p) {
  const dernier = (p.historique || [])[(p.historique || []).length - 1];
  if (!dernier || !dernier.avant) return;
  if (!confirm("Annuler le dernier renouvellement et revenir au cycle précédent ? Le prélèvement prévu du nouveau cycle est supprimé s'il n'est pas pointé. Un montant de prélèvement déjà corrigé reste tel quel.")) return;
  const l = lot();
  const retour = { ...p, premier: dernier.avant.premier, prelevement: dernier.avant.prelevement, total: dernier.avant.total, report: dernier.avant.report || 0,
    versements: dernier.avant.versements || null, operationId: dernier.avant.operationId || null, duoNoms: dernier.avant.duoNoms || p.duoNoms || [], historique: p.historique.slice(0, -1) };
  const nouvelle = p.operationId && p.operationId !== retour.operationId ? etat.operations.find((o) => o.id === p.operationId) : null;
  if (nouvelle && nouvelle.statut === "encours") l.del("operations", nouvelle.id);
  if (p.mode === "duo") l.set("reglages", "duo", { lignes: annulerLignesDuo(lignesDuo(), p.id, p.premier, dernier.duoFermees || []) });
  if (dernier.annexeId) l.del("planifiees", dernier.annexeId);
  const ech = p.mode !== "duo" && p.echeanceId && etat.planifiees.find((x) => x.id === p.echeanceId);
  if (ech) { const dates = datesVersements(retour); l.set("planifiees", ech.id, { montant: (ech.montant < 0 ? -1 : 1) * mensualiteProvision(retour), dateFin: dates[dates.length - 1] || null }); }
  ecrireListe(liste().map((x) => (x.id === p.id ? retour : x)), l).envoyer();
}

export function monter(conteneur) {
  const corps = h("div", {});
  conteneur.replaceChildren(corps);
  function maj() {
    if (!pret()) { corps.replaceChildren(h("p", { class: "vide" }, "Chargement…")); return; }
    const auj = aujourdhui();
    const l = liste();
    const sy = syntheseProvisions(l, auj);
    const noeuds = [h("div", { class: "actions" }, h("button", { type: "button", onclick: () => formProvision() }, "+ Nouvelle provision"))];
    if (!l.length) {
      noeuds.push(h("div", { class: "carte" }, h("p", {}, "Aucune provision."),
        h("p", { class: "note" }, "Une provision met de côté, chaque mois, une part d'un avis réglé en une fois. Exemple : avis de 1 200 € pour 2027 → 100 € par mois, prélevés d'un coup à la fin.")));
    } else {
      noeuds.push(h("div", { class: "carte", "data-resume": `${euros(sy.parMois)} / mois · ${euros(sy.provisionne)} provisionnés` }, h("h3", { class: "titre-carte" }, "Vue d'ensemble"),
        h("div", { class: "ligne-synthese" }, h("span", {}, "Je provisionne chaque mois"), h("strong", {}, euros(sy.parMois))),
        h("div", { class: "ligne-synthese" }, h("span", {}, "Déjà provisionné"), h("strong", {}, euros(sy.provisionne))),
        h("div", { class: "ligne-synthese" }, h("span", {}, "Reste à provisionner"), h("strong", {}, euros(sy.reste))),
        sy.prelevements.length ? h("div", {}, h("p", { class: "note" }, "Prélèvements à venir :"), ...sy.prelevements.map((x) => h("div", { class: "ligne-synthese" }, h("span", {}, `${dateFr(x.date)} · ${x.nom}`), h("strong", {}, euros(x.montant))))) : null));
      for (const { p, s } of sy.lignes) {
        const pct = p.total ? Math.max(0, Math.min(100, Math.round(100 * (s.preleve ? 100 : s.provisionne / p.total)))) : 0;
        const statut = s.preleve ? (p.renouvelable ? "Prélevé : à renouveler" : "Prélevé") : s.faits === 0 ? `Premier versement le ${dateFr(p.premier)}` : s.restants ? `Prochain versement le ${dateFr(s.prochainVersement)}` : "Provision complète";
        noeuds.push(h("div", { class: "carte", "data-resume": `${euros(s.provisionne)} sur ${euros(p.total)}` }, h("h3", { class: "titre-carte" }, p.nom),
          h("div", { class: "barre-budget vert", role: "img", "aria-label": `${pct} % provisionné` }, h("span", { class: "reel", style: `width:${pct}%` })),
          h("p", { class: "phrase-prov" }, phraseProvision(p, s, { euros, dateFr })),
          h("div", { class: "ligne-synthese" }, h("span", {}, "Provisionné"), h("strong", {}, `${euros(s.provisionne)} sur ${euros(p.total)}`)),
          h("div", { class: "ligne-synthese" }, h("span", {}, "Chaque mois"), h("strong", {}, `${euros(s.mensuel)} × ${s.nb}`)),
          h("div", { class: "ligne-synthese" }, h("span", {}, "Prélèvement"), h("strong", {}, p.prelevement ? dateFr(p.prelevement) : "non daté")),
          s.moisAvantPrelevement != null ? h("p", { class: "note" }, s.moisAvantPrelevement <= 0 ? "Prélèvement ce mois-ci." : `Dans ${s.moisAvantPrelevement} mois.`) : null,
          h("p", { class: "note" }, `${statut} · compte : ${nomCompte(p.compteId)}${p.sourceId ? ` · versé depuis : ${nomCompte(p.sourceId)}` : ""}`),
          p.mode === "duo" ? h("p", { class: "note" }, (() => { const d = partsDuo(p); return d ? `Provision du compte commun (${d.noms.join(", ")}), ce mois-ci : ${d.nomChr} ${euros(d.chr)} · ${d.nomAle} ${euros(d.ale)}` : `Provision du compte commun : aucune ligne rattachée n'est active ce mois-ci${(p.duoNoms || []).length ? " (" + p.duoNoms.join(", ") + ")" : ""}`; })()) : null,
          p.versements && p.versements.length && p.versements[p.versements.length - 1] !== p.versements[0] ? h("p", { class: "note" }, `Dernier versement ajusté : ${euros(p.versements[p.versements.length - 1])}`) : null,
          p.report ? h("p", { class: "note" }, `${p.report > 0 ? "Excédent" : "Manque"} reporté du cycle précédent : ${euros(Math.abs(p.report))}`) : null,
          (p.historique || []).length ? h("p", { class: "note" }, (() => { const d = p.historique[p.historique.length - 1]; return `Dernier règlement : ${dateFr(d.date)} · ${euros(d.regle)} · ${d.ecart >= 0 ? "excédent" : "manque"} ${euros(Math.abs(d.ecart))}`; })()) : null,
          h("div", { class: "actions" },
            p.renouvelable && s.preleve ? h("button", { type: "button", onclick: () => formRenouvellement(p) }, "Régler et renouveler") : null,
            h("button", { type: "button", class: "sec", onclick: () => formProvision(p) }, "Modifier"),
            h("button", { type: "button", class: "sec", onclick: () => formProvision(null, copieDe(p)) }, "Dupliquer"),
            etat.planifiees.find((x) => x.id === p.echeanceId) ? h("button", { type: "button", class: "sec", onclick: () => formPlanifiee(etat.planifiees.find((x) => x.id === p.echeanceId)) }, "Ouvrir l'échéance") : null,
            (p.historique || []).length ? h("button", { type: "button", class: "sec", onclick: () => annulerRenouvellement(p) }, "Annuler le dernier renouvellement") : null)));
      }
    }
    corps.replaceChildren(...noeuds);
  }
  maj();
  return { maj };
}
