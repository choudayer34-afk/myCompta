import { etat, pret, nouvelId, lot, ecrireEnParallele, serverTimestamp, categoriesTriees, comparerComptes } from "./store.js";
import { ecrituresEcheances, FREQUENCES, libelleFrequence, estTerminee, suivante, nbJoursSemaine, moisDesSeances, montantEcheance } from "./planning.js";
import { euros, versCentimes, versSaisie, dateFr, aujourdhui } from "./format.js";
import { h, modale, champ, selecteur } from "./ui.js";
import { blocCorrections, caseSuppression, appliquerAuxOps, recaler, supprimerOps, opsNonPointees } from "./corrections.js";
import * as vueProvisions from "./provisionsui.js";
import { defautsCompte, exportPourSens } from "./calc.js";
import { finDuMois } from "./vuesolde.js";
import { suivreBrouillon } from "./brouillon.js";
import { NATURES } from "./operations.js";
import { libelleCategorie } from "./recherche.js";

// Crée les opérations « en cours » de toutes les échéances jusqu'à la fin du mois courant (dates futures du mois comprises). Sans risque de doublon : identifiants déterministes.
// Retourne { nb, fini } ; `fini` se résout quand le serveur a confirmé (jamais hors connexion).
export function genererEcheances() {
  if (!etat.uid) return { nb: 0, fini: Promise.resolve() };
  const ids = new Set(etat.operations.map((o) => o.id));
  const { ecritures, nb } = ecrituresEcheances(etat.planifiees, ids, finDuMois(), serverTimestamp());
  if (!ecritures.length) return { nb: 0, fini: Promise.resolve() };
  const fini = ecrireEnParallele(ecritures).catch((e) => console.error("Échéances", e));
  return { nb, fini };
}

