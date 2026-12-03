// Guide d'aide propre à chaque écran (bouton « ? » en haut) : à quoi il sert, ce qu'on peut y faire, comment.
import { h, modale } from "./ui.js";

const GUIDES = {
  comptes: { titre: "Comptes", but: "Voir tous tes comptes et leur solde d'un coup d'œil.", points: [
    "Chaque compte affiche le solde en cours (ce qu'il te reste, opérations non pointées comprises) et le solde pointé (celui du relevé de la banque).",
    "Touche un compte pour ouvrir ses opérations.",
    "Touche + pour créer un compte : nom, type, solde initial, part (50 % pour un compte joint à moitié), objectif d'épargne facultatif.",
    "« Changer l'ordre » permet de glisser les comptes pour les ranger.",
    "Une pastille rouge sur l'onglet Comptes signale des opérations à pointer (réglable dans Plus, « Pastille à pointer »)."] },
  compte: { titre: "Un compte", but: "Saisir, pointer et retrouver les opérations d'un compte.", points: [
    "Touche + pour ajouter une opération : nom, montant, date, catégorie, moyen de paiement, statut, et « Inclure dans l'export ».",
    "Touche une opération pour la modifier. Touche son rond (○ en cours, ● pointée) pour la pointer ou la dépointer d'un geste.",
    "« Saisie rapide » : touche un nom habituel pour créer l'opération presque toute faite.",
    "« Tableau rapide » : saisir plusieurs opérations à la suite.",
    "Filtres : « À pointer », période (ce mois-ci, mois dernier, dates à choisir…), export, catégorie, et la recherche par nom. Une ligne résume les entrées et sorties de la période.",
    "« Sélectionner » : coche plusieurs opérations pour changer leur catégorie, leur statut, leur export ou leur compte d'un coup. Avec le filtre « À pointer », « Tout pointer » les pointe toutes.",
    "« Clôturer un mois » : tu saisis le solde de ton relevé, tu coches les opérations présentes sur le relevé, et l'écart doit tomber à zéro avant de pointer la sélection.",
    "Glisser une ligne vers la droite marque ou démarque « à exporter » (fond bleu). L'icône 📤 avant la catégorie signale les opérations à exporter.",
    "Glisser une ligne vers la gauche la supprime (fond rouge). Un bandeau « Annuler » reste affiché 5 secondes ; un virement supprime ses deux opérations. Les gestes sont inactifs en mode « Sélectionner ».",
    "Sous chaque montant, le solde du compte après l'opération. Quand le compte passe sous 0, l'opération qui fait basculer est encadrée de rouge (« Le compte passe sous 0 »), et les suivantes restent teintées de rouge tant que le solde est négatif.",
    "« Modifier » > « Valeurs par défaut de la saisie » : type de saisie, sens, statut, nature et export préremplis pour ce compte (formulaire, tableau rapide, relevé, saisie vocale, nouvelles échéances).",
    "Filtre « Catégorie » : en plus de « Avec / Sans catégorie » et « À classer », choisis une catégorie précise (une catégorie parente inclut ses sous-catégories). Le total des dépenses, des recettes et le net de la catégorie s'affichent au-dessus de la liste ; combine avec le filtre de période pour une année ou un mois.",
    "Pointer un virement propose aussi de pointer l'opération liée (l'autre côté, sur l'autre compte) si elle est encore en cours : depuis le rond de pointage, depuis la fiche, par « Tout pointer » (une seule question pour toutes les opérations liées), depuis l'application d'un relevé ou par la modification en masse du statut. Dépointer un virement propose de même de dépointer l'opération liée si elle est pointée.",
    "Sous les filtres, « Regrouper » (jour, mois, catégorie, tranche de montant, montants identiques, ou sans regroupement) et « Trier » (date ↓ ↑, montant ↓ ↑ en valeur absolue, catégorie A-Z, nom A-Z) réorganisent la liste ; un tri par montant, catégorie ou nom quitte automatiquement le regroupement par jour ou par mois pour trier toute la liste ; « montants identiques » ne montre que les montants retrouvés au moins deux fois, avec « ↔ » quand une dépense et une recette de même montant se correspondent (remboursement possible) ; chaque groupe de mois, de catégorie ou de montant affiche son nombre d'opérations et ses sorties et entrées. Hors regroupement par jour, la date de chaque opération s'affiche sur sa ligne (avec « à venir » si elle est future). Le choix est mémorisé sur l'appareil et se combine avec la période, la catégorie et la recherche.",
    "« Regrouper : remboursements (partiels compris) » rattache chaque recette à la dépense qui la précède sans la dépasser (montant, nom proche ou même catégorie) et affiche le montant remboursé, le pourcentage et le reste à charge. Seules les opérations affichées sont rapprochées : élargis la période si besoin ; c'est une proposition à vérifier.",
    "Un bandeau rouge « Le compte passera sous 0 le … » apparaît en haut du compte quand le solde en cours (opérations à venir comprises) va devenir négatif ; il ne s'affiche pas pour un passage sous 0 déjà passé."] },
  budgets: { titre: "Budgets", but: "Suivre tes dépenses par catégorie, mois par mois.", points: [
    "Les flèches ‹ › changent de mois.",
    "« Plafonds » : définis un plafond mensuel par catégorie. La barre passe à l'orange puis au rouge quand tu t'en approches.",
    "« Répartition » : où part ton argent, par catégorie et sous-catégorie, en camembert.",
    "« Évolution » : les mois qui précèdent. « Comparer » : par défaut, le mois en cours jusqu'à aujourd'hui face au mois précédent au même jour, catégorie par catégorie (▲ dépenses en hausse, ▼ en baisse). « Deux mois » et « Deux années » comparent des périodes entières.",
    "Touche une catégorie pour ouvrir le détail de ses opérations, les filtrer et les reclasser.",
    "Les comptes pris en compte se règlent dans Plus, « Comptes suivis »."] },
  previsions: { titre: "Projection", but: "Voir où ira ton solde dans les prochains mois.", points: [
    "Les boutons de comptes en haut choisissent ceux qui comptent. Ton choix est conservé.",
    "3, 6 ou 12 mois : l'horizon de la projection. « Historique affiché » règle le nombre de mois passés montrés à gauche d'« auj. ».",
    "La capacité d'épargne compare les recettes et dépenses de l'échéancier à tes dépenses habituelles.",
    "La courbe montre le solde réel des mois passés (virements compris), puis trois scénarios : prudent, central, favorable, et une ligne pointillée de tendance qui prolonge le rythme des mois passés. « Voir le tableau » donne les chiffres.",
    "« Et si… ? » : simule la réduction d'une catégorie ou la suppression d'un abonnement.",
    "« Objectifs d'épargne » et « Rythme du mois » : date d'atteinte de tes objectifs et dépenses de confort du mois en cours.",
    "« Échéances prises en compte » liste ce que la projection lit dans ton échéancier, et ce qu'elle ignore.",
    "Chaque bloc se replie et se déplie en touchant son titre ; replié, il n'affiche que l'information importante."] },
  releve: { titre: "Relevé bancaire", but: "Rapprocher le relevé de ta banque avec tes opérations.", points: [
    "Choisis le compte puis le fichier du relevé (CSV, OFX, QIF ou Excel). Le relevé n'est pas conservé dans l'application.",
    "Chaque ligne du relevé est reliée à une opération en cours : elle sera pointée. Sinon, tu peux la créer, la relier à une autre ou l'ignorer.",
    "Filtres : « Toutes », « À pointer », « À vérifier » (rapprochement incertain), « Rapprochées ».",
    "« Changer » ou « Relier » corrige un mauvais rapprochement.",
    "« Appliquer » enregistre les pointages et créations. Rien n'est écrit avant."] },
  plus: { titre: "Plus", but: "Toutes les autres fonctions de l'application.", points: [
    "Échéances, Catégories, Import, Export Excel, Sauvegarde, Duo, Économies.",
    "Pastille à pointer, Comptes suivis, Verrouillage et Mise à jour sont des réglages.",
    "La loupe en haut de l'écran ouvre la recherche globale."] },
  echeancier: { titre: "Échéances", but: "Programmer les opérations qui reviennent (salaire, loyer, abonnements, virements).", points: [
    "Deux onglets : « Échéances » et « Provisions ». Une provision met de côté chaque mois une part d'un avis réglé en une fois, avec une vue d'ensemble et la date de chaque prélèvement ; elle crée l'échéance mensuelle et le prélèvement, et garde un lien avec eux.",
    "Pour corriger une échéance : ouvre-la, puis « Corriger aussi les opérations déjà créées » (appliquer la modification ou recaler les dates). Pour la supprimer avec ses opérations non pointées, coche la case au-dessus de « Supprimer ».",
    "Montant selon le nombre de séances du mois : tarif par séance, jour, frais mensuels et frais uniques de la première échéance ; le nombre de séances de chaque mois se corrige à la main.",
    "Touche + pour créer une opération planifiée : montant, compte, fréquence (mensuelle, annuelle…), prochaine échéance, date de fin facultative.",
    "Tu peux choisir une dépense, une recette ou un virement entre deux comptes.",
    "Toutes les échéances jusqu'à la fin du mois en cours sont créées automatiquement dans le compte, dates futures du mois comprises : l'encours reflète les dépenses déjà connues. Le solde « À date » ne les compte qu'à leur date.",
    "La Projection, les budgets et les abonnements lisent cet échéancier.",
    "Provision renouvelable : coche « Renouvelable » et fixe la durée du cycle (12 mois, ou 3, 6… ; le cycle n'a pas à suivre l'année civile). Après le prélèvement, « Régler et renouveler » prépare le cycle suivant.",
    "Au règlement, indique le montant réellement réglé : l'écran calcule l'excédent ou le manque. « Reporter » lisse l'écart sur les mensualités, « Solder sur le dernier versement » le met sur le dernier versement, « Solder » le clôture. Le prélèvement prévu peut être mis à jour au montant réglé.",
    "« Versement » : « Échéance propre » crée une échéance mensuelle ; « Dans la provision du compte commun (Duo) » suit la provision sans créer d'échéance, car le versement est déjà compris dans la provision du compte commun. Tu peux rattacher une ou plusieurs lignes Duo : leurs montants s'additionnent et, au renouvellement, le nouveau montant est réparti entre elles selon leur poids.",
    "« Annuler le dernier renouvellement » ramène la provision au cycle précédent.",
    "Nouvelle provision : un assistant en 3 étapes (Quoi, Quand, Comment) avec un récapitulatif en clair avant l'enregistrement. « Passer au formulaire complet » affiche tout d'un coup, et ton choix est mémorisé.",
    "« Partir de lignes du compte commun (Duo)… » ouvre directement le choix des lignes ; « Reprendre le total des lignes » et « Nommer la provision » préremplissent le reste. La liste se filtre et propose d'abord les lignes proches du nom, regroupées par préfixe.",
    "« Dupliquer » sur une carte crée une nouvelle provision avec le même montant et les dates décalées d'un cycle.",
    "Nouvelle échéance : un assistant en 3 étapes (Quoi, Quand, Options) avec un récapitulatif en clair avant l'enregistrement ; « Passer au formulaire complet » affiche tout d'un coup et le choix est mémorisé. La modification d'une échéance existante ouvre le formulaire complet.",
    "Contrôles en direct : si la date de fin précède la prochaine échéance, ou si un virement part et arrive sur le même compte, un message propose la correction en un geste.",
    "Nouvelle provision : des modèles (assurance, taxe, abonnement, semestriel, trimestriel) préremplissent la durée et le renouvellement ; « Enregistrer ces réglages comme modèle » (étape 3) crée tes propres modèles, repérés par une étoile.",
    "« Dire ou écrire une phrase » : dis par exemple « assurance voiture 1033,20 € par an, prélevée le 15 décembre ». Le nom, le total, la durée, le renouvellement, la date de prélèvement et la catégorie sont reconnus ; « compte commun » rattache la provision à Duo. Un aperçu s'affiche avant de remplir le formulaire.",
    "Si tu fermes un formulaire de provision ou d'échéance avant d'enregistrer, un brouillon est conservé sur l'appareil pendant 7 jours : à la réouverture, « Brouillon retrouvé » propose de reprendre ou d'ignorer. L'enregistrement efface le brouillon."] },
  categories: { titre: "Catégories", but: "Organiser le classement de tes opérations.", points: [
    "Touche une catégorie pour la modifier : nom, icône, couleur, catégorie parente, aide-mémoire (mots qui aident à la retrouver) et classement « essentielle » ou « confort ».",
    "Touche + pour en créer une. Une sous-catégorie suit le classement de sa catégorie principale.",
    "« Découper une catégorie en sous-catégories » propose un regroupement automatique avec un aperçu avant d'appliquer.",
    "Archiver une catégorie la masque à la saisie sans toucher à ses opérations."] },
  import: { titre: "Import", but: "Reprendre un export iCompta (CSV) dans l'application.", points: [
    "Choisis le fichier CSV, puis indique le format des dates, les types d'opération et les statuts.",
    "L'aperçu indique, pour chaque compte du fichier, s'il existe déjà (réutilisé) ou s'il sera créé. Après l'import, le solde de chaque compte peut être recalé sur celui d'iCompta.",
    "Les échéances du mois en cours sont créées automatiquement en « en cours ».",
    "Une connexion est nécessaire."] },
  export: { titre: "Export Excel", but: "Sortir tes opérations dans un fichier Excel.", points: [
    "Choisis le compte (ou tous), la période et, si besoin, seulement les opérations « à exporter ».",
    "Réglages du fichier : en-tête, format du montant (nombre ou texte avec virgule), espaces dans les titres.",
    "« Télécharger » ou « Partager / Enregistrer » fournit le fichier.",
    "En bas de l'écran : la sauvegarde complète des données."] },
  economies: { titre: "Économies", but: "Repérer où tu peux dépenser moins.", points: [
    "Les flèches ‹ › changent de mois.",
    "La barre sépare l'essentiel, le confort et le non classé. « Classer mes catégories » règle ce classement.",
    "« Si je ne dépense que l'indispensable » montre l'effet sur ton solde dans 3, 6 ou 12 mois.",
    "« Plus gros postes de confort », « En hausse » et « Abonnements » donnent les pistes concrètes.",
    "Le bloc « Si je ne dépense que l'indispensable » se replie en touchant son titre."] },
  recherche: { titre: "Recherche", but: "Retrouver une opération, tous comptes confondus.", points: [
    "Tape un nom, un montant, une catégorie, un compte ou une date.",
    "Choisis un compte pour restreindre la recherche.",
    "Touche un résultat pour l'ouvrir."] },
  duo: { titre: "Duo", but: "Partager les dépenses à deux et savoir qui doit quoi.", points: [
    "« Paramètres » : noms, salaires bruts (avec leur historique) et coefficient brut vers net. La répartition suit les revenus nets.",
    "Tes dépenses partagées sont tes opérations du mois marquées « Inclure dans l'export ». Dans le détail, la petite icône à droite du prix écarte (✕) une opération en trop, en remet une (↺), en intègre une qui manque ou déduit un remboursement (+). Le champ de recherche trouve un nom ou un prix.",
    "Les dépenses de l'autre personne se saisissent dans la grille : un montant par ligne, Entrée pour passer à la suivante, ou colle plusieurs cellules Excel d'un coup.",
    "« Dépenses récurrentes » : une dépense reprise chaque mois jusqu'à ce que tu la retires.",
    "« Provision du compte commun » : les lignes prélevées sur le compte joint, avec leur mode de partage. Une ligne annuelle est lissée sur 12 mois et la case « crédit » alimente le taux d'endettement.",
    "Sur chaque ligne de provision, 📅 règle les mois de début et de fin (un avis sur 10 mois, par exemple) et peut créer l'échéance de paiement dans l'échéancier. « avis » répartit le total sur la période.",
    "« Bilan du mois », « Endettement et reste à vivre » et « Évolution » résument la situation de chacun, ou des deux ensemble.",
    "« Nouveau crédit possible » estime le montant empruntable pour rester sous 35 % d'endettement, selon le taux, la durée et l'assurance que tu indiques.",
    "« Bilan graphique » : recettes et dépenses sur 12 mois, reste de chaque mois avec sa tendance, composition des dépenses. Touche un graphique pour lire un mois ; « Voir en tableau » donne les mêmes chiffres.",
    "Chaque bloc se replie et se déplie en touchant son titre. Replié, il n'affiche que l'information importante ; ton choix est mémorisé.",
    "Une ligne marquée d'un liseré est suivie par une provision (Échéances > Provisions). Ne la supprime pas : au renouvellement, l'ancien cycle est fermé (mois de fin) et un nouveau est ouvert (mois de début), donc les mois passés ne changent pas.",
    "Dans « Modifier les lignes » : une fiche par ligne (nom entier, prix, périodicité, répartition, crédit). « Dupliquer » copie une ligne, « Coller des lignes… » en ajoute plusieurs d'un coup (nom ; montant ; /mois ou /an ou avis ; répartition), avec un aperçu avant l'ajout, et un champ filtre retrouve une ligne par son nom.",
    "« À exporter » et le Duo ne font qu'un : une dépense « à exporter » compte dans « Détail des dépenses », une recette « à exporter » est déduite comme remboursement. « Retirer » décoche l'export de l'opération (elle passe alors dans « Ajouter une dépense manquante »), « Ajouter » ou « Déduire » le coche. Le bandeau « Aligner » convertit l'existant sans changer les montants."] }
};

export function cleGuide(hash) {
  const h0 = hash || "#/comptes";
  if (/^#\/compte\//.test(h0)) return "compte";
  if (h0 === "#/bilan") return "budgets";
  if (h0.startsWith("#/export")) return "export";
  if (h0 === "#/faq") return "plus";
  const m = h0.match(/^#\/([a-z]+)/);
  return m && GUIDES[m[1]] ? m[1] : "comptes";
}

export function afficherAide(hash) {
  const g = GUIDES[cleGuide(hash)];
  const corps = h("div", {},
    h("p", {}, h("strong", {}, g.but)),
    h("ul", { class: "puces" }, ...g.points.map((p) => h("li", {}, p))),
    h("div", { class: "actions" }, h("button", { type: "button", class: "sec", onclick: () => { dialogue.close(); location.hash = "#/faq"; } }, "Questions fréquentes"), h("button", { type: "button", onclick: () => dialogue.close() }, "Fermer")));
  const { dialogue } = modale("Aide : " + g.titre, corps);
}
