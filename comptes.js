import { etat, pret, nouvelId, lot, ecrireEnParallele, comparerComptes, serverTimestamp } from "./store.js";
import { soldeCompte, soldePointe, soldeADate, partCompte, totauxComptes, defautsCompte } from "./calc.js";
import { NATURES, EXPORT_PAR_DEFAUT } from "./constantes.js";
import { euros, versCentimes, versSaisie, aujourdhui } from "./format.js";
import { h, modale, champ, selecteur, couleurAuHasard } from "./ui.js";
import { dernierSauvegarde } from "./sauvegardeui.js";
import { activiteCompte, joursEntre } from "./activite.js";
import { dateFr } from "./format.js";
import { formPastille } from "./alertes.js";
import { blocObjectif } from "./objectif.js";
import { boutonsVue, lireVue, lignesSolde, finDuMois } from "./vuesolde.js";

export const TYPES_COMPTE = [
  ["courant", "Compte courant"], ["epargne", "Épargne"], ["assurance-vie", "Assurance vie"],
  ["placement", "Placement"], ["especes", "Espèces"], ["credit", "Crédit"], ["autre", "Autre"]
];

export function formCompte(compte = null) {
  const iNom = h("input", { type: "text", required: true, value: compte?.nom || "", autocomplete: "off" });
  const iType = selecteur(TYPES_COMPTE, compte?.type || "courant");
  const iOuv = h("input", { type: "date", value: compte?.dateOuverture || aujourdhui() });
  const saisie = (c) => (c < 0 ? "-" : "") + versSaisie(c);
  // Somme des opérations du compte (hors annulées) : lie le solde initial et le solde en cours
  const somme = compte ? soldeCompte(compte, etat.operations) - (compte.soldeInitial || 0) : 0;
  const iSolde = h("input", { type: "text", inputmode: "decimal", value: compte ? saisie(compte.soldeInitial || 0) : "0,00" });
  const iEnCours = h("input", { type: "text", inputmode: "decimal", value: compte ? saisie((compte.soldeInitial || 0) + somme) : "" });
  iSolde.addEventListener("input", () => { const v = versCentimes(iSolde.value); if (v !== null) iEnCours.value = saisie(v + somme); });
  iEnCours.addEventListener("input", () => { const v = versCentimes(iEnCours.value); if (v !== null) iSolde.value = saisie(v - somme); });
  const cEnCours = champ("Solde en cours (€) – opérations non pointées comprises", iEnCours);
  cEnCours.hidden = !compte;
  // Solde pointé : à renseigner d'après le relevé ; l'écart est enregistré sous forme d'une opération d'ajustement
  const sommePointee = compte ? etat.operations.filter((o) => o.compteId === compte.id && o.statut === "pointe").reduce((s, o) => s + o.montant, 0) : 0;
  const iPointe = h("input", { type: "text", inputmode: "decimal", placeholder: "laisser vide pour ne rien ajuster", value: "", autocomplete: "off" });
  const iDateAjust = h("input", { type: "date", value: aujourdhui() });
  const infoEcart = h("p", { class: "note" });
  const ecartPointe = () => {
    const cible = versCentimes(iPointe.value);
    const solde = versCentimes(iSolde.value);
    if (!iPointe.value.trim() || cible === null || solde === null) return null;
    return cible - (solde + sommePointee);
  };
  const majEcart = () => {
    const solde = versCentimes(iSolde.value);
    const actuel = solde === null ? null : solde + sommePointee;
    const e = ecartPointe();
    infoEcart.textContent = actuel === null ? "" : `Solde pointé actuel : ${euros(actuel)}.` +
      (iPointe.value.trim() ? (e === null ? " Montant invalide." : e === 0 ? " Aucun écart : rien à créer." : ` Une opération « Ajustement de solde » de ${euros(e)} sera créée (pointée).`) : "");
    cDateAjust.hidden = !(e);
  };
  const cPointe = h("div", { class: "champ" }, h("label", {}, "Solde pointé (€) – d'après le relevé"), iPointe, infoEcart);
  const cDateAjust = champ("Date de l'opération d'ajustement", iDateAjust);
  cDateAjust.hidden = true;
  cPointe.hidden = !compte;
  for (const i of [iPointe, iSolde, iEnCours]) i.addEventListener("input", majEcart);
  if (compte) majEcart();
  const iCouleur = h("input", { type: "color", value: compte?.couleur || couleurAuHasard() });
  const iPart = h("input", { type: "text", inputmode: "decimal", value: String(compte ? partCompte(compte) : 100).replace(".", ",") });
  const cPart = champ("Ma part du solde (%) – 50 pour un compte joint à moitié", iPart);
  const iObjectif = h("input", { type: "text", inputmode: "decimal", placeholder: "laisser vide : pas d'objectif", autocomplete: "off", value: compte?.objectifMontant ? versSaisie(compte.objectifMontant) : "" });
  const iObjDate = h("input", { type: "date", value: compte?.objectifDate || "" });
  const iEtat = selecteur([["actif", "Actif"], ["archive", "Archivé"]], compte?.archive ? "archive" : "actif");
  // Valeurs par défaut de la saisie sur ce compte
  const dflt = defautsCompte(compte);
  const iDefType = selecteur([["operation", "Opération"], ["virement", "Virement entre comptes"]], dflt.type);
  const iDefSens = selecteur([["depense", "Dépense"], ["recette", "Recette"]], dflt.sens === 1 ? "recette" : "depense");
  const iDefStatut = selecteur([["encours", "En cours"], ["pointe", "Pointé"]], dflt.statut);
  const iDefNature = selecteur(NATURES, dflt.nature);
  const iDefExport = selecteur(EXPORT_PAR_DEFAUT, dflt.export);
  const sectionDefauts = h("details", { class: "plus" }, h("summary", {}, "Valeurs par défaut de la saisie"),
    h("p", { class: "note" }, "Ces valeurs préremplissent le formulaire, le tableau rapide, l'import de relevé, la saisie vocale et les nouvelles échéances de ce compte. Les opérations existantes ne changent pas et tout reste modifiable à la main."),
    champ("Type de saisie", iDefType), champ("Sens", iDefSens), champ("Statut", iDefStatut), champ("Nature", iDefNature), champ("Export (à exporter)", iDefExport));
  const erreur = h("p", { class: "erreur" });

  const actions = h("div", { class: "actions" },
    h("button", { type: "submit" }, "Enregistrer"),
    h("button", { type: "button", class: "sec", onclick: () => dialogue.close() }, "Annuler"),
    compte && h("button", { type: "button", class: "danger", onclick: () => {
      const nb = etat.operations.filter((o) => o.compteId === compte.id).length;
      if (nb > 0) { erreur.textContent = `Ce compte contient ${nb} opération(s) : archivez-le plutôt que de le supprimer.`; return; }
      if (!confirm("Supprimer ce compte ?")) return;
      const l = lot(); l.del("comptes", compte.id); l.envoyer();
      dialogue.close();
      location.hash = "#/comptes";
    } }, "Supprimer")
  );

  const { dialogue, formulaire } = modale(compte ? "Modifier le compte" : "Nouveau compte", [
    champ("Nom", iNom), champ("Type", iType), champ("Date d'ouverture", iOuv),
    champ("Solde initial (€)", iSolde), cEnCours, cPointe, cDateAjust, champ("Couleur", iCouleur), cPart, champ("Objectif d'épargne (€)", iObjectif), champ("Date cible (facultatif)", iObjDate), champ("État", iEtat), sectionDefauts, erreur, actions
  ]);

  formulaire.addEventListener("submit", (e) => {
    e.preventDefault();
    const solde = versCentimes(iSolde.value);
    if (solde === null) { erreur.textContent = "Solde initial invalide."; return; }
    const part = Number(String(iPart.value).replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(part) || part < 0 || part > 100 || iPart.value.trim() === "") { erreur.textContent = "La part doit être comprise entre 0 et 100."; return; }
    let objectif = null;
    if (iObjectif.value.trim()) { objectif = versCentimes(iObjectif.value); if (objectif === null || objectif <= 0) { erreur.textContent = "Objectif invalide."; return; } }
    const id = compte?.id || nouvelId("comptes");
    const l = lot();
    if (compte && iPointe.value.trim() && versCentimes(iPointe.value) === null) { erreur.textContent = "Solde pointé invalide."; return; }
    const ecart = compte ? ecartPointe() : null;
    if (ecart) {
      if (!iDateAjust.value) { erreur.textContent = "Indiquez la date de l'opération d'ajustement."; return; }
      l.set("operations", nouvelId("operations"), {
        nom: "Ajustement de solde", commentaire: "Écart avec le relevé", date: iDateAjust.value, montant: ecart, compteId: id,
        statut: "pointe", datePointage: aujourdhui(), nature: "autre", categorieId: null, info: "", aExporter: false, virementId: null, cree: serverTimestamp()
      });
    }
    l.set("comptes", id, {
      nom: iNom.value.trim(), type: iType.value, dateOuverture: iOuv.value || null,
      soldeInitial: solde, couleur: iCouleur.value, archive: iEtat.value === "archive", part,
      objectifMontant: objectif, objectifDate: objectif && iObjDate.value ? iObjDate.value : null,
      defType: iDefType.value, defSens: iDefSens.value, defStatut: iDefStatut.value, defNature: iDefNature.value, defExport: iDefExport.value,
      ...(compte ? {} : { ordre: etat.comptes.reduce((m, c) => Math.max(m, Number.isFinite(c.ordre) ? c.ordre : -1), -1) + 1 })
    });
    l.envoyer();
    dialogue.close();
  });
}

