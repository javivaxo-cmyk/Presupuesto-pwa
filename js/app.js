/**
 * Controlador principal de LifeOS Finanzas PWA.
 */
import {
  computeDashboardState,
  formatQuincenaLabel,
  getActiveQuincena,
  getMexicoTodayISO,
  normalizeScenario,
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
import {
  createMotionController,
  requestMotionPermission,
  requiresIosMotionPermission
} from './motion.js';

const motionController = createMotionController();

function getMotionHintText(isEnabled) {
  if (!isEnabled) {
    return requiresIosMotionPermission()
      ? 'Reflejo de luz y profundidad al inclinar (solicita permiso en iOS)'
      : 'Reflejo de luz y profundidad al inclinar';
  }
  const st = motionController.getStatus();
  if (st.source === 'gyro') return 'Activo · giroscopio en vivo';
  if (st.source === 'accel') return 'Activo · acelerómetro en vivo';
  if (st.source === 'pointer') return 'Activo · vista previa con cursor';
  return requiresIosMotionPermission()
    ? 'Activo · inclina tu teléfono (si no responde tras reabrir iOS, toca Reactivar)'
    : 'Activo · inclina tu teléfono';
}

motionController.onStatusChange(() => {
  const el = dom.settingsBody?.querySelector('#motion-status-hint');
  if (el) el.textContent = getMotionHintText(Boolean(appState.prefs.motion));
});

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
    budgetScope: 'mes',
    showAllBudget: false,
    showScenarioSubs: true,
    showTdcDetail: false,
    showFixedDetail: true,
    scenarioPeriod: 'mensual',
    txSearch: '',
    txType: 'ALL',
    txAccount: 'ALL'
  }
};

function getVigenteScenario() {
  const vId = appState.scenariosState?.vigenteId;
  if (!vId || !Array.isArray(appState.scenariosState?.list)) return null;
  return appState.scenariosState.list.find((s) => s.id === vId) || null;
}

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
  const resolved = ['aurora', 'ambar', 'glaciar'].includes(theme) ? theme : 'aurora';
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    const colorMap = { aurora: '#070B18', ambar: '#150F0B', glaciar: '#E3ECFA' };
    metaTheme.setAttribute('content', colorMap[resolved] || '#070B18');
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
    budgetSchedule: appState.prefs.budgetSchedule,
    subscriptionSchedule: appState.prefs.subscriptionSchedule,
    vigenteScenario: getVigenteScenario()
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
      onChangeBudgetScope: (scope) => {
        appState.ui.budgetScope = scope;
        renderActiveView();
      },
      onToggleAllBudget: () => {
        appState.ui.showAllBudget = !appState.ui.showAllBudget;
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
      prefs: appState.prefs,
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
    if (appState.scenariosState?.list) {
      appState.scenariosState = saveScenariosState({
        ...appState.scenariosState,
        list: appState.scenariosState.list
          .map((s) => normalizeScenario(s, appState.data, appState.prefs))
          .filter(Boolean)
      });
    }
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
  const vigente = getVigenteScenario();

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
          ['aurora', 'Aurora'],
          ['ambar', 'Ámbar'],
          ['glaciar', 'Glaciar']
        ].map(([val, lbl]) => `
          <button type="button" class="seg-btn ${prefs.theme === val ? 'active' : ''}" data-theme-opt="${val}" style="flex:1;">${lbl}</button>
        `).join('')}
      </div>
      <div class="sched-row" style="padding-top:10px;border-top:1px solid var(--border);align-items:flex-start;">
        <div style="min-width:0;">
          <div style="font-weight:700;">Movimiento 3D (giroscopio)</div>
          <div class="help-text" id="motion-status-hint">${escapeHtml(getMotionHintText(Boolean(prefs.motion)))}</div>
          ${prefs.motion ? `
            <button type="button" class="btn-pill" id="btn-recalibrate-motion" style="margin-top:8px;min-height:30px;padding:4px 11px;font-size:11.5px;">Calibrar / Reactivar</button>
          ` : ''}
        </div>
        <button type="button" class="switch-btn ${prefs.motion ? 'on' : ''}" id="toggle-motion" aria-label="Activar o desactivar movimiento 3D" aria-pressed="${prefs.motion ? 'true' : 'false'}"></button>
      </div>
    </section>

    <section class="settings-section">
      <h3>Presupuesto y Escenarios</h3>
      <p class="help-text">
        El escenario vigente, los conceptos del presupuesto, sus quincenas de pago (Qna 1 / Qna 2) y el desglose de suscripciones se administran directamente en la pestaña <strong>Escenarios</strong>.
      </p>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <span style="font-size:12.5px;color:var(--text-secondary);">
          ${vigente ? `Vigente: <strong>★ ${escapeHtml(vigente.nombre)}</strong>` : 'Usando presupuesto base LifeOS'}
        </span>
        <button type="button" class="btn-pill primary" id="btn-cfg-goto-scenarios">Ir a Escenarios</button>
      </div>
    </section>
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

  dom.settingsBody.querySelector('#toggle-motion')?.addEventListener('click', async () => {
    if (!appState.prefs.motion) {
      const perm = await requestMotionPermission();
      if (perm !== 'granted') {
        appState.prefs.motion = false;
        savePrefs(appState.prefs);
        showToast('Permiso de movimiento denegado en el navegador', true);
        renderSettingsBody();
        return;
      }
      appState.prefs.motion = true;
      savePrefs(appState.prefs);
      motionController.start();
      showToast('Movimiento 3D activado');
    } else {
      appState.prefs.motion = false;
      savePrefs(appState.prefs);
      motionController.stop();
      showToast('Movimiento 3D desactivado');
    }
    renderSettingsBody();
  });

  dom.settingsBody.querySelector('#btn-recalibrate-motion')?.addEventListener('click', async () => {
    const perm = await requestMotionPermission();
    if (perm !== 'granted') {
      showToast('Permiso de movimiento denegado en el navegador', true);
      return;
    }
    if (!motionController.isActive()) {
      motionController.start();
    } else {
      motionController.recalibrate();
    }
    showToast('Sensor recalibrado');
    renderSettingsBody();
  });

  dom.settingsBody.querySelector('#btn-cfg-goto-scenarios')?.addEventListener('click', () => {
    closeSettings();
    switchTab('escenarios');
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
  if (appState.prefs.motion) {
    motionController.start();
  }

  const cached = loadCachedPayload();
  if (appState.config.mode === 'live' && cached?.payload) {
    appState.data = cached.payload;
    appState.lastSyncedAt = cached.savedAt;
  } else {
    appState.data = createDemoPayload(getMexicoTodayISO());
  }

  appState.scenariosState = loadScenariosState(appState.data, appState.prefs);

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
