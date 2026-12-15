/**
 * Controlador de reactividad 3D al movimiento del dispositivo (giroscopio en móvil
 * con respaldo sutil de puntero en escritorio). Modula únicamente variables CSS
 * de iluminación especular y profundidad en el cristal esmerilado.
 */

const MAX_TILT_DEG = 26;
const LERP_FACTOR = 0.11;
const SETTLE_EPSILON = 0.001;
const BASELINE_DRIFT = 0.0025;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Indica si el navegador exige permiso explícito mediante gesto del usuario (iOS Safari/PWA).
 */
export function requiresIosMotionPermission() {
  return (
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission === 'function'
  );
}

/**
 * Solicita permiso de movimiento/orientación (debe invocarse directamente en un evento click).
 * @returns {Promise<'granted'|'denied'>}
 */
export async function requestMotionPermission() {
  if (!requiresIosMotionPermission()) return 'granted';
  try {
    const res = await DeviceOrientationEvent.requestPermission();
    return res === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function createMotionController() {
  let active = false;
  let source = 'none';
  let hasGyro = false;
  let baseBeta = null;
  let baseGamma = null;
  let tx = 0;
  let ty = 0;
  let x = 0;
  let y = 0;
  let rafId = 0;

  const root = document.documentElement;
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function applyVars(nx, ny) {
    const angle = 135 + nx * 42 + ny * 24;
    const sheenX = 50 + nx * 34;
    const sheenY = 18 + ny * 26;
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
    root.style.setProperty('--sheen-y', '18%');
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

    hasGyro = true;
    source = 'gyro';

    if (baseBeta === null || baseGamma === null) {
      baseBeta = e.beta;
      baseGamma = e.gamma;
    } else {
      baseBeta += (e.beta - baseBeta) * BASELINE_DRIFT;
      baseGamma += (e.gamma - baseGamma) * BASELINE_DRIFT;
    }

    const dGamma = clamp(e.gamma - baseGamma, -MAX_TILT_DEG, MAX_TILT_DEG);
    const dBeta = clamp(e.beta - baseBeta, -MAX_TILT_DEG, MAX_TILT_DEG);

    tx = dGamma / MAX_TILT_DEG;
    ty = dBeta / MAX_TILT_DEG;
    scheduleTick();
  }

  function handlePointerMove(e) {
    if (!active || hasGyro || document.hidden || reducedMotionQuery?.matches) return;
    if (e.pointerType !== 'mouse') return;

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    source = 'pointer';
    tx = clamp(((e.clientX / vw) - 0.5) * 1.7, -0.85, 0.85);
    ty = clamp(((e.clientY / vh) - 0.5) * 1.7, -0.85, 0.85);
    scheduleTick();
  }

  function handleVisibilityChange() {
    if (!active) return;
    if (document.hidden) {
      stopRaf();
    } else {
      baseBeta = null;
      baseGamma = null;
      scheduleTick();
    }
  }

  function handleReducedMotionChange() {
    if (reducedMotionQuery?.matches) {
      stopRaf();
      resetVars();
    }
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
    baseBeta = null;
    baseGamma = null;
    root.setAttribute('data-motion', 'on');

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);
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
    baseBeta = null;
    baseGamma = null;
    stopRaf();
    root.removeAttribute('data-motion');
    resetVars();

    window.removeEventListener('deviceorientation', handleOrientation, true);
    window.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
  }

  return {
    start,
    stop,
    isActive: () => active,
    getSource: () => source
  };
}
