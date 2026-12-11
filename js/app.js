/**
 * Controlador principal de LifeOS Finanzas PWA.
 */
import {
  DEFAULT_FIXED_SCHEDULE,
  computeDashboardState,
  formatMXN,
  formatQuincenaLabel,
  getActiveQuincena,
  getMexicoTodayISO,
  resolveSubscriptionsSchedule,
  shiftQuincena
} from './finance-engine.js';
import { createDemoPayload } from './demo-data.js';
import { fetchLifeOSData } from './api.js';
import {
  buildSetupLink,
  clearCachedPayload,
  loadCachedPayload,
  loadConfig,
  loadPrefs,
  loadScenariosState,
  saveCachedPayload,
  saveConfig,
  savePrefs,
  saveScenariosState,
  tryImportSetupFromHash
} from './storage.js';
import { escapeHtml, renderDashboardView } from './ui-dashboard.js';
import { renderCardsView } from './ui-cards.js';
import { renderScenariosView } from './ui-scenarios.js';
import { renderTransactionsView } from './ui-transactions.js';

const appState = {
  tab: 'inicio',
  config: loadConfig(),
  prefs: loadPrefs(),
  selectedQuincena: getActiveQuincena(getMexicoTodayISO()),
  data: null,
  lastSyncedAt: null,
  isSyncing: false,
  scenariosState: null,
  ui: {
    fixedScope: 'quincena',
    showTdcDetail: false,
    showFixedDetail: true,
    scenarioPeriod: 'mensual',
    txSearch: '',
    txType: 'ALL',
    txAccount: 'ALL'
  }
};

const dom = {
  viewRoot: document.getElementById('view-root'),
  quincenaBar: document.getElementById('quincena-bar'),
  qTitle: document.getElementById('q-title-label'),
  qRange: document.getElementById('q-range-label'),
  syncStatus: document.getElementById('sync-status-text'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnSettings: document.getElementById('btn-settings'),
  btnQPrev: document.getElementById('btn-q-prev'),
  btnQNext: document.getElementById('btn-q-next'),
  btnQCurrent: document.getElementById('btn-q-current'),
  settingsBackdrop: document.getElementById('settings-backdrop'),
  settingsBody: document.getElementById('settings-body'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  pullIndicator: document.getElementById('pull-indicator'),
  pullText: document.getElementById('pull-text'),
  toastHost: document.getElementById('toast-host')
};

function showToast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = message;
  dom.toastHost.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3400);
}

function applyTheme(theme) {
  const resolved = theme === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : theme;
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'light' ? '#EDF7FA' : '#070E18');
  }
}

