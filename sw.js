const VERSION = "v114";
const CACHE = "compta-" + VERSION;
const COQUILLE = [
  "./",
  "./style.css",
  "./app.js",
  "./firebase.js",
  "./firebase-config.js",
  "./store.js",
  "./calc.js",
  "./format.js",
  "./ui.js",
  "./comptes.js",
  "./operations.js",
  "./categories.js",
  "./import.js",
  "./importcsv.js",
  "./planning.js",
  "./periode.js",
  "./aide.js",
  "./graphduo.js",
  "./faq.js",
  "./provisions.js",
  "./provisionsui.js",
  "./corrections.js",
  "./balayage.js",
  "./infochamp.js",
  "./duocollage.js",
  "./provisionsaide.js",
  "./operationsliees.js",
  "./operationstri.js",
  "./remboursements.js",
  "./duoalign.js",
  "./brouillon.js",
  "./vuesolde.js",
  "./repli.js",
  "./duo.js",
  "./duoui.js",
  "./reorganisation.js",
  "./reorganisationui.js",
  "./echeancier.js",
  "./exportation.js",
  "./export.js",
  "./constantes.js",
  "./saisie.js",
  "./masse.js",
  "./rapide.js",
  "./noms.js",
  "./formoperation.js",
  "./ticket.js",
  "./scanner.js",
  "./phrase.js",
  "./voix.js",
  "./budget.js",
  "./budgets.js",
  "./plus.js",
  "./verrou.js",
  "./objectif.js",
  "./economies.js",
  "./economiesui.js",
  "./saisieexterne.js",
  "./releve.js",
  "./releveui.js",
  "./recherche.js",
  "./rechercheui.js",
  "./previsions.js",
  "./previsionsui.js",
  "./alertes.js",
  "./version.js",
  "./activite.js",
  "./camembert.js",
  "./evolutioncalc.js",
  "./evolution.js",
  "./comparaison.js",
  "./suggestion.js",
  "./bilancalc.js",
  "./bilan.js",
  "./rapprochement.js",
  "./clotureui.js",
  "./sauvegarde.js",
  "./sauvegardeui.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

// Cloudflare redirige parfois (ex. /index.html vers /). Un navigateur refuse
// une réponse « redirigée » servie par un service worker : on en fait une copie propre.
async function propre(rep) {
  if (!rep.redirected) return rep;
  const corps = await rep.blob();
  return new Response(corps, { status: rep.status, statusText: rep.statusText, headers: rep.headers });
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then(async (c) => {
        for (const u of COQUILLE) {
          const rep = await fetch(u, { cache: "reload" });
          if (rep.ok) await c.put(u, await propre(rep));
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Permet à la page de connaître la version réellement active
self.addEventListener("message", (e) => {
  if (e.data === "version" && e.ports && e.ports[0]) e.ports[0].postMessage(VERSION);
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Bibliothèque Firebase : cache d'abord (versionnée dans l'adresse)
  // (la bibliothèque de lecture des tickets, sur jsDelivr, est traitée de la même façon : utilisable ensuite hors connexion)
  if (url.hostname === "www.gstatic.com" || url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(
      caches.match(req).then((r) => r || fetch(req).then((rep) => {
        const copie = rep.clone();
        caches.open(CACHE).then((c) => c.put(req, copie));
        return rep;
      }))
    );
    return;
  }

  // Les échanges de données (Firestore, authentification) ne passent pas par le cache
  if (url.origin !== self.location.origin) return;

  // Pages : réseau d'abord, sinon version en cache
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then(propre)
        .catch(() => caches.match("./"))
    );
    return;
  }

  // Fichiers de l'application : réseau d'abord (pour toujours avoir la dernière version), sinon cache
  e.respondWith(
    fetch(req)
      .then(async (rep) => {
        const nette = await propre(rep);
        if (nette.ok) {
          const copie = nette.clone();
          caches.open(CACHE).then((c) => c.put(req, copie));
        }
        return nette;
      })
      .catch(() => caches.match(req))
  );
});
