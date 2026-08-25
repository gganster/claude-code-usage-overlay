# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commandes

```bash
npm run dev     # electron-vite en mode dev (HMR renderer)
npm run build   # bundle vers out/
npm run dist    # build + installeur NSIS x64 dans dist/ (--publish never)
```

Il n'y a **ni tests, ni lint, ni typecheck** dans ce projet — inutile d'en chercher ou d'inventer
des commandes. La validation d'un changement passe par `npm run build`, et par `npm run dist` +
lancement de `dist/win-unpacked/Claude Usage Overlay.exe` pour tout ce qui touche au packaging
ou à l'updater (`app.isPackaged` est faux en dev, ce qui désactive la recherche de mises à jour).

Deux self-checks sont câblés dans le main via variables d'environnement :

| Variable | Effet |
|---|---|
| `OVERLAY_CHECK=autostart` | teste l'écriture/lecture du login item, log le résultat, quitte |
| `OVERLAY_CHECK=updates` | force une recherche de mise à jour non silencieuse au démarrage |
| `OVERLAY_OPENSETTINGS=1` | ouvre la fenêtre Réglages après 1,2 s (pour capture d'écran) |

Une app Electron packagée n'a pas de stdout attaché sur Windows : les `console.log` du main sont
invisibles depuis le terminal. Vérifier le comportement d'un build packagé passe par l'UI
(capture d'écran) ou par ses effets de bord sur le disque.

## Architecture

**Le main process est la seule source de vérité.** Le renderer n'a aucun accès réseau ni fichier :
tout transite par le pont `window.overlay` exposé dans `src/preload/index.js` via `contextBridge`.
Ajouter une capacité côté UI = ajouter une méthode au preload **et** son handler dans `index.js`.

**Le token OAuth ne quitte jamais le main.** `src/main/usage.js` lit `~/.claude/.credentials.json`
en lecture seule et convertit toute erreur en code grossier (`creds-read-ENOENT`, `api-401`,
`parse`…) — jamais le contenu du fichier ni un chemin absolu, car ces messages remontent jusqu'au
renderer et aux logs. Conserver cette discipline en modifiant ce module.

`getUsage()` essaie trois sources en cascade et retourne la première qui répond : API live
(`/api/oauth/usage`) → cache statusline → payload statusline brut. Le champ `source` renseigne le
badge de l'UI, `stale` déclenche la mention « cache ». Une fenêtre dont la valeur brute est absente
donne `utilization: null` (affiché « indisponible ») plutôt que 0, pour ne pas faire croire à un
quota intact.

`normWindow` joint aussi `windowMs` (5 h / 7 j) à chaque fenêtre : l'API ne publie que `resets_at`,
donc le début de fenêtre — et le repère de progression temporelle qui en découle — se déduit de
`resets_at - windowMs`. Cette durée reste dans le main avec le reste de la forme de l'API ; le
renderer ne doit pas la redeviner. `timeProgress()` applique la même règle que `utilization: null`
et renvoie `null` (repère masqué) dès que les données ne décrivent plus une fenêtre vivante —
`resets_at` déjà passé, ou plus éloigné que `windowMs` — au lieu de bloquer le repère sur 0 ou 100 %.
Il se calcule sur `fetchedAt`, jamais sur `Date.now()` : comparer une horloge vivante à une mesure
figée dériverait toujours vers « sous-consommation » quand le cache est justement périmé.

**Cycle de données** : le main poll toutes les 60 s et pousse `usage:update`. Le renderer, au
montage, appelle aussi `usage:get` pour récupérer la dernière valeur connue — sans ce pull, un
push émis avant l'attachement du listener laisserait l'UI bloquée sur « Chargement… ». Le même
motif est repris pour le statut de mise à jour (`updates:get-status`).

**L'application est tray-résidente** : `app.on('window-all-closed', () => {})` est volontairement
vide, l'app ne quitte que par « Quitter ». C'est pourquoi `updater.js` retire ce listener avant
`quitAndInstall`, sinon l'installeur ne peut pas remplacer les binaires.

### Deux fenêtres, deux techniques

L'overlay (`src/renderer/`) est un vrai build React. La fenêtre Réglages, elle, est du HTML brut
dans `src/main/settings-html.js`, chargé en `data:` URL — pas d'entrée de build supplémentaire.
Ce fichier est un **template literal** : n'y écrire ni backtick ni `${}`, cela casserait le
bundle. La version affichée provient de `app.getVersion()` via IPC ; ne jamais la re-coder en dur.

### Mise à jour automatique

`src/main/updater.js` interroge les GitHub Releases du dépôt (public, donc sans token).
`autoDownload = false` : la mise à jour est *proposée*, jamais imposée. Un refus est mémorisé pour
que les contrôles de fond cessent de reproposer la même version ; les erreurs restent silencieuses
sauf sur un contrôle déclenché par l'utilisateur (`silent: false`).

Piège Windows : cette app n'a jamais le focus, et une boîte de dialogue sans fenêtre parente reste
derrière les autres en clignotant dans la barre des tâches — la proposition passerait inaperçue.
Tout dialog doit donc passer par `ask()`, qui le rattache à une fenêtre always-on-top et ouvre les
Réglages si rien n'est à l'écran (mode tray seul).

## Publication

Un tag `vX.Y.Z` poussé sur `main` déclenche `.github/workflows/release.yml`, seul déclencheur du
build ; un tag qui ne pointe pas sur un commit de `main` est refusé.

**Le tag fait foi** : sa version est injectée dans `package.json` avant le build (sans commit en
retour), ce qui garantit que l'exe, `latest.yml` et `app.getVersion()` concordent.

Trois réglages de `electron-builder.yml` sont contre-intuitifs et ne doivent pas être « corrigés » :

- `releaseType: release` — le défaut d'electron-builder est `draft`, invisible pour l'updater.
- `artifactName` sans espaces — GitHub les remplace par des points dans les assets, ce qui casse
  la résolution du fichier depuis `latest.yml`.
- `node_modules/**/*` dans `files` — `externalizeDepsPlugin` externalise les imports du main, donc
  toute bibliothèque utilisée à l'exécution doit être en `dependencies` (jamais `devDependencies`)
  et réellement embarquée dans l'asar. À vérifier avec `npx asar list` après un changement de deps.

L'application n'est pas signée : SmartScreen avertit à l'installation, et l'auto-update fonctionne
malgré tout (aucun `publisherName`, donc aucune vérification de signature).

## Conventions

Les commentaires sont en **anglais** et expliquent le *pourquoi* d'un choix non évident (contrainte
Windows, race à éviter, piège d'une lib) — pas ce que le code fait déjà lire. L'interface, les
libellés et les messages de dialogue sont en **français**.
