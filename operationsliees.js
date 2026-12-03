// Opérations liées : les deux côtés d'un virement (même virementId, sur deux comptes).
// Quand on pointe l'une, on propose de pointer l'autre aussi.
import { etat } from "./store.js";
import { euros } from "./format.js";

export const paireDe = (o) => (o && o.virementId ? etat.operations.find((a) => a.virementId === o.virementId && a.id !== o.id) || null : null);
const nomCompte = (id) => (etat.comptes.find((c) => c.id === id) || {}).nom || "un autre compte";
export const descriptionPaire = (a) => `${a.nom || "virement"} · ${euros(a.montant)} sur ${nomCompte(a.compteId)}`;
// Opération liée encore « en cours » (à proposer), sinon null
export const paireAPointer = (o) => { const a = paireDe(o); return a && a.statut === "encours" ? a : null; };
// Opération liée déjà « pointée » (à proposer au dépointage), sinon null
export const paireADepointer = (o) => { const a = paireDe(o); return a && a.statut === "pointe" ? a : null; };
// Traitements en masse : opérations liées hors de la sélection à pointer (action « pointer ») ou à dépointer (action « depointer »), sans doublon
export function liesAProposer(selection, action) {
  const ids = new Set(selection.map((o) => o.id));
  const attendu = action === "pointer" ? "encours" : "pointe";
  return [...new Map(selection.map(paireDe).filter((a) => a && a.statut === attendu && !ids.has(a.id)).map((a) => [a.id, a])).values()];
}
// Demande confirmation ; retourne l'opération liée si l'utilisateur accepte, sinon null
export function paireAcceptee(o) {
  const a = paireAPointer(o);
  return a && confirm(`Cette opération est liée à un virement.\nPointer aussi l'opération liée (${descriptionPaire(a)}) ?`) ? a : null;
}
// Même chose au dépointage : l'autre côté du virement est proposé s'il est pointé
export function paireDepointeeAcceptee(o) {
  const a = paireADepointer(o);
  return a && confirm(`Cette opération est liée à un virement.\nDépointer aussi l'opération liée (${descriptionPaire(a)}) ?`) ? a : null;
}
