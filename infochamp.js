// Aide courte dépliable à côté d'un champ ou d'un choix (élément <details>, sans script).
import { h } from "./ui.js";

export function aideChamp(titre, ...contenu) {
  return h("details", { class: "aide-champ" }, h("summary", {}, "ⓘ " + titre), h("div", { class: "aide-champ-corps" }, ...contenu));
}
