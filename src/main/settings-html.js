// Self-contained HTML for the Settings window, loaded as a data URL so no extra
// renderer build entry is needed. Uses the shared preload's `window.overlay` API.
export const SETTINGS_HTML = `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; background: transparent; overflow: hidden;
    font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased; user-select: none; cursor: default; }
  .card { height: 100%; display: flex; flex-direction: column;
    background: rgba(22,22,30,0.94); border: 1px solid rgba(255,255,255,0.09);
    border-radius: 14px; color: #ececf1;
    box-shadow: 0 12px 34px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.05); }
  .header { -webkit-app-region: drag; display: flex; align-items: center;
    justify-content: space-between; padding: 12px 14px 10px; }
  .title { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #d97757; box-shadow: 0 0 8px #d97757; }
  .close { -webkit-app-region: no-drag; width: 22px; height: 22px; border: none; border-radius: 6px;
    background: transparent; color: #8b8b98; font-size: 15px; cursor: pointer; line-height: 1;
    display: flex; align-items: center; justify-content: center; transition: background .15s, color .15s; }
  .close:hover { background: rgba(248,113,113,0.2); color: #f87171; }
  .body { padding: 4px 14px 14px; display: flex; flex-direction: column; gap: 14px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .row-title { font-size: 12.5px; font-weight: 500; }
  .row-sub { font-size: 10.5px; color: #8b8b98; margin-top: 3px; line-height: 1.35; max-width: 230px; }
  .switch { -webkit-app-region: no-drag; position: relative; width: 44px; height: 25px; flex: none; }
  .switch input { opacity: 0; width: 0; height: 0; }
  .slider { position: absolute; inset: 0; background: rgba(255,255,255,0.16); border-radius: 999px;
    transition: background .2s; cursor: pointer; }
  .slider::before { content: ''; position: absolute; height: 19px; width: 19px; left: 3px; top: 3px;
    background: #fff; border-radius: 50%; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,0.4); }
  input:checked + .slider { background: #10b981; }
  input:checked + .slider::before { transform: translateX(19px); }
  .divider { height: 1px; background: rgba(255,255,255,0.07); }
  .btn { -webkit-app-region: no-drag; flex: none; padding: 6px 12px; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 7px; background: rgba(255,255,255,0.06); color: #ececf1; font-size: 11.5px;
    font-family: inherit; cursor: pointer; transition: background .15s, opacity .15s; }
  .btn:hover:not(:disabled) { background: rgba(255,255,255,0.12); }
  .btn:disabled { opacity: .45; cursor: default; }
  .info { display: flex; flex-direction: column; gap: 7px; font-size: 10.5px; color: #8b8b98; }
  .info > div { display: flex; justify-content: space-between; }
  .info b { color: #b9b9c6; font-weight: 500; }
</style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="title"><span class="dot"></span> Réglages — Claude Usage</div>
      <button class="close" id="close" title="Fermer">×</button>
    </div>
    <div class="body">
      <div class="row">
        <div>
          <div class="row-title">Démarrer avec Windows</div>
          <div class="row-sub">Lance l'app automatiquement à l'ouverture de session.</div>
        </div>
        <label class="switch">
          <input type="checkbox" id="autostart" />
          <span class="slider"></span>
        </label>
      </div>
      <div class="row">
        <div>
          <div class="row-title">Afficher l'overlay</div>
          <div class="row-sub">Masque la fenêtre flottante ; l'icône reste dans le tray.</div>
        </div>
        <label class="switch">
          <input type="checkbox" id="showoverlay" />
          <span class="slider"></span>
        </label>
      </div>
      <div class="divider"></div>
      <div class="row">
        <div>
          <div class="row-title">Mises à jour</div>
          <div class="row-sub" id="update-status">Vérification au démarrage, puis toutes les 6 h.</div>
        </div>
        <button class="btn" id="check-updates">Vérifier</button>
      </div>
      <div class="divider"></div>
      <div class="info">
        <div><span>Source des données</span><b>API /usage (live)</b></div>
        <div><span>Rafraîchissement</span><b>toutes les 60 s</b></div>
        <div><span>Version</span><b id="version">…</b></div>
      </div>
    </div>
  </div>
  <script>
    const cb = document.getElementById('autostart')
    const so = document.getElementById('showoverlay')
    document.getElementById('close').addEventListener('click', () => window.overlay.closeSettings())
    window.overlay.getAutoStart().then((v) => { cb.checked = !!v })
    cb.addEventListener('change', async () => {
      const state = await window.overlay.setAutoStart(cb.checked)
      cb.checked = !!state
    })
    window.overlay.getShowOverlay().then((v) => { so.checked = !!v })
    so.addEventListener('change', async () => {
      const state = await window.overlay.setShowOverlay(so.checked)
      so.checked = !!state
    })

    const upStatus = document.getElementById('update-status')
    const upBtn = document.getElementById('check-updates')
    const IDLE_TEXT = 'Vérification au démarrage, puis toutes les 6 h.'

    function renderUpdate(s) {
      if (!s) return
      const busy = s.state === 'checking' || s.state === 'downloading'
      upBtn.disabled = busy
      if (s.state === 'checking') upStatus.textContent = 'Recherche en cours…'
      else if (s.state === 'downloading') upStatus.textContent = 'Téléchargement… ' + (s.percent || 0) + ' %'
      else if (s.state === 'available' || s.state === 'declined') upStatus.textContent = 'Version ' + s.version + ' disponible.'
      else if (s.state === 'downloaded') upStatus.textContent = 'Version ' + s.version + ' prête à installer.'
      else if (s.state === 'up-to-date') upStatus.textContent = 'Application à jour.'
      else if (s.state === 'dev') upStatus.textContent = 'Indisponible en développement.'
      else if (s.state === 'error') upStatus.textContent = 'Vérification impossible.'
      else upStatus.textContent = IDLE_TEXT
    }

    window.overlay.getVersion().then((v) => { document.getElementById('version').textContent = v })
    window.overlay.getUpdateStatus().then(renderUpdate)
    window.overlay.onUpdateStatus(renderUpdate)
    upBtn.addEventListener('click', () => window.overlay.checkForUpdates())
  </script>
</body>
</html>`