function updateHeaderStatus() {
  const qInfo = formatQuincenaLabel(appState.selectedQuincena);
  dom.qTitle.textContent = qInfo.title;
  dom.qRange.textContent = `${qInfo.rangeText} · ${qInfo.paydayText}`;
  dom.quincenaBar.classList.toggle('hidden', appState.tab === 'escenarios');

  if (appState.isSyncing) {
    dom.syncStatus.textContent = 'Sincronizando con Drive...';
  } else if (appState.config.mode === 'live' && appState.data?.source === 'live') {
    const timeStr = appState.lastSyncedAt
      ? new Date(appState.lastSyncedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
      : 'en línea';
    dom.syncStatus.textContent = `Drive conectado · ${timeStr}`;
  } else {
    dom.syncStatus.textContent = 'Modo Demo · Conecta Drive en ⚙️';
  }

  dom.btnRefresh.classList.toggle('spinning', appState.isSyncing);
}

function renderActiveView(opts = {}) {
  updateHeaderStatus();

  const computed = computeDashboardState(appState.data, appState.selectedQuincena, {
    todayISO: getMexicoTodayISO(),
    fixedSchedule: appState.prefs.fixedSchedule,
    subscriptionSchedule: appState.prefs.subscriptionSchedule
  });

  if (appState.tab === 'inicio') {
    const dashboardUi = {
      ...appState.ui,
      isDemo: appState.data?.source !== 'live'
    };
    renderDashboardView(dom.viewRoot, computed, dashboardUi, {
      onToggleTdcDetail: () => {
        appState.ui.showTdcDetail = !appState.ui.showTdcDetail;
        renderActiveView();
      },
      onToggleFixedDetail: () => {
        appState.ui.showFixedDetail = !appState.ui.showFixedDetail;
        renderActiveView();
      },
      onChangeFixedScope: (scope) => {
        appState.ui.fixedScope = scope;
        renderActiveView();
      },
      onNavigate: (tab) => switchTab(tab),
      onOpenSettings: openSettings
    });
  } else if (appState.tab === 'tarjetas') {
    renderCardsView(dom.viewRoot, computed);
  } else if (appState.tab === 'escenarios') {
    renderScenariosView(dom.viewRoot, {
      scenariosState: appState.scenariosState,
      liveData: appState.data,
      uiState: appState.ui,
      onSaveScenarios: (nextState) => {
        appState.scenariosState = saveScenariosState(nextState);
      },
      onShowToast: showToast
    });
  } else if (appState.tab === 'movimientos') {
    renderTransactionsView(dom.viewRoot, computed, appState.ui, (patch, renderOpts = {}) => {
      Object.assign(appState.ui, patch);
      renderActiveView();
      if (renderOpts.preserveSearchFocus) {
        const inp = dom.viewRoot.querySelector('#tx-search');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      }
    });
  }
}

function switchTab(tab) {
  appState.tab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderActiveView();
}

async function syncFromDrive({ silent = false } = {}) {
  if (appState.config.mode !== 'live' || !appState.config.scriptUrl) {
    if (!silent) {
      showToast('Estás en Modo Demo. Configura tu URL y Token en ⚙️.');
      openSettings();
    }
    return;
  }
  if (appState.isSyncing) return;
  appState.isSyncing = true;
  updateHeaderStatus();

  try {
    const payload = await fetchLifeOSData(appState.config.scriptUrl, appState.config.token);
    appState.data = payload;
    const cached = saveCachedPayload(payload);
    appState.lastSyncedAt = cached.savedAt;
    if (!silent) showToast('Datos actualizados desde LifeOS');
  } catch (err) {
    showToast(err.message || 'No se pudo conectar con Google Drive', true);
  } finally {
    appState.isSyncing = false;
    renderActiveView();
  }
}

function renderSettingsBody() {
  const cfg = appState.config;
  const prefs = appState.prefs;

  const { subscriptions } = resolveSubscriptionsSchedule(appState.data, prefs.subscriptionSchedule);

  const fixedLabels = [
    ['renta', 'Renta'],
    ['gasolina', 'Gasolina'],
    ...(subscriptions.length === 0 ? [['suscripcion', 'Suscripciones']] : []),
    ['gym', 'Gym'],
    ['telefonia', 'Telefonía'],
    ['extraPrestamo', 'Extra al préstamo']
  ];

  dom.settingsBody.innerHTML = `
    <section class="settings-section">
      <h3>Conexión a Google Drive (LifeOS)</h3>
      <p class="help-text">
        Solo lectura mediante tu Apps Script Web App. Tus credenciales se guardan únicamente en este dispositivo.
      </p>

      <div class="field-group">
        <label class="field-label" for="cfg-url">URL Web App (/exec)</label>
        <input id="cfg-url" class="input input-sm" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(cfg.scriptUrl)}" />
      </div>

      <div class="field-group">
        <label class="field-label" for="cfg-token">Token privado (API_TOKEN)</label>
        <input id="cfg-token" class="input input-sm" type="password" placeholder="Tu token secreto" value="${escapeHtml(cfg.token)}" />
      </div>

      <div class="action-strip">
        <button type="button" class="btn-pill primary" id="btn-cfg-save">Conectar y probar</button>
        <button type="button" class="btn-pill" id="btn-cfg-demo">Usar Modo Demo</button>
        <button type="button" class="btn-pill" id="btn-cfg-copy-link">Copiar link setup</button>
      </div>
    </section>

    <section class="settings-section">
      <h3>Apariencia</h3>
      <div class="seg-control" style="width:100%;">
        ${[
          ['dark', 'Terciopelo Oscuro'],
          ['light', 'Terciopelo Claro'],
          ['auto', 'Auto iOS']
        ].map(([val, lbl]) => `
          <button type="button" class="seg-btn ${prefs.theme === val ? 'active' : ''}" data-theme-opt="${val}" style="flex:1;">${lbl}</button>
        `).join('')}
      </div>
    </section>

    <section class="settings-section">
      <h3>Calendario de gastos fijos por quincena</h3>
      <p class="help-text">
        Define en qué quincena reservas cada gasto fijo. En Q2 se incluye todo lo pendiente del mes.
      </p>
      ${fixedLabels.map(([id, label]) => {
        const val = prefs.fixedSchedule[id] || DEFAULT_FIXED_SCHEDULE[id] || 'BOTH';
        return `
          <div class="sched-row">
            <span>${escapeHtml(label)}</span>
            <select class="input input-sm" style="width:155px;" data-sched-id="${id}">
              <option value="Q1" ${val === 'Q1' ? 'selected' : ''}>1ra quincena</option>
              <option value="Q2" ${val === 'Q2' ? 'selected' : ''}>2da quincena</option>
              <option value="BOTH" ${val === 'BOTH' ? 'selected' : ''}>Ambas (50/50)</option>
            </select>
          </div>
        `;
      }).join('')}
    </section>

    ${subscriptions.length > 0 ? `
      <section class="settings-section">
        <h3>Suscripciones por quincena</h3>
        <p class="help-text">
          Cada suscripción se deduce automáticamente según su historial o puedes reasignarla manualmente.
        </p>
        ${subscriptions.map((sub) => `
          <div class="sched-row">
            <span>${escapeHtml(sub.nombre)} <small style="color:var(--text-muted);">(${escapeHtml(formatMXN(sub.monto, { decimals: 0 }))})</small></span>
            <select class="input input-sm" style="width:145px;" data-sub-sched-id="${escapeHtml(sub.id)}">
              <option value="Q1" ${sub.quincena === 'Q1' ? 'selected' : ''}>1ra quincena (Q1)</option>
              <option value="Q2" ${sub.quincena === 'Q2' ? 'selected' : ''}>2da quincena (Q2)</option>
            </select>
          </div>
        `).join('')}
      </section>
    ` : `
      <section class="settings-section">
        <h3>Suscripciones por quincena</h3>
        <p class="help-text">
          Si conectaste tu hoja LifeOS y no ves cada suscripción por separado, actualiza tu Apps Script con el último <code>apps-script/Code.gs</code> y publica una <strong>Nueva versión</strong> (para incluir las notas de Presupuesto).
        </p>
      </section>
    `}
  `;

  dom.settingsBody.querySelector('#btn-cfg-save')?.addEventListener('click', async () => {
    const url = dom.settingsBody.querySelector('#cfg-url').value.trim();
    const token = dom.settingsBody.querySelector('#cfg-token').value.trim();
    if (!url || !token) {
      showToast('Ingresa la URL del Web App y tu Token.', true);
      return;
    }
    appState.config = saveConfig({ scriptUrl: url, token, mode: 'live' });
    closeSettings();
    await syncFromDrive({ silent: false });
  });

  dom.settingsBody.querySelector('#btn-cfg-demo')?.addEventListener('click', () => {
    appState.config = saveConfig({ ...appState.config, mode: 'demo' });
    clearCachedPayload();
    appState.data = createDemoPayload(getMexicoTodayISO());
    appState.lastSyncedAt = null;
    showToast('Modo Demo activado');
    closeSettings();
    renderActiveView();
  });

  dom.settingsBody.querySelector('#btn-cfg-copy-link')?.addEventListener('click', async () => {
    const url = dom.settingsBody.querySelector('#cfg-url').value.trim();
    const token = dom.settingsBody.querySelector('#cfg-token').value.trim();
    if (!url || !token) {
      showToast('Primero llena URL y Token.', true);
      return;
    }
    const link = buildSetupLink(url, token);
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link de configuración rápida copiado');
    } catch {
      showToast('No se pudo copiar automáticamente', true);
    }
  });

  dom.settingsBody.querySelectorAll('[data-theme-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.prefs.theme = btn.dataset.themeOpt;
      savePrefs(appState.prefs);
      applyTheme(appState.prefs.theme);
      renderSettingsBody();
    });
  });

  dom.settingsBody.querySelectorAll('[data-sched-id]').forEach((sel) => {
    sel.addEventListener('change', () => {
      appState.prefs.fixedSchedule[sel.dataset.schedId] = sel.value;
      savePrefs(appState.prefs);
      renderActiveView();
    });
  });

  dom.settingsBody.querySelectorAll('[data-sub-sched-id]').forEach((sel) => {
    sel.addEventListener('change', () => {
      appState.prefs.subscriptionSchedule = appState.prefs.subscriptionSchedule || {};
      appState.prefs.subscriptionSchedule[sel.dataset.subSchedId] = sel.value;
      savePrefs(appState.prefs);
      renderActiveView();
    });
  });
}

