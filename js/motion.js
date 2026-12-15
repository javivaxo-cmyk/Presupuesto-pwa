/**
 * Controlador de reactividad 3D al movimiento del dispositivo (giroscopio +
 * acelerómetro en iOS/Android con respaldo de puntero en escritorio).
 * Optimizado para 60fps: actualiza únicamente variables CSS usadas en `transform`
 * dentro de `.velvet-ambient` y `#view-root` (cero repintados de gradientes/máscaras),
 * aplica zona muerta anti-temblor y pausa automáticamente durante el scroll.
 */

const MAX_TILT_DEG = 18;
const MAX_ACCEL_G = 0.42;
const LERP_FACTOR = 0.16;
const SETTLE_EPSILON = 0.004;
const DEADZONE = 0.015;
const FRAME_INTERVAL_MS = 28;
const SCROLL_RESUME_MS = 140;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function applyDeadzone(delta, zone) {
  return Math.abs(delta) < zone ? 0 : delta;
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
  let lastPaintAt = 0;
  let isScrolling = false;
  let scrollTimer = 0;
  const listeners = new Set();

  const root = document.documentElement;
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function getMotionTargets() {
    const ambient = document.querySelector('.velvet-ambient');
    const viewRoot = document.getElementById('view-root');
    return [ambient, viewRoot].filter(Boolean);
  }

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
    const sheenTx = `${(nx * 56).toFixed(1)}px`;
    const sheenTy = `${(ny * 42).toFixed(1)}px`;
    const tiltX = nx.toFixed(4);
    const tiltY = ny.toFixed(4);

    for (const el of getMotionTargets()) {
      el.style.setProperty('--tilt-x', tiltX);
      el.style.setProperty('--tilt-y', tiltY);
      el.style.setProperty('--sheen-tx', sheenTx);
      el.style.setProperty('--sheen-ty', sheenTy);
    }
  }

  function resetVars() {
    tx = 0;
    ty = 0;
    x = 0;
    y = 0;
    for (const el of getMotionTargets()) {
      el.style.setProperty('--tilt-x', '0');
      el.style.setProperty('--tilt-y', '0');
      el.style.setProperty('--sheen-tx', '0px');
      el.style.setProperty('--sheen-ty', '0px');
    }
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

  function tick(now) {
    rafId = 0;
    if (!active || isScrolling || document.hidden || reducedMotionQuery?.matches) return;

    if (now - lastPaintAt < FRAME_INTERVAL_MS) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastPaintAt = now;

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
    if (!rafId && active && !isScrolling && !document.hidden && !reducedMotionQuery?.matches) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function handleOrientation(e) {
    if (!active || isScrolling || document.hidden || reducedMotionQuery?.matches) return;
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

    const nextTx = applyDeadzone(dGamma / MAX_TILT_DEG, DEADZONE);
    const nextTy = applyDeadzone(dBeta / MAX_TILT_DEG, DEADZONE);
    if (Math.abs(nextTx - tx) > DEADZONE || Math.abs(nextTy - ty) > DEADZONE) {
      tx = nextTx;
      ty = nextTy;
      scheduleTick();
    }
    if (firstSignal) notifyStatus();
  }

  function handleDeviceMotion(e) {
    if (!active || hasGyro || isScrolling || document.hidden || reducedMotionQuery?.matches) return;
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

    const nextTx = applyDeadzone(clamp((gx - baseAx) / MAX_ACCEL_G, -1, 1), DEADZONE);
    const nextTy = applyDeadzone(clamp((-(gy - baseAy)) / MAX_ACCEL_G, -1, 1), DEADZONE);
    if (Math.abs(nextTx - tx) > DEADZONE || Math.abs(nextTy - ty) > DEADZONE) {
      tx = nextTx;
      ty = nextTy;
      scheduleTick();
    }
    if (firstSignal) notifyStatus();
  }

  function handlePointerMove(e) {
    if (!active || hasGyro || hasAccel || isScrolling || document.hidden || reducedMotionQuery?.matches) return;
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

  function handleScroll() {
    if (!active) return;
    isScrolling = true;
    stopRaf();
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      isScrolling = false;
      scheduleTick();
    }, SCROLL_RESUME_MS);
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
    isScrolling = false;
    resetBaselines();
    root.setAttribute('data-motion', 'on');

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleDeviceMotion, true);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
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
    isScrolling = false;
    if (scrollTimer) {
      clearTimeout(scrollTimer);
      scrollTimer = 0;
    }
    resetBaselines();
    stopRaf();
    root.removeAttribute('data-motion');
    resetVars();

    window.removeEventListener('deviceorientation', handleOrientation, true);
    window.removeEventListener('devicemotion', handleDeviceMotion, true);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('scroll', handleScroll);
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