export function formPlanifiee(p = null) {
  const virement = !!(p && p.virementCompteId);
  const comptes = etat.comptes.filter((c) => !c.archive || c.id === p?.compteId).sort(comparerComptes);
  const optComptes = comptes.map((c) => [c.id, c.nom]);

  const iType = selecteur([["operation", "Opération"], ["virement", "Virement entre comptes"]], virement ? "virement" : "operation");
  const iNom = h("input", { type: "text", value: p?.nom || "", autocomplete: "off" });
  const iCom = h("input", { type: "text", value: p?.commentaire || "" });
  const iSens = selecteur([["-1", "Dépense"], ["1", "Recette"]], p && !virement && p.montant > 0 ? "1" : "-1");
  const iMontant = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", value: p ? versSaisie(p.montant) : "" });
  const iCompte = selecteur(optComptes, p?.compteId || (comptes[0] || {}).id);
  const iDest = selecteur(optComptes, p?.virementCompteId || (comptes.find((c) => c.id !== (p?.compteId || comptes[0]?.id)) || {}).id);
  const iNature = selecteur(NATURES, p?.nature || "autre");
  const iCat = selecteur([["", "— aucune —"], ...categoriesTriees(false, p?.categorieId).map((c) => [c.id, c.libelle])], p?.categorieId || "");
  const iFreq = selecteur(FREQUENCES, p?.frequence || "mensuel");
  const iProchaine = h("input", { type: "date", value: p?.prochaine || aujourdhui() });
  const iFin = h("input", { type: "date", value: p?.dateFin || "" });
  const iNombre = h("input", { type: "number", min: "1", max: "600", inputmode: "numeric", placeholder: "Ex. 10" });
  const indiceFin = h("small", { class: "indice-fin" });
  // Date de la dernière échéance quand on indique un nombre d'échéances (la prochaine échéance compte pour la première).
  function dateDuNieme(n) {
    let d = iProchaine.value;
    for (let i = 1; i < n && d; i++) d = suivante(d, iFreq.value, +iProchaine.value.slice(8, 10));
    return d;
  }
  function majNombre() {
    const n = Math.floor(Number(iNombre.value));
    if (n >= 1 && iProchaine.value) { iFin.value = dateDuNieme(n); indiceFin.textContent = `Dernière échéance : ${dateFr(iFin.value)}`; }
    else indiceFin.textContent = "";
  }
  iNombre.addEventListener("input", majNombre);
  iProchaine.addEventListener("change", majNombre);
  iFreq.addEventListener("change", majNombre);
  iFin.addEventListener("input", () => { iNombre.value = ""; indiceFin.textContent = ""; });
  // ── Montant calculé selon le nombre de séances du mois ──
  const s0 = p?.seances || null;
  const iSeancesOn = h("input", { type: "checkbox", checked: s0 ? true : null });
  const cSeancesOn = h("label", { class: "case" }, iSeancesOn, "Montant selon le nombre de séances du mois");
  const iTarif = h("input", { type: "text", inputmode: "decimal", placeholder: "36,00", value: s0 ? versSaisie(s0.tarif) : "" });
  const iJour = selecteur([["1", "Lundi"], ["2", "Mardi"], ["3", "Mercredi"], ["4", "Jeudi"], ["5", "Vendredi"], ["6", "Samedi"], ["0", "Dimanche"]], String(s0 ? s0.jour : 1));
  const iDecal = selecteur([["0", "Du mois de l'échéance"], ["-1", "Du mois précédent"]], String(s0 ? s0.decalage || 0 : 0));
  const iFraisM = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", value: s0 && s0.fraisMensuels ? versSaisie(s0.fraisMensuels) : "" });
  const iFraisU = h("input", { type: "text", inputmode: "decimal", placeholder: "0,00", value: s0 && s0.fraisUniques ? versSaisie(s0.fraisUniques) : "" });
  const forces = { ...(p?.seancesMois || {}) };   // nombre de séances modifié à la main, par mois
  const tableSeances = h("div", {});
  const MOIS_LONG = (ym) => new Date(ym + "-01T12:00:00").toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
  const fiche = () => ({ montant: -1, virementCompteId: null, premiere: p?.premiere || iProchaine.value, seancesMois: forces,
    seances: { tarif: Math.abs(versCentimes(iTarif.value) || 0), jour: +iJour.value, decalage: +iDecal.value, fraisMensuels: Math.abs(versCentimes(iFraisM.value) || 0), fraisUniques: Math.abs(versCentimes(iFraisU.value) || 0) } });
  function majSeances() {
    const zone = [cTarif, cJour, cDecal, cFraisM, cFraisU, tableSeances];
    zone.forEach((e) => e.classList.toggle("cache", !iSeancesOn.checked));
    cMontant.classList.toggle("cache", iSeancesOn.checked);
    if (!iSeancesOn.checked || !iProchaine.value) { tableSeances.replaceChildren(); return; }
    const f = fiche();
    const lignes = [];
    let d = iProchaine.value;
    for (let i = 0; i < 12 && d && (!iFin.value || d <= iFin.value); i++) {
      const date = d, mois = moisDesSeances(f, date), calcule = nbJoursSemaine(mois, f.seances.jour);
      const montant = h("strong", {}, "");
      const saisie = h("input", { type: "number", min: "0", max: "10", inputmode: "numeric", value: String(Number.isFinite(forces[mois]) ? forces[mois] : calcule), "aria-label": `Séances de ${MOIS_LONG(mois)}` });
      const maj = () => { montant.textContent = euros(Math.abs(montantEcheance({ ...fiche(), seancesMois: forces }, date))); };
      saisie.addEventListener("input", () => { const n = Math.floor(Number(saisie.value)); if (Number.isFinite(n) && n >= 0 && n !== calcule) forces[mois] = n; else delete forces[mois]; maj(); });
      maj();
      lignes.push(h("div", { class: "ligne-seance" }, h("span", {}, `${dateFr(date)}`), h("small", {}, `séances de ${MOIS_LONG(mois)}`), saisie, montant));
      d = suivante(d, iFreq.value, +iProchaine.value.slice(8, 10));
    }
    tableSeances.replaceChildren(h("p", { class: "note" }, "Séances et montant de chaque échéance. Modifie le nombre pour une séance annulée ou ajoutée ; les frais uniques s'ajoutent à la première échéance."), ...lignes);
  }
  const cTarif = champ("Tarif par séance (€)", iTarif), cJour = champ("Jour des séances", iJour), cDecal = champ("Séances comptées", iDecal);
  const cFraisM = champ("Frais mensuels (€)", iFraisM), cFraisU = champ("Frais uniques à la première échéance (€)", iFraisU);
  for (const e of [iSeancesOn, iTarif, iJour, iDecal, iFraisM, iFraisU, iProchaine, iFreq, iFin]) e.addEventListener(e.tagName === "SELECT" || e.type === "checkbox" || e.type === "date" ? "change" : "input", majSeances);
  const iInfo = h("input", { type: "text", value: p?.info || "" });
  const iExport = h("input", { type: "checkbox", checked: p ? !!p.aExporter : exportPourSens(defautsCompte(etat.comptes.find((c) => c.id === iCompte.value)).export, +iSens.value) });
  const cExport = h("label", { class: "case" }, iExport, "Inclure dans l'export (opérations créées)");
  if (!p) {
    // Nouvelle planifiée : l'export suit la règle du compte et le sens, tant qu'on n'y a pas touché
    let exportTouche = false;
    iExport.addEventListener("change", () => { exportTouche = true; });
    const majExport = () => { if (!exportTouche) iExport.checked = exportPourSens(defautsCompte(etat.comptes.find((c) => c.id === iCompte.value)).export, +iSens.value); };
    iCompte.addEventListener("change", majExport);
    iSens.addEventListener("change", majExport);
  }
  const erreur = h("p", { class: "erreur" });

  const cSens = champ("Sens", iSens);
  const cMontant = champ("Montant (€)", iMontant);
  const cCompte = champ("Compte", iCompte);
  const cDest = champ("Compte destination", iDest);
  const cNature = champ("Nature", iNature);
  const cCat = champ("Catégorie", iCat);

  function basculer() {
    const v = iType.value === "virement";
    cSens.hidden = v; cDest.hidden = !v; cNature.hidden = v; cCat.hidden = v;
    cCompte.querySelector("label").textContent = v ? "Compte source (débité)" : iSens.value === "1" ? "Compte crédité" : "Compte débité";
  }
  iType.addEventListener("change", basculer);
  iSens.addEventListener("change", basculer);

  const corr = p ? blocCorrections(p.id) : { noeud: null, valeurs: () => ({}) };
  const supp = p ? caseSuppression(p.id) : { noeud: null, coche: () => false };
  const provision = p ? vueProvisions.provisionDeEcheance(p.id) : null;
  const lienProvision = provision ? h("p", { class: "note" }, `Cette échéance vient de la provision « ${provision.nom} ». `,
    h("button", { type: "button", class: "sec", onclick: () => { dialogue.close(); vueProvisions.formProvision(provision); } }, "Ouvrir la provision")) : null;
  const btnSave = h("button", { type: "submit" }, "Enregistrer");
  const bPrec = h("button", { type: "button", class: "sec", onclick: () => allerA(etape - 1) }, "‹ Précédent");
  const bSuiv = h("button", { type: "button", onclick: () => suivant() }, "Suivant ›");
  const actions = h("div", { class: "actions" },
    bPrec, bSuiv, btnSave,
    h("button", { type: "button", class: "sec", onclick: () => dialogue.close() }, "Annuler"),
    p && h("button", { type: "button", class: "danger", onclick: () => {
      const avecOps = supp.coche();
      if (!confirm(avecOps ? `Supprimer cette opération planifiée et ${supp.nb} opération(s) non pointée(s) déjà créée(s) ? Les opérations pointées sont conservées.` : "Supprimer cette opération planifiée ? Les opérations déjà créées sont conservées.")) return;
      const l = lot(); l.del("planifiees", p.id);
      if (avecOps) supprimerOps(l, supp.ops);
      l.envoyer();
      dialogue.close();
    } }, "Supprimer")
  );

  const cType = champ("Type de saisie", iType);
  const ctrlComptes = h("div", {}), ctrlDates = h("div", {});
  const sec1 = h("div", {}, cType, champ("Nom", iNom), cSens, cMontant, cSeancesOn, cTarif, cJour, cDecal, cFraisM, cFraisU, tableSeances, cCompte, cDest, ctrlComptes, cCat);
  const sec2 = h("div", {}, champ("Fréquence", iFreq), champ("Prochaine échéance", iProchaine), champ("Nombre d'échéances (facultatif, calcule la date de fin)", iNombre),
    champ("Date de fin (facultative)", iFin), indiceFin, ctrlDates);
  const sec3 = h("div", {}, cNature, champ("Commentaire", iCom), champ("Info", iInfo), cExport, lienProvision, corr.noeud, supp.noeud);
  const sections = [sec1, sec2, sec3];
  const lireVue = () => { try { return localStorage.getItem("compta.echeance.vue") === "complet" ? "complet" : "assistant"; } catch (e) { return "assistant"; } };
  const ecrireVue = (v) => { try { localStorage.setItem("compta.echeance.vue", v); } catch (e) { /* sans effet */ } };
  let vue = p ? "complet" : lireVue();   // la modification d'une échéance existante ouvre le formulaire complet
  let etape = 1;
  const titresEtapes = ["Quoi", "Quand", "Options"];
  const etapes = h("p", { class: "etapes" });
  const recapFinal = h("p", { class: "recap-prov" });
  const bVue = h("button", { type: "button", class: "lien" }, "");
  bVue.addEventListener("click", () => { vue = vue === "assistant" ? "complet" : "assistant"; if (!p) ecrireVue(vue); etape = 1; majVue(); });
  // Brouillon : proposé à la réouverture si la fenêtre a été fermée avant l'enregistrement
  const brouillon = suivreBrouillon("echeance", { type: iType, nom: iNom, com: iCom, sens: iSens, montant: iMontant, compte: iCompte, dest: iDest, nature: iNature, cat: iCat, freq: iFreq, prochaine: iProchaine, fin: iFin,
    nombre: iNombre, info: iInfo, exp: iExport, seancesOn: iSeancesOn, tarif: iTarif, jour: iJour, decal: iDecal, fraisM: iFraisM, fraisU: iFraisU },
    { actif: !p, extra: { lire: () => ({ etape }), appliquer: (x) => { if (vue === "assistant" && x.etape) { etape = x.etape; majVue(); } } } });
  const { dialogue, formulaire } = modale(p ? "Opération planifiée" : "Nouvelle opération planifiée", [brouillon.banniere, bVue, etapes, sec1, sec2, sec3, recapFinal, erreur, actions]);
  if (p) cType.hidden = true;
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
    if (n === 1) {
      if (!iNom.value.trim()) return "Indiquez un nom.";
      if (iSeancesOn.checked) { if (!(Math.abs(versCentimes(iTarif.value) || 0) > 0)) return "Indique le tarif par séance."; }
      else { const m = versCentimes(iMontant.value); if (m === null || m === 0) return "Saisissez un montant."; }
      if (!iCompte.value) return "Choisissez un compte.";
      if (iType.value === "virement" && iCompte.value === iDest.value) return "Choisissez deux comptes différents.";
    }
    if (n === 2) {
      if (!iProchaine.value) return "Indiquez la prochaine échéance.";
      if (iFin.value && iFin.value < iProchaine.value) return "La date de fin précède la prochaine échéance.";
    }
    return "";
  }
  function suivant() { const m = messageEtape(etape); if (m) { erreur.textContent = m; return; } etape = Math.min(3, etape + 1); majVue(); }
  function allerA(n) {
    for (let i = etape; i < n; i++) { const m = messageEtape(i); if (m) { erreur.textContent = m; return; } }
    etape = Math.max(1, Math.min(3, n)); majVue();
  }
  // Contrôles en direct, avec correction proposée
  const alerte = (texte, bouton, action) => h("p", { class: "alerte-saisie" }, "⚠ " + texte + " ", h("button", { type: "button", class: "sec", onclick: () => { action(); majControles(); majRecap(); } }, bouton));
  function majControles() {
    const c1 = [], c2 = [];
    if (iType.value === "virement" && iCompte.value && iCompte.value === iDest.value) c1.push(alerte("Le compte source et le compte destination sont identiques.", "Choisir un autre compte", () => { const autre = comptes.find((c) => c.id !== iCompte.value); if (autre) iDest.value = autre.id; }));
    if (iFin.value && iProchaine.value && iFin.value < iProchaine.value) c2.push(alerte("La date de fin précède la prochaine échéance.", "Effacer la date de fin", () => { iFin.value = ""; iNombre.value = ""; majNombre(); }));
    ctrlComptes.replaceChildren(...c1); ctrlDates.replaceChildren(...c2);
  }
  // Récapitulatif en clair de ce qui sera créé
  function majRecap() {
    const v = iType.value === "virement";
    const nomCompte = (id) => (comptes.find((c) => c.id === id) || {}).nom || "";
    const m = iSeancesOn.checked ? null : versCentimes(iMontant.value);
    if ((!iSeancesOn.checked && !m) || !iProchaine.value) { recapFinal.textContent = ""; return; }
    const quoi = v ? "Virement" : iSens.value === "1" ? "Recette" : "Dépense";
    const montant = iSeancesOn.checked ? `montant selon les séances (tarif ${euros(Math.abs(versCentimes(iTarif.value) || 0))})` : euros(Math.abs(m));
    recapFinal.textContent = `${quoi} de ${montant}, ${libelleFrequence(iFreq.value).toLowerCase()} à partir du ${dateFr(iProchaine.value)}${iFin.value ? ` jusqu'au ${dateFr(iFin.value)}` : ""} · ${nomCompte(iCompte.value)}${v ? " → " + nomCompte(iDest.value) : ""}.`;
  }
  for (const e of [iType, iSens, iCompte, iDest, iFreq, iSeancesOn]) e.addEventListener("change", () => { majControles(); majRecap(); });
  for (const e of [iProchaine, iFin]) e.addEventListener("change", () => { majControles(); majRecap(); });
  for (const e of [iNombre, iMontant, iTarif]) e.addEventListener("input", () => { majControles(); majRecap(); });
  majVue(); majControles(); majRecap();
  basculer();
  majSeances();

  formulaire.addEventListener("submit", (e) => {
    e.preventDefault();
    if (vue === "assistant" && etape < 3) { suivant(); return; }
    for (const n of [1, 2]) { const m = messageEtape(n); if (m) { etape = n; majVue(); erreur.textContent = m; return; } }
    const seancesOn = iSeancesOn.checked;
    const fSeances = fiche();
    if (seancesOn && !fSeances.seances.tarif) { erreur.textContent = "Indique le tarif par séance."; return; }
    const typique = seancesOn ? Math.round(fSeances.seances.tarif * 52 / 12) + fSeances.seances.fraisMensuels : 0;
    const saisi = seancesOn ? typique : versCentimes(iMontant.value);
    if (saisi === null || saisi === 0) { erreur.textContent = "Montant invalide."; return; }
    const v = iType.value === "virement";
    if (!iCompte.value) { erreur.textContent = "Choisissez un compte."; return; }
    if (v && iCompte.value === iDest.value) { erreur.textContent = "Choisissez deux comptes différents."; return; }
    if (iFin.value && iFin.value < iProchaine.value) { erreur.textContent = "La date de fin précède la prochaine échéance."; return; }
    const m = Math.abs(saisi);
    const donnees = {
      nom: iNom.value.trim(), commentaire: iCom.value.trim(), info: iInfo.value.trim(), aExporter: iExport.checked,
      montant: v ? -m : Number(iSens.value) * m,
      compteId: iCompte.value, virementCompteId: v ? iDest.value : null,
      nature: v ? "virement" : iNature.value, categorieId: v ? null : (iCat.value || null),
      frequence: iFreq.value, prochaine: iProchaine.value, jourAncre: +iProchaine.value.slice(8, 10), dateFin: iFin.value || null,
      seances: seancesOn ? fSeances.seances : null, seancesMois: seancesOn ? forces : null, premiere: seancesOn ? (p?.premiere || iProchaine.value) : null
    };
    if (!p) donnees.cree = serverTimestamp();
    const l = lot();
    l.set("planifiees", p?.id || nouvelId("planifiees"), donnees);
    if (p) {
      const c = corr.valeurs();
      const completes = { ...p, ...donnees, id: p.id };
      const aSupprimer = c.recaler && c.depuis ? recaler(l, p.id, c.depuis) : [];
      const suppr = new Set(aSupprimer.map((o) => o.id));
      if (c.appliquer) appliquerAuxOps(l, completes, opsNonPointees(p.id).filter((o) => !suppr.has(o.id)));
    }
    l.envoyer();
    brouillon.effacer();
    dialogue.close();
  });
}