function openSettings() {
  renderSettingsBody();
  dom.settingsBackdrop.classList.remove('hidden');
}

function closeSettings() {
  dom.settingsBackdrop.classList.add('hidden');
}

function initPullToRefresh() {
  let startY = 0;
  let pulling = false;

  window.addEventListener('touchstart', (e) => {
    if (window.scrollY <= 2 && e.touches.length === 1 && dom.settingsBackdrop.classList.contains('hidden')) {
      startY = e.touches[0].clientY;
      pulling = true;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!pulling) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 55) {
      dom.pullIndicator.classList.add('visible');
      dom.pullText.textContent = dy > 95 ? 'Suelta para sincronizar' : 'Desliza para actualizar';
    }
  }, { passive: true });

  window.addEventListener('touchend', (e) => {
    if (!pulling) return;
    pulling = false;
    const endY = (e.changedTouches && e.changedTouches[0]?.clientY) || startY;
    const dy = endY - startY;
    dom.pullIndicator.classList.remove('visible');
    if (dy > 95) {
      syncFromDrive({ silent: false });
    }
  }, { passive: true });
}

function bootstrap() {
  const imported = tryImportSetupFromHash();
  if (imported) {
    appState.config = imported;
    showToast('Configuración importada correctamente');
  }

  applyTheme(appState.prefs.theme);
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (appState.prefs.theme === 'auto') applyTheme('auto');
  });

  const cached = loadCachedPayload();
  if (appState.config.mode === 'live' && cached?.payload) {
    appState.data = cached.payload;
    appState.lastSyncedAt = cached.savedAt;
  } else {
    appState.data = createDemoPayload(getMexicoTodayISO());
  }

  appState.scenariosState = loadScenariosState(appState.data);

  // Navegación de pestañas
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Navegación de quincenas
  dom.btnQPrev.addEventListener('click', () => {
    appState.selectedQuincena = shiftQuincena(appState.selectedQuincena, -1);
    renderActiveView();
  });
  dom.btnQNext.addEventListener('click', () => {
    appState.selectedQuincena = shiftQuincena(appState.selectedQuincena, 1);
    renderActiveView();
  });
  dom.btnQCurrent.addEventListener('click', () => {
    appState.selectedQuincena = getActiveQuincena(getMexicoTodayISO());
    renderActiveView();
  });

  // Botones header
  dom.btnRefresh.addEventListener('click', () => syncFromDrive({ silent: false }));
  dom.btnSettings.addEventListener('click', openSettings);
  dom.btnCloseSettings.addEventListener('click', closeSettings);
  dom.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.settingsBackdrop) closeSettings();
  });

  initPullToRefresh();
  renderActiveView();

  if (appState.config.mode === 'live' && appState.config.scriptUrl) {
    syncFromDrive({ silent: true });
  }

  if ('serviceWorker' in navigator) {
    const isLocalHost = ['127.0.0.1', 'localhost'].includes(window.location.hostname);
    if (isLocalHost) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const r of regs) r.unregister();
      }).catch(() => {});
    } else {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

bootstrap();
