# Claude Usage Overlay

Petit overlay desktop **always-on-top** qui affiche, en bas à droite de l'écran, les
quotas d'usage restants de Claude Code — fenêtre **Session (5 h)** et **Semaine (7 j)** —
avec barres de progression et compte à rebours avant réinitialisation.

Les chiffres correspondent exactement à ceux de la commande `/usage` de Claude Code.

## Stack

- **Electron** (fenêtre frameless, transparente, always-on-top)
- **React** (renderer, via [electron-vite](https://electron-vite.org))

## Source des données

Le processus principal (jamais le renderer — le token n'est pas exposé) récupère les
quotas via une stratégie en couches :

1. **API live** — `GET https://api.anthropic.com/api/oauth/usage`
   avec le token OAuth lu (lecture seule) dans `~/.claude/.credentials.json`.
   Renvoie `five_hour.utilization` / `seven_day.utilization` + `resets_at`.
2. **Fallback cache** — `~/.claude/scripts/statusline/data/usage-limits-cache.json`
3. **Fallback statusline** — `~/.claude/scripts/statusline/data/last_payload.txt`

Rafraîchissement automatique toutes les 60 s (bouton ↻ pour forcer).

> Le fichier `.credentials.json` est uniquement **lu**, jamais modifié.

## Développement

```bash
npm install
npm run dev
```

## Build / distribution

```bash
npm run build      # bundle dans out/
npm run dist       # installeur Windows (NSIS) dans dist/
```

## Mises à jour automatiques

L'application installée interroge les releases du dépôt via `electron-updater` :
10 s après le démarrage, puis toutes les 6 h. Le dépôt étant public, aucun token
n'est nécessaire.

Rien n'est téléchargé sans accord : une nouvelle version ouvre une boîte de
dialogue **Télécharger / Plus tard**, puis, une fois le téléchargement fini,
**Redémarrer maintenant / Plus tard** (dans ce dernier cas l'installation a lieu
à la prochaine fermeture). Une version refusée n'est plus reproposée par les
vérifications automatiques.

La vérification manuelle se fait depuis le menu tray (**Rechercher des mises à
jour…**) ou le bouton **Vérifier** de la fenêtre Réglages ; elle signale aussi
l'absence de mise à jour et les erreurs, que les vérifications de fond taisent.

> En mode « tray sans overlay », aucune fenêtre n'est à l'écran pour porter la
> boîte de dialogue — Windows la laisserait clignoter dans la barre des tâches
> sans jamais la mettre au premier plan. La fenêtre **Réglages** est donc ouverte
> pour l'accueillir.

> En développement (`npm run dev`) la recherche est désactivée : elle n'a de sens
> que sur l'application installée.

## Contrôles

- **Glisser** la carte pour la déplacer.
- **↻** force un rafraîchissement.
- **×** masque l'overlay (l'app **reste** dans le tray ; quitter se fait via le menu
  de l'icône). Réaffichable via **Réglages** ou le menu tray.

## Icône de zone de notification (system tray)

Au **survol** de l'icône, une infobulle affiche les quotas courants (session 5 h et
semaine 7 j, avec le compte à rebours de réinitialisation) — mise à jour à chaque
rafraîchissement. L'icône elle-même n'est jamais modifiée.

Un clic droit ouvre un menu — hors du widget — permettant de :

- **Réglages…** — ouvre une fenêtre dédiée avec les interrupteurs **Démarrer avec Windows**
  et **Afficher l'overlay** (+ infos source/rafraîchissement/version).
- **Démarrer avec Windows** (case à cocher, accès rapide) — active/désactive le lancement
  au démarrage via `app.setLoginItemSettings` (entrée `HKCU\…\Run`). Effectif pour l'app packagée.
- **Afficher l'overlay** (case à cocher) — masque/réaffiche la fenêtre flottante tout en
  gardant l'icône du tray. Le choix est **persistant** (fichier `settings.json` dans le
  dossier userData de l'app).
- **Rafraîchir maintenant**
- **Recentrer en bas à droite** (réaffiche aussi l'overlay s'il était masqué)
- **Quitter**

Le démarrage automatique et l'affichage de l'overlay sont donc réglables à deux endroits
hors du widget : les cases à cocher du menu tray, et la fenêtre **Réglages**.

> En mode « tray sans overlay », l'app reste résidente grâce à l'icône : fermer la
> fenêtre de réglages ne quitte plus l'application (seul **Quitter** le fait).

## Barres

La barre représente le **quota consommé** (même convention que claude.ai / Claude
Desktop) : elle se remplit au fur et à mesure de l'usage. La couleur passe du vert à
l'ambre (≥70 %) puis au rouge (≥90 %).

Un **repère vertical rouge** marque la progression **temporelle** de la fenêtre : la part
du temps déjà écoulée entre l'ouverture du quota et sa réinitialisation. Comparé au
remplissage de la barre, il indique le rythme de consommation :

- remplissage **à gauche** du repère → **sous-consommation** (le quota dure plus longtemps
  que la fenêtre) ;
- remplissage **à droite** du repère → **sur-consommation** (le quota s'épuisera avant la
  réinitialisation).

> L'API n'expose que l'instant de réinitialisation (`resets_at`) ; le début de fenêtre est
> déduit en retranchant sa durée fixe (5 h ou 7 j).
