/**
 * Controlador de reactividad 3D al movimiento del dispositivo (giroscopio +
 * acelerómetro en iOS/Android con respaldo de puntero en escritorio).
 * Modula variables CSS de iluminación especular, destello, inclinación 3D y parallax.
 */

const MAX_TILT_DEG = 18;
const MAX_ACCEL_G = 0.42;
const LERP_FACTOR = 0.16;
const SETTLE_EPSILON = 0.001;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Indica si el navegador exige permiso explícito mediante gesto del usuario (iOS Safari/PWA).
 */
export function requiresIosMotionPermission() {
  return (
    (typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function') ||
    (typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function')
  );
}

/**
 * Solicita permisos de orientación y movimiento (debe invocarse directamente en un evento click).
 * @returns {Promise<'granted'|'denied'>}
 */
export async function requestMotionPermission() {
  const requests = [];
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    requests.push(DeviceOrientationEvent.requestPermission());
  }
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    requests.push(DeviceMotionEvent.requestPermission());
  }
  if (requests.length === 0) return 'granted';

  try {
    const results = await Promise.allSettled(requests);
    const anyGranted = results.some((r) => r.status === 'fulfilled' && r.value === 'granted');
    return anyGranted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function createMotionController() {
  let active = false;
  let source = 'none';
  let hasGyro = false;
  let hasAccel = false;
  let baseBeta = null;
  let baseGamma = null;
  let baseAx = null;
  let baseAy = null;
  let tx = 0;
  let ty = 0;
  let x = 0;
  let y = 0;
  let rafId = 0;
  const listeners = new Set();

  const root = document.documentElement;
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function notifyStatus() {
    const status = getStatus();
    for (const cb of listeners) {
      try {
        cb(status);
      } catch {
        // Ignorar errores de observadores
      }
    }
  }

  function applyVars(nx, ny) {
    const angle = 135 + nx * 95 + ny * 65;
    const sheenX = 50 + nx * 46;
    const sheenY = 30 + ny * 44;
    root.style.setProperty('--tilt-x', nx.toFixed(4));
    root.style.setProperty('--tilt-y', ny.toFixed(4));
    root.style.setProperty('--tilt-angle', `${angle.toFixed(1)}deg`);
    root.style.setProperty('--sheen-x', `${sheenX.toFixed(1)}%`);
    root.style.setProperty('--sheen-y', `${sheenY.toFixed(1)}%`);
  }

  function resetVars() {
    tx = 0;
    ty = 0;
    x = 0;
    y = 0;
    root.style.setProperty('--tilt-x', '0');
    root.style.setProperty('--tilt-y', '0');
    root.style.setProperty('--tilt-angle', '135deg');
    root.style.setProperty('--sheen-x', '50%');
    root.style.setProperty('--sheen-y', '30%');
  }

  function resetBaselines() {
    baseBeta = null;
    baseGamma = null;
    baseAx = null;
    baseAy = null;
  }

  function stopRaf() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tick() {
    rafId = 0;
    if (!active || document.hidden || reducedMotionQuery?.matches) return;

    x += (tx - x) * LERP_FACTOR;
    y += (ty - y) * LERP_FACTOR;

    if (Math.abs(tx - x) < SETTLE_EPSILON && Math.abs(ty - y) < SETTLE_EPSILON) {
      x = tx;
      y = ty;
      applyVars(x, y);
      return;
    }

    applyVars(x, y);
    rafId = requestAnimationFrame(tick);
  }

  function scheduleTick() {
    if (!rafId && active && !document.hidden && !reducedMotionQuery?.matches) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function handleOrientation(e) {
    if (!active || document.hidden || reducedMotionQuery?.matches) return;
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number' || Number.isNaN(e.beta) || Number.isNaN(e.gamma)) {
      return;
    }

    const firstSignal = !hasGyro;
    hasGyro = true;
    source = 'gyro';

    if (baseBeta === null || baseGamma === null) {
      baseBeta = e.beta;
      baseGamma = e.gamma;
    }

    const dGamma = clamp(e.gamma - baseGamma, -MAX_TILT_DEG, MAX_TILT_DEG);
    const dBeta = clamp(e.beta - baseBeta, -MAX_TILT_DEG, MAX_TILT_DEG);

    tx = dGamma / MAX_TILT_DEG;
    ty = dBeta / MAX_TILT_DEG;
    scheduleTick();
    if (firstSignal) notifyStatus();
  }

  function handleDeviceMotion(e) {
    if (!active || hasGyro || document.hidden || reducedMotionQuery?.matches) return;
    const acc = e.accelerationIncludingGravity;
    if (!acc || typeof acc.x !== 'number' || typeof acc.y !== 'number' || Number.isNaN(acc.x) || Number.isNaN(acc.y)) {
      return;
    }

    const firstSignal = !hasAccel;
    hasAccel = true;
    source = 'accel';

    const gx = acc.x / 9.81;
    const gy = acc.y / 9.81;

    if (baseAx === null || baseAy === null) {
      baseAx = gx;
      baseAy = gy;
    }

    tx = clamp((gx - baseAx) / MAX_ACCEL_G, -1, 1);
    ty = clamp((-(gy - baseAy)) / MAX_ACCEL_G, -1, 1);
    scheduleTick();
    if (firstSignal) notifyStatus();
  }

  function handlePointerMove(e) {
    if (!active || hasGyro || hasAccel || document.hidden || reducedMotionQuery?.matches) return;
    if (e.pointerType !== 'mouse') return;

    const firstSignal = source !== 'pointer';
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    source = 'pointer';
    tx = clamp(((e.clientX / vw) - 0.5) * 1.8, -0.9, 0.9);
    ty = clamp(((e.clientY / vh) - 0.5) * 1.8, -0.9, 0.9);
    scheduleTick();
    if (firstSignal) notifyStatus();
  }

  function handleVisibilityChange() {
    if (!active) return;
    if (document.hidden) {
      stopRaf();
    } else {
      resetBaselines();
      scheduleTick();
    }
  }

  function handleReducedMotionChange() {
    if (reducedMotionQuery?.matches) {
      stopRaf();
      resetVars();
    }
  }

  function recalibrate() {
    resetBaselines();
    tx = 0;
    ty = 0;
    scheduleTick();
    notifyStatus();
  }

  function start() {
    if (active) return;
    if (reducedMotionQuery?.matches) {
      resetVars();
      return;
    }

    active = true;
    source = 'none';
    hasGyro = false;
    hasAccel = false;
    resetBaselines();
    root.setAttribute('data-motion', 'on');

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleDeviceMotion, true);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);
    notifyStatus();
  }

  function stop() {
    if (!active) {
      root.removeAttribute('data-motion');
      resetVars();
      return;
    }
    active = false;
    source = 'none';
    hasGyro = false;
    hasAccel = false;
    resetBaselines();
    stopRaf();
    root.removeAttribute('data-motion');
    resetVars();

    window.removeEventListener('deviceorientation', handleOrientation, true);
    window.removeEventListener('devicemotion', handleDeviceMotion, true);
    window.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
    notifyStatus();
  }

  function getStatus() {
    return {
      active,
      source,
      hasSignal: hasGyro || hasAccel || source === 'pointer'
    };
  }

  function onStatusChange(cb) {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  return {
    start,
    stop,
    recalibrate,
    isActive: () => active,
    getSource: () => source,
    getStatus,
    onStatusChange
  };
}
