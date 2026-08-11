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
