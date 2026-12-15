/**
 * Persistencia local (localStorage) para configuración, caché de datos LifeOS,
 * preferencias de fijos y escenarios guardados.
 */
import { DEFAULT_FIXED_SCHEDULE, buildScenarioFromLifeOS, normalizeScenario } from './finance-engine.js';

const KEYS = {
  CONFIG: 'lifeos_finanzas_config_v1',
  CACHE: 'lifeos_finanzas_cache_v1',
  PREFS: 'lifeos_finanzas_prefs_v1',
  SCENARIOS: 'lifeos_finanzas_scenarios_v1'
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(KEYS.CONFIG);
    if (!raw) return { scriptUrl: '', token: '', mode: 'demo' };
    const parsed = JSON.parse(raw);
    return {
      scriptUrl: String(parsed.scriptUrl || '').trim(),
      token: String(parsed.token || '').trim(),
      mode: parsed.mode === 'live' && parsed.scriptUrl ? 'live' : 'demo'
    };
  } catch {
    return { scriptUrl: '', token: '', mode: 'demo' };
  }
}

export function saveConfig(cfg) {
  const clean = {
    scriptUrl: String(cfg.scriptUrl || '').trim(),
    token: String(cfg.token || '').trim(),
    mode: cfg.mode === 'live' ? 'live' : 'demo'
  };
  localStorage.setItem(KEYS.CONFIG, JSON.stringify(clean));
  return clean;
}

export function loadCachedPayload() {
  try {
    const raw = localStorage.getItem(KEYS.CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.payload) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedPayload(payload) {
  const entry = {
    savedAt: new Date().toISOString(),
    payload
  };
  localStorage.setItem(KEYS.CACHE, JSON.stringify(entry));
  return entry;
}

export function clearCachedPayload() {
  localStorage.removeItem(KEYS.CACHE);
}

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(KEYS.PREFS);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      theme: ['aurora', 'ambar', 'glaciar'].includes(parsed.theme) ? parsed.theme : 'aurora',
      motion: Boolean(parsed.motion),
      fixedSchedule: {
        ...DEFAULT_FIXED_SCHEDULE,
        ...(parsed.fixedSchedule || {})
      },
      budgetSchedule: parsed.budgetSchedule && typeof parsed.budgetSchedule === 'object'
        ? parsed.budgetSchedule
        : {},
      subscriptionSchedule: parsed.subscriptionSchedule && typeof parsed.subscriptionSchedule === 'object'
        ? parsed.subscriptionSchedule
        : {}
    };
  } catch {
    return {
      theme: 'aurora',
      motion: false,
      fixedSchedule: { ...DEFAULT_FIXED_SCHEDULE },
      budgetSchedule: {},
      subscriptionSchedule: {}
    };
  }
}

export function savePrefs(prefs) {
  localStorage.setItem(KEYS.PREFS, JSON.stringify(prefs));
  return prefs;
}

export function loadScenariosState(fallbackData, prefs = {}) {
  try {
    const raw = localStorage.getItem(KEYS.SCENARIOS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.list) && parsed.list.length > 0) {
        const list = parsed.list
          .map((s) => normalizeScenario(s, fallbackData, prefs))
          .filter(Boolean);
        if (list.length > 0) {
          const activeId = list.some((s) => s.id === parsed.activeId) ? parsed.activeId : list[0].id;
          const vigenteId = parsed.vigenteId && list.some((s) => s.id === parsed.vigenteId)
            ? parsed.vigenteId
            : null;
          return {
            activeId,
            vigenteId,
            list
          };
        }
      }
    }
  } catch {
    // Usar escenario base si falla el parseo
  }
  const initial = buildScenarioFromLifeOS(fallbackData, 'Escenario Base', prefs);
  const state = { activeId: initial.id, vigenteId: null, list: [initial] };
  saveScenariosState(state);
  return state;
}

export function saveScenariosState(state) {
  localStorage.setItem(KEYS.SCENARIOS, JSON.stringify(state));
  return state;
}

/**
 * Lee un hash #setup=<base64url JSON {url, token}> para configurar rápidamente el iPhone
 * sin teclear la URL larga, y limpia el hash de la barra de direcciones inmediatamente.
 */
export function tryImportSetupFromHash() {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/#setup=([A-Za-z0-9\-_]+)/);
    if (!match) return null;

    let b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const jsonStr = decodeURIComponent(escape(atob(b64)));
    const parsed = JSON.parse(jsonStr);

    if (parsed && parsed.url && parsed.token) {
      const saved = saveConfig({
        scriptUrl: String(parsed.url).trim(),
        token: String(parsed.token).trim(),
        mode: 'live'
      });
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
      return saved;
    }
  } catch {
    // Ignorar hash inválido
  }
  return null;
}

export function buildSetupLink(scriptUrl, token) {
  const json = JSON.stringify({ url: scriptUrl.trim(), token: token.trim() });
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = window.location.href.split('#')[0];
  return `${base}#setup=${b64}`;
}