export function monter(conteneur) {
  let onglet = "echeances";
  const resume = h("div", { class: "resume" });
  const liste = h("div", { class: "liste" });
  const ajout = h("button", { class: "flottant", "aria-label": "Nouvelle opération planifiée", onclick: () => formPlanifiee() }, "+");
  const zoneEch = h("div", {}, resume, liste, ajout);
  const zoneProv = h("div", { class: "cache" });
  const vueProv = vueProvisions.monter(zoneProv);
  const onglets = h("div", { class: "modes-bilan" }, [["echeances", "Échéances"], ["provisions", "Provisions"]].map(([v, l]) =>
    h("button", { type: "button", class: "sec", "data-vue": v, onclick: () => { onglet = v; maj(); } }, l)));
  conteneur.replaceChildren(onglets, zoneEch, zoneProv);

  function maj() {
    onglets.querySelectorAll("button").forEach((b) => b.classList.toggle("actif-filtre", b.dataset.vue === onglet));
    zoneEch.classList.toggle("cache", onglet !== "echeances");
    zoneProv.classList.toggle("cache", onglet !== "provisions");
    vueProv.maj();
    if (!pret()) { liste.replaceChildren(h("p", { class: "vide" }, "Chargement…")); return; }
    const comptes = new Map(etat.comptes.map((c) => [c.id, c]));
    resume.textContent = `${etat.planifiees.length} opérations planifiées`;
    if (!etat.planifiees.length) { liste.replaceChildren(h("p", { class: "vide" }, "Aucune opération planifiée. Touchez + pour en créer une, ou importez votre CSV iCompta.")); return; }
    const groupes = new Map();
    for (const p of etat.planifiees) {
      if (!groupes.has(p.compteId)) groupes.set(p.compteId, []);
      groupes.get(p.compteId).push(p);
    }
    const noeuds = [];
    const ordre = [...groupes.keys()].sort((a, b) => comparerComptes(comptes.get(a) || { nom: "~" }, comptes.get(b) || { nom: "~" }));
    for (const cid of ordre) {
      noeuds.push(h("h3", { class: "groupe" }, (comptes.get(cid) || {}).nom || "Compte supprimé"));
      for (const p of groupes.get(cid).sort((a, b) => (a.prochaine || "").localeCompare(b.prochaine || ""))) {
        const fin = estTerminee(p);
        const dest = p.virementCompteId && (comptes.get(p.virementCompteId) || {}).nom;
        noeuds.push(h("button", { class: "ligne bouton-ligne" + (fin ? " terminee" : ""), style: `border-left-color:${(comptes.get(cid) || {}).couleur || "transparent"}`, onclick: () => formPlanifiee(etat.planifiees.find((x) => x.id === p.id)) },
          h("div", { class: "gauche" },
            h("strong", {}, (p.virementCompteId ? "⇄ " : "") + p.nom),
            h("small", {}, `${fin ? "terminée" : dateFr(p.prochaine)} · ${libelleFrequence(p.frequence)}${dest ? " · vers " + dest : ""}${vueProvisions.provisionDeEcheance(p.id) ? " · provision" : ""}`),
            h("small", { class: "cat-planifiee" }, p.virementCompteId ? "Virement" : (libelleCategorie(p.categorieId, etat.categories) || "Sans catégorie"))),
          h("div", { class: "droite" },
            h("span", { class: "montant " + (p.montant < 0 ? "neg" : "pos") }, euros(p.seances && p.prochaine ? montantEcheance(p, p.prochaine) : p.montant)))));
      }
    }
    liste.replaceChildren(...noeuds);
  }
  maj();
  return { maj };
}
