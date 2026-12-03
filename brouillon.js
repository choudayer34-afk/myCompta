// Brouillon d'un formulaire : conservé sur l'appareil, proposé à la réouverture, effacé à l'enregistrement.
// Évite de tout ressaisir si la fenêtre est fermée par erreur (touche à côté, retour, appel…).
import { h } from "./ui.js";

const PREFIXE = "compta.brouillon.";
const DUREE = 7 * 24 * 3600 * 1000;   // un brouillon est proposé pendant 7 jours
const lire = (cle) => { try { const j = JSON.parse(localStorage.getItem(PREFIXE + cle) || "null"); return j && Date.now() - j.t < DUREE ? j : null; } catch (e) { return null; } };
const ecrire = (cle, v) => { try { localStorage.setItem(PREFIXE + cle, JSON.stringify(v)); } catch (e) { /* sans effet */ } };
export const effacerBrouillon = (cle) => { try { localStorage.removeItem(PREFIXE + cle); } catch (e) { /* sans effet */ } };

// champs : { nom: élément } ; extra : { lire(): objet, appliquer(objet) } pour ce qui n'est pas un champ (ex. étape de l'assistant).
// actif : false pour la modification d'un élément existant. Retourne { banniere, effacer }.
export function suivreBrouillon(cle, champs, { extra = null, actif = true } = {}) {
  if (!actif) return { banniere: null, effacer: () => {} };
  const valeurs = () => {
    const o = {};
    for (const [k, e] of Object.entries(champs)) o[k] = e.type === "checkbox" ? !!e.checked : e.value;
    if (extra) o._extra = extra.lire();
    return o;
  };
  const initial = JSON.stringify(valeurs());
  let minuteur = null;
  const sauver = () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => {
      const v = valeurs();
      if (JSON.stringify(v) === initial) effacerBrouillon(cle); else ecrire(cle, { t: Date.now(), valeurs: v });
    }, 400);
  };
  for (const e of Object.values(champs)) { e.addEventListener("input", sauver); e.addEventListener("change", sauver); }
  const b = lire(cle);
  let banniere = null;
  if (b) {
    const quand = new Date(b.t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    banniere = h("p", { class: "banniere-brouillon" }, `Brouillon retrouvé (${quand}). `,
      h("button", { type: "button", class: "sec", onclick: () => {
        for (const [k, e] of Object.entries(champs)) {
          if (!(k in b.valeurs)) continue;
          if (e.type === "checkbox") e.checked = !!b.valeurs[k]; else e.value = b.valeurs[k];
        }
        for (const e of Object.values(champs)) { e.dispatchEvent(new Event("input")); e.dispatchEvent(new Event("change")); }
        if (extra && b.valeurs._extra) extra.appliquer(b.valeurs._extra);
        banniere.hidden = true;
      } }, "Reprendre"),
      h("button", { type: "button", class: "sec", onclick: () => { effacerBrouillon(cle); banniere.hidden = true; } }, "Ignorer"));
  }
  return { banniere, effacer: () => { clearTimeout(minuteur); effacerBrouillon(cle); } };
}