export function monter(conteneur) {
  const resume = h("div", { class: "resume" });
  const bPastille = h("button", { type: "button", class: "sec petit-bouton", title: "Choisir les comptes comptés dans la pastille de l'onglet", onclick: () => pret() && formPastille() }, "🔴 Pastille : choisir les comptes");
  const rappel = h("div", { class: "rappel cache" });
  const liste = h("div", { class: "liste" });
  const totaux = h("div", { class: "carte totaux" });
  const ajout = h("button", { class: "flottant", "aria-label": "Nouveau compte", onclick: () => formCompte() }, "+");
  const vue = boutonsVue(() => maj());
  conteneur.replaceChildren(resume, rappel, vue, liste, totaux, h("p", { class: "centre-bilan" }, bPastille), ajout);

  const nbAPointer = (c) => etat.operations.filter((o) => o.compteId === c.id && o.statut === "encours").length;

  // Glisser-déposer par la poignée (souris et tactile). L'ordre est enregistré au relâchement.
  function activerGlisser(poignee, ligneEl) {
    poignee.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      poignee.setPointerCapture(e.pointerId);
      ligneEl.classList.add("glisse");
      const lignes = () => [...liste.querySelectorAll(".ligne[data-actif]")];
      const avant = lignes().map((x) => x.dataset.id);
      const deplacer = (ev) => {
        const y = ev.clientY;
        const courantes = lignes();
        const iLigne = courantes.indexOf(ligneEl);
        const cible = courantes.find((x) => x !== ligneEl && y < x.getBoundingClientRect().top + x.getBoundingClientRect().height / 2);
        const iCible = cible ? courantes.indexOf(cible) : courantes.length;
        // La ligne glissée n'est jamais retirée du document (sinon le navigateur interrompt le glissement) :
        // on déplace les lignes voisines autour d'elle.
        if (iCible < iLigne) { for (let k = iLigne - 1; k >= iCible; k--) ligneEl.after(courantes[k]); }
        else if (iCible > iLigne + 1) { for (let k = iLigne + 1; k <= iCible - 1; k++) ligneEl.before(courantes[k]); }
        if (y < 90) window.scrollBy(0, -14); else if (y > window.innerHeight - 110) window.scrollBy(0, 14);
      };
      const fin = () => {
        poignee.removeEventListener("pointermove", deplacer);
        poignee.removeEventListener("pointerup", fin);
        poignee.removeEventListener("pointercancel", fin);
        ligneEl.classList.remove("glisse");
        const apres = lignes().map((x) => x.dataset.id);
        if (apres.join() === avant.join()) return;
        ecrireEnParallele(apres.map((id, i) => ["comptes", id, { ordre: i }])).catch((err) => console.error(err));
      };
      poignee.addEventListener("pointermove", deplacer);
      poignee.addEventListener("pointerup", fin);
      poignee.addEventListener("pointercancel", fin);
    });
    // Un relâchement sur la poignée ne doit pas ouvrir le compte
    poignee.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
  }

  function ligne(c, glissable) {
    const corps = h("a", { class: "corps", href: `#/compte/${c.id}` },
      h("div", { class: "gauche" },
        h("strong", {}, c.nom),
        blocObjectif(c, soldeCompte(c, etat.operations), aujourdhui(), true),
        h("small", {}, (TYPES_COMPTE.find((t) => t[0] === c.type) || [0, ""])[1] + (partCompte(c) < 100 ? ` · ma part ${String(partCompte(c)).replace(".", ",")} %` : "")),
        (() => {
          const a = activiteCompte(c, etat.operations);
          const retard = nbAPointer(c) && (!a.dernierPointage || joursEntre(a.dernierPointage, aujourdhui()) > 7);
          return h("small", { class: "activite" + (retard ? " retard" : "") },
            `Pointé le ${a.dernierPointage ? dateFr(a.dernierPointage) : "—"}`, a.derniereSaisie ? ` · saisie le ${dateFr(a.derniereSaisie)}` : "");
        })()),
      (() => {
        const ec = soldeCompte(c, etat.operations);
        const { gros, petits } = lignesSolde(lireVue(), { enCours: ec, pointe: soldePointe(c, etat.operations), aDate: soldeADate(c, etat.operations, aujourdhui()), finMois: soldeADate(c, etat.operations, finDuMois()), nb: nbAPointer(c) });
        return h("div", { class: "droite" },
          h("span", { class: "montant" + (gros.neg ? " neg" : " pos") }, gros.texte),
          ...petits.map((t) => h("small", {}, t)));
      })());
    const poignee = glissable && h("span", { class: "poignee", title: "Glisser pour changer l'ordre", "aria-label": "Changer l'ordre" }, "⋮⋮");
    const el = h("div", { class: "ligne avec-poignee", "data-id": c.id, "data-actif": glissable ? "1" : null, style: `border-left-color:${c.couleur || "transparent"}` }, corps, poignee);
    if (poignee) activerGlisser(poignee, el);
    return el;
  }

  function maj() {
    if (!pret()) { liste.replaceChildren(h("p", { class: "vide" }, "Chargement…")); return; }
    const actifs = etat.comptes.filter((c) => !c.archive).sort(comparerComptes);
    const archives = etat.comptes.filter((c) => c.archive).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const t = totauxComptes(etat.comptes, etat.operations, aujourdhui());
    const tFin = totauxComptes(etat.comptes, etat.operations, finDuMois());
    resume.textContent = `${etat.operations.length} opérations`;
    // Rappel de sauvegarde : jamais faite (et des données à protéger) ou datant de plus de 30 jours
    const d = dernierSauvegarde();
    const jours = d ? Math.floor((Date.now() - Date.parse(d)) / 86400000) : Infinity;
    const afficher = etat.operations.length >= 20 && jours > 30;
    rappel.classList.toggle("cache", !afficher);
    if (afficher) rappel.replaceChildren(h("span", {}, d ? `Dernière sauvegarde il y a ${jours} jours.` : "Aucune sauvegarde faite depuis cet appareil."), h("a", { href: "#/export" }, "Sauvegarder"));
    const ligneTotal = (libelle, montant, gras) => h("div", { class: "total-ligne" + (gras ? " gras" : "") }, h("span", {}, libelle), h("span", { class: "montant " + (montant < 0 ? "neg" : "pos") }, euros(montant)));
    totaux.replaceChildren(
      h("h3", {}, "Mon argent"),
      ligneTotal("En cours", t.enCours, true),
      ligneTotal("En cours à date", t.aDate, true),
      ligneTotal("Pointé", t.pointe, true),
      ligneTotal("Fin de mois", tFin.aDate, true),
      t.partiels.length ? h("p", { class: "note" }, `Comptes partagés comptés selon ma part : ${t.partiels.map((x) => `${x.nom} ${String(x.part).replace(".", ",")} %`).join(", ")}. Total des soldes complets : en cours ${euros(t.brutEnCours)}, à date ${euros(t.brutADate)}, pointé ${euros(t.brutPointe)}.`) : null);
    totaux.classList.toggle("cache", !actifs.length);
    const noeuds = actifs.map((c) => ligne(c, true));
    if (!actifs.length && !archives.length) noeuds.push(h("p", { class: "vide" }, "Aucun compte. Touchez + pour en créer un."));
    if (archives.length) noeuds.push(h("h3", { class: "groupe" }, "Archivés"), ...archives.map((c) => ligne(c, false)));
    liste.replaceChildren(...noeuds);
  }
  maj();
  return { maj };
}
