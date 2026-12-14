/**
 * Motor financiero puro de LifeOS (sin dependencias del DOM).
 * Todas las fechas de calendario operan en formato YYYY-MM-DD (America/Mexico_City)
 * para evitar desfases por zona horaria UTC.
 */

export const CREDIT_ACCOUNT_REGEX = /^(BBVA|BBVA AZUL|BBVA ORO|MP|MP TDC|NU|KLAR|DIDI)$/i;
export const VALES_ACCOUNT_REGEX = /^vales( de despensa)?$/i;

export const DEFAULT_FIXED_SCHEDULE = {
  renta: 'Q1',
  prestamo: 'BOTH',
  gasolina: 'BOTH',
  suscripcion: 'BOTH',
  extraPrestamo: 'BOTH',
  gym: 'Q2',
  telefonia: 'Q2'
};

export const VALID_QUINCENA_MODES = ['Q1', 'Q2', 'BOTH'];

const LEGACY_FIXED_SCHEDULE_KEYS = {
  renta: ['renta'],
  prestamo: ['prestamo', 'prestamo_2_pagos', 'prestamo_quincenal'],
  gasolina: ['gasolina'],
  suscripcion: ['suscripcion', 'suscripciones'],
  gym: ['gym'],
  telefonia: ['telefonia'],
  extraPrestamo: ['extra_prestamo', 'extra_al_prestamo', 'extraprestamo']
};

const MONTH_SHORT_ES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
];

const MONTH_LONG_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Convierte un texto YYYY-MM-DD a año, mes (1-12) y día numéricos.
 */
export function parseISODate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3])
  };
}

/**
 * Formatea (year, month 1-12, day) a YYYY-MM-DD usando aritmética UTC pura sobre calendario gregoriano.
 */
export function toISODate(year, month, day) {
  const dt = new Date(Date.UTC(year, month - 1, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Obtiene la fecha YYYY-MM-DD actual en la zona horaria de Ciudad de México.
 */
export function getMexicoTodayISO(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now);
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    if (map.year && map.month && map.day) {
      return `${map.year}-${map.month}-${map.day}`;
    }
  } catch {
    // Fallback si Intl no soporta timeZone
  }
  return toISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Suma días calendario a un YYYY-MM-DD.
 */
export function addDaysISO(dateStr, deltaDays) {
  const p = parseISODate(dateStr);
  if (!p) return null;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Diferencia en días calendario entre dos YYYY-MM-DD (b - a).
 */
export function diffDaysISO(aStr, bStr) {
  const a = parseISODate(aStr);
  const b = parseISODate(bStr);
  if (!a || !b) return 0;
  const ta = Date.UTC(a.year, a.month - 1, a.day);
  const tb = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((tb - ta) / 86400000);
}

/**
 * Replica exacta de Google Sheets WORKDAY.INTL(dateStr, -1) con fin de semana sábado/domingo:
 * retrocede 1 día y, mientras caiga en sábado (6) o domingo (0), retrocede otro día.
 */
export function workdayPrev(dateStr) {
  const p = parseISODate(dateStr);
  if (!p) return null;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day - 1));
  while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) {
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return dt.toISOString().slice(0, 10);
}

/**
 * Primer día del mes siguiente para (year, month 1-12).
 */
export function nextMonthFirst(year, month) {
  if (month === 12) return toISODate(year + 1, 1, 1);
  return toISODate(year, month + 1, 1);
}

/**
 * Determina el mes presupuestal (year, month) al que pertenece la fecha dada
 * según Reglas financieras!B17:
 * Si dateStr >= último día hábil del mes calendario actual, ya pertenece al mes siguiente.
 */
export function getBudgetMonthForDate(dateStr) {
  const p = parseISODate(dateStr);
  if (!p) return null;
  const thisMonthEndWorkday = workdayPrev(nextMonthFirst(p.year, p.month));
  if (dateStr >= thisMonthEndWorkday) {
    return p.month === 12
      ? { year: p.year + 1, month: 1 }
      : { year: p.year, month: p.month + 1 };
  }
  return { year: p.year, month: p.month };
}

/**
 * Calcula los rangos [start, end) y fechas de nómina para Q1 y Q2 de un mes presupuestal.
 * Basado en Finanzas!B2:C4:
 * - q1Start = WORKDAY.INTL(M, -1)
 * - q2Start = WORKDAY.INTL(M + 15, -1)  (es decir WORKDAY.INTL(YYYY-MM-16, -1))
 * - q2End   = WORKDAY.INTL(EDATE(M, 1), -1)
 */
export function getQuincenaRange(year, month, qNum) {
  const monthFirst = toISODate(year, month, 1);
  const sixteenth = toISODate(year, month, 16);
  const nextFirst = nextMonthFirst(year, month);

  const q1Start = workdayPrev(monthFirst);
  const q2Start = workdayPrev(sixteenth);
  const q2End = workdayPrev(nextFirst);

  if (qNum === 1) {
    return {
      year,
      month,
      q: 1,
      start: q1Start,
      end: q2Start,
      payday: q2Start,
      q1Start,
      q2Start,
      q2End
    };
  }
  return {
    year,
    month,
    q: 2,
    start: q2Start,
    end: q2End,
    payday: q2End,
    q1Start,
    q2Start,
    q2End
  };
}

/**
 * Obtiene la quincena activa para una fecha YYYY-MM-DD.
 */
export function getActiveQuincena(dateStr = getMexicoTodayISO()) {
  const bm = getBudgetMonthForDate(dateStr);
  if (!bm) return getQuincenaRange(2026, 12, 1);
  const r1 = getQuincenaRange(bm.year, bm.month, 1);
  if (dateStr >= r1.start && dateStr < r1.end) {
    return r1;
  }
  return getQuincenaRange(bm.year, bm.month, 2);
}

/**
 * Desplaza una quincena N pasos (+1 siguiente, -1 anterior).
 */
export function shiftQuincena(qObj, delta) {
  let { year, month, q } = qObj;
  let steps = delta;
  while (steps !== 0) {
    if (steps > 0) {
      if (q === 1) {
        q = 2;
      } else {
        q = 1;
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
      steps -= 1;
    } else {
      if (q === 2) {
        q = 1;
      } else {
        q = 2;
        month -= 1;
        if (month < 1) {
          month = 12;
          year -= 1;
        }
      }
      steps += 1;
    }
  }
  return getQuincenaRange(year, month, q);
}

export function formatShortDateES(dateStr) {
  const p = parseISODate(dateStr);
  if (!p) return dateStr || '';
  return `${p.day} ${MONTH_SHORT_ES[p.month - 1]}`;
}

export function formatQuincenaLabel(qObj) {
  const range = getQuincenaRange(qObj.year, qObj.month, qObj.q);
  const inclusiveEnd = addDaysISO(range.end, -1);
  const mName = MONTH_LONG_ES[range.month - 1];
  return {
    title: `Q${range.q} · ${mName} ${range.year}`,
    shortTitle: `Q${range.q} ${MONTH_SHORT_ES[range.month - 1]} ${range.year}`,
    rangeText: `${formatShortDateES(range.start)} – ${formatShortDateES(inclusiveEnd)}`,
    paydayText: `Nómina ${formatShortDateES(range.payday)}`
  };
}

/**
 * Normaliza un valor numérico proveniente de texto o número.
 */
export function toNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,\s]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Determina si una cuenta corresponde a Tarjeta de Crédito en LifeOS.
 */
export function isCreditAccount(cuenta) {
  if (!cuenta || typeof cuenta !== 'string') return false;
  return CREDIT_ACCOUNT_REGEX.test(cuenta.trim());
}

/**
 * Determina si una cuenta corresponde a Vales de despensa.
 */
export function isValesAccount(cuenta) {
  if (!cuenta || typeof cuenta !== 'string') return false;
  return VALES_ACCOUNT_REGEX.test(cuenta.trim());
}

/**
 * Normaliza el nombre de cuenta/tarjeta para empatar Tarjetas vs Transacciones.
 * Tarjetas usa "BBVA AZUL" / "BBVA ORO", mientras Transacciones usa "BBVA" / "BBVA Oro".
 */
export function normalizeCardKey(name) {
  const upper = String(name || '').trim().toUpperCase();
  if (upper === 'BBVA' || upper === 'BBVA AZUL') return 'BBVA AZUL';
  if (upper === 'BBVA ORO') return 'BBVA ORO';
  return upper;
}

/**
 * Determina si una fila de transacción es regulador histórico (año 2000).
 */
export function isRegulatorTx(tx) {
  const d = tx.fechaBudgetISO || tx.fechaISO || '';
  return d.startsWith('2000-');
}

/**
 * Normaliza los registros crudos de transacciones provenientes de Apps Script o demo.
 */
export function normalizeTransactions(rawList = []) {
  return rawList
    .filter((tx) => tx && (tx.fechaISO || tx.fechaBudgetISO))
    .map((tx, idx) => {
      const fechaISO = String(tx.fechaBudgetISO || tx.fechaISO).slice(0, 10);
      const fechaRealISO = String(tx.fechaISO || fechaISO).slice(0, 10);
      return {
        rowIndex: Number(tx.rowIndex || idx + 2),
        fechaISO: fechaRealISO,
        fechaTime: tx.fechaTime || `${fechaRealISO}T00:00:00`,
        fechaBudgetISO: fechaISO,
        concepto: String(tx.concepto || '').trim(),
        monto: toNumber(tx.monto),
        tipo: String(tx.tipo || '').trim(),
        cuenta: String(tx.cuenta || '').trim(),
        categoria: String(tx.categoria || '').trim(),
        notas: String(tx.notas || '').trim(),
        metodo: String(tx.metodo || '').trim()
      };
    });
}

/**
 * Calcula el resumen total de Tarjetas de Crédito (SIN filtro temporal de quincena).
 * Replica exactamente Finanzas!B25 y Tarjetas!E9:K15.
 */
export function computeTdcSummary(data, activeQuincena, options = {}) {
  const reglas = data.reglas || {};
  const txs = normalizeTransactions(data.transacciones);
  const cards = (data.tarjetas || []).map((c) => ({ ...c }));

  const ultimaFila = toNumber(reglas.ultimaFilaConciliada);
  const hasReconciledBase = typeof reglas.saldoConciliado === 'number' || toNumber(reglas.saldoConciliado) > 0;

  let postSpendTotal = 0;
  let postPaymentsTotal = 0;
  const postSpendByCard = {};
  const postPayByCard = {};

  for (const tx of txs) {
    if (isRegulatorTx(tx)) continue;
    if (!isCreditAccount(tx.cuenta)) continue;
    if (ultimaFila > 0 && tx.rowIndex <= ultimaFila) continue;

    const key = normalizeCardKey(tx.cuenta);
    if (tx.tipo === 'Gasto') {
      postSpendTotal += tx.monto;
      postSpendByCard[key] = (postSpendByCard[key] || 0) + tx.monto;
    } else if (tx.tipo === 'Pago_tarjeta') {
      postPaymentsTotal += tx.monto;
      postPayByCard[key] = (postPayByCard[key] || 0) + tx.monto;
    }
  }

  const cardsComputed = cards.map((card) => {
    const key = normalizeCardKey(card.nombre);
    const deltaSpend = ultimaFila > 0 ? (postSpendByCard[key] || 0) : 0;
    const deltaPay = ultimaFila > 0 ? (postPayByCard[key] || 0) : 0;
    const saldoBase = toNumber(card.saldoActual);
    const saldoVivo = Math.max(0, round2(saldoBase + deltaSpend - deltaPay));
    const limite = toNumber(card.limite);
    const disponible = Math.max(0, round2(limite - saldoVivo));
    const utilizacion = limite > 0 ? saldoVivo / limite : 0;
    const usarQ = String(card.usarQuincena || '').toLowerCase();
    const recommendedNow = activeQuincena
      ? (activeQuincena.q === 1 ? usarQ.includes('primer') : usarQ.includes('segund'))
      : false;

    return {
      ...card,
      key,
      limite,
      saldoBase,
      saldoVivo,
      disponible,
      utilizacion,
      recommendedNow,
      hasPostMovements: deltaSpend > 0 || deltaPay > 0
    };
  });

  const sumCardBalances = round2(cardsComputed.reduce((acc, c) => acc + c.saldoVivo, 0));
  const limiteTotal = round2(cardsComputed.reduce((acc, c) => acc + c.limite, 0));

  const saldoTotal = hasReconciledBase
    ? round2(toNumber(reglas.saldoConciliado) + postSpendTotal - postPaymentsTotal)
    : sumCardBalances;

  const disponibleTotal = Math.max(0, round2(limiteTotal - saldoTotal));
  const utilizacionGlobal = limiteTotal > 0 ? saldoTotal / limiteTotal : 0;

  // Cobertura con la próxima nómina (Finanzas!B24:B29)
  const nominaEstimada = toNumber(reglas.nominaEstimada);
  const extrasQuincena = toNumber(reglas.ingresosExtraQuincena);
  const efectivoAdicional = toNumber(reglas.efectivoAdicional);
  const liquidezProxima = round2(nominaEstimada + extrasQuincena + efectivoAdicional);

  const range = activeQuincena
    ? getQuincenaRange(activeQuincena.year, activeQuincena.month, activeQuincena.q)
    : null;
  const nextPaydayIsQ2End = range ? range.payday === range.q2End : false;
  const nextQ = nextPaydayIsQ2End ? 1 : 2;

  let obligacionesAlCobrar = 0;
  if (data.vigenteScenario) {
    const budgetList = Array.isArray(data.presupuesto) ? data.presupuesto : [];
    for (const item of budgetList) {
      const legacyId = mapConceptToLegacyFixedId(item);
      if (legacyId !== 'renta' && legacyId !== 'prestamo') continue;
      const qMode = normalizeQuincenaMode(item.quincena, resolveConceptQuincena(item));
      const amt = toNumber(item.tope);
      if (qMode === 'BOTH') {
        obligacionesAlCobrar += amt / 2;
      } else if ((nextQ === 1 && qMode === 'Q1') || (nextQ === 2 && qMode === 'Q2')) {
        obligacionesAlCobrar += amt;
      }
    }
    obligacionesAlCobrar = round2(obligacionesAlCobrar);
  } else {
    const budgetSched = options.budgetSchedule || {};
    const fixedSched = options.fixedSchedule || {};
    const rentaQ = resolveConceptQuincena({ concepto: 'Renta', categoriaTx: 'Renta' }, budgetSched, fixedSched);
    const prestamoQ = resolveConceptQuincena({ concepto: 'Préstamo', categoriaTx: 'Prestamo' }, budgetSched, fixedSched);
    const rentaAmt = toNumber(reglas.rentaQ1);
    const prestamoMes = round2(toNumber(reglas.prestamoQuincena) * 2);

    if (rentaQ === 'BOTH') obligacionesAlCobrar += rentaAmt / 2;
    else if ((nextQ === 1 && rentaQ === 'Q1') || (nextQ === 2 && rentaQ === 'Q2')) obligacionesAlCobrar += rentaAmt;

    if (prestamoQ === 'BOTH') obligacionesAlCobrar += prestamoMes / 2;
    else if ((nextQ === 1 && prestamoQ === 'Q1') || (nextQ === 2 && prestamoQ === 'Q2')) obligacionesAlCobrar += prestamoMes;

    obligacionesAlCobrar = round2(obligacionesAlCobrar);
  }

  const margenTrasLiquidar = round2(liquidezProxima - obligacionesAlCobrar - saldoTotal);

  return {
    saldoTotal,
    limiteTotal,
    disponibleTotal,
    utilizacionGlobal,
    postSpendTotal: round2(postSpendTotal),
    postPaymentsTotal: round2(postPaymentsTotal),
    ultimaFilaConciliada: ultimaFila,
    cards: cardsComputed,
    cobertura: {
      fechaPago: range ? range.payday : null,
      nextQ,
      nominaBase: nominaEstimada,
      extrasQuincena,
      liquidezProxima,
      obligacionesAlCobrar,
      margenTrasLiquidar,
      cubreTotal: margenTrasLiquidar >= 0
    }
  };
}

/**
 * Calcula los totales de la quincena seleccionada [start, end).
 */
export function computeQuincenaSummary(data, qObj, todayISO = getMexicoTodayISO(), options = {}) {
  const range = getQuincenaRange(qObj.year, qObj.month, qObj.q);
  const reglas = data.reglas || {};
  const txs = normalizeTransactions(data.transacciones);

  const txEnQuincena = txs.filter(
    (tx) => !isRegulatorTx(tx) && tx.fechaBudgetISO >= range.start && tx.fechaBudgetISO < range.end
  );

  let gastoTotal = 0;
  let gastoCredito = 0;
  let gastoVales = 0;
  let gastoDebito = 0;
  let abonosTarjetas = 0;
  let ingresos = 0;
  const porCategoria = {};

  for (const tx of txEnQuincena) {
    if (tx.tipo === 'Gasto') {
      gastoTotal += tx.monto;
      if (isCreditAccount(tx.cuenta)) {
        gastoCredito += tx.monto;
      } else if (isValesAccount(tx.cuenta)) {
        gastoVales += tx.monto;
      } else {
        gastoDebito += tx.monto;
      }
      const cat = tx.categoria || 'Otro';
      porCategoria[cat] = round2((porCategoria[cat] || 0) + tx.monto);
    } else if (tx.tipo === 'Pago_tarjeta') {
      abonosTarjetas += tx.monto;
    } else if (tx.tipo === 'Ingreso') {
      ingresos += tx.monto;
    }
  }

  gastoTotal = round2(gastoTotal);
  gastoCredito = round2(gastoCredito);
  gastoVales = round2(gastoVales);
  gastoDebito = round2(gastoDebito);
  const gastoBolsillo = round2(gastoTotal - gastoVales);

  let topeQuincenalReferencia = round2(toNumber(reglas.topeMensual) / 2);
  if (data.vigenteEvaluation?.desgloseQuincenas) {
    topeQuincenalReferencia = qObj.q === 1
      ? data.vigenteEvaluation.desgloseQuincenas.q1.presupuesto
      : data.vigenteEvaluation.desgloseQuincenas.q2.presupuesto;
  } else if (Array.isArray(data.presupuesto) && data.presupuesto.length > 0) {
    let q1Sum = 0;
    let q2Sum = 0;
    for (const item of data.presupuesto) {
      if (!item || !item.concepto || item.activo === false) continue;
      if (isSubscriptionBudgetItem(item) && !Array.isArray(item.subItems) && item.notas) {
        const subs = resolveSubscriptionsSchedule(
          { presupuesto: [item], transacciones: data.transacciones },
          options.subscriptionSchedule || {}
        ).subscriptions;
        if (subs.length > 0) {
          for (const s of subs) {
            if (s.quincena === 'Q2') q2Sum += s.monto;
            else q1Sum += s.monto;
          }
          continue;
        }
      }
      const totals = computeBudgetItemTotals(item, options.budgetSchedule, options.fixedSchedule);
      q1Sum += totals.q1;
      q2Sum += totals.q2;
    }
    const presSum = round2(q1Sum + q2Sum);
    const reglaTope = toNumber(reglas.topeMensual);
    if (presSum > 0 && (reglaTope <= 0 || presSum >= reglaTope * 0.7)) {
      topeQuincenalReferencia = qObj.q === 1 ? round2(q1Sum) : round2(q2Sum);
    }
  }

  const pctTope = topeQuincenalReferencia > 0 ? gastoBolsillo / topeQuincenalReferencia : 0;

  let diasRestantes = null;
  if (todayISO >= range.start && todayISO < range.end) {
    diasRestantes = Math.max(0, diffDaysISO(todayISO, range.end));
  }

  return {
    range,
    gastoTotal,
    gastoCredito,
    gastoVales,
    gastoDebito,
    gastoBolsillo,
    abonosTarjetas: round2(abonosTarjetas),
    ingresos: round2(ingresos),
    topeQuincenalReferencia,
    pctTope,
    diasRestantes,
    porCategoria,
    transacciones: txEnQuincena.slice().sort((a, b) => {
      if (a.fechaTime !== b.fechaTime) return b.fechaTime.localeCompare(a.fechaTime);
      return b.rowIndex - a.rowIndex;
    })
  };
}

function sumCategoryInRange(txs, start, end, categoryName) {
  const target = normalizeText(categoryName);
  let sum = 0;
  for (const tx of txs) {
    if (isRegulatorTx(tx)) continue;
    if (tx.tipo !== 'Gasto') continue;
    if (tx.fechaBudgetISO < start || tx.fechaBudgetISO >= end) continue;
    if (normalizeText(tx.categoria) === target) {
      sum += tx.monto;
    }
  }
  return round2(sum);
}

/**
 * Normaliza texto a minúsculas sin acentos ni espacios extra.
 */
export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function makeSubId(nombre) {
  return normalizeText(nombre)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function normalizeQuincenaMode(val, fallback = 'BOTH') {
  const u = typeof val === 'string' ? val.trim().toUpperCase() : '';
  if (VALID_QUINCENA_MODES.includes(u)) return u;
  return VALID_QUINCENA_MODES.includes(fallback) ? fallback : 'BOTH';
}

export function makeConceptKey(itemOrName) {
  if (itemOrName && typeof itemOrName === 'object') {
    return makeSubId(itemOrName.categoriaTx || itemOrName.concepto || '');
  }
  return makeSubId(itemOrName || '');
}

function mapConceptToLegacyFixedId(item) {
  const candidates = typeof item === 'object'
    ? [item?.categoriaTx, item?.concepto]
    : [item];
  for (const raw of candidates) {
    const norm = normalizeText(raw);
    if (!norm) continue;
    if (norm === 'renta') return 'renta';
    if (norm === 'prestamo' || norm === 'prestamo (2 pagos)' || norm === 'prestamo quincenal') return 'prestamo';
    if (norm === 'gasolina') return 'gasolina';
    if (norm === 'suscripcion' || norm === 'suscripciones') return 'suscripcion';
    if (norm === 'gym') return 'gym';
    if (norm === 'telefonia') return 'telefonia';
    if (norm === 'extra prestamo' || norm === 'extra al prestamo') return 'extraPrestamo';
  }
  return null;
}

function inferCategoryTx(concepto, fallbackPresupuesto = []) {
  const norm = normalizeText(concepto);
  const matched = fallbackPresupuesto.find(
    (p) => p && (normalizeText(p.concepto) === norm || normalizeText(p.categoriaTx) === norm)
  );
  if (matched?.categoriaTx) return matched.categoriaTx;

  const known = {
    renta: 'Renta',
    prestamo: 'Prestamo',
    'prestamo (2 pagos)': 'Prestamo',
    'prestamo quincenal': 'Prestamo',
    gasolina: 'Gasolina',
    gym: 'Gym',
    telefonia: 'Telefonia',
    suscripcion: 'Suscripcion',
    suscripciones: 'Suscripcion',
    despensa: 'Despensa',
    'extra prestamo': 'Extra préstamo',
    'extra al prestamo': 'Extra préstamo'
  };
  if (known[norm]) return known[norm];
  return String(concepto || '').trim() || 'Concepto';
}

export function resolveConceptQuincena(item, budgetSchedule = {}, fixedSchedule = {}) {
  if (item?.quincena) {
    const explicit = normalizeQuincenaMode(item.quincena, '');
    if (VALID_QUINCENA_MODES.includes(explicit)) return explicit;
  }

  const key = makeConceptKey(item);
  if (key && VALID_QUINCENA_MODES.includes(budgetSchedule?.[key])) {
    return budgetSchedule[key];
  }
  const altKey = item && typeof item === 'object' ? makeSubId(item.concepto || '') : '';
  if (altKey && VALID_QUINCENA_MODES.includes(budgetSchedule?.[altKey])) {
    return budgetSchedule[altKey];
  }

  const legacyId = mapConceptToLegacyFixedId(item);
  if (legacyId) {
    const legacyKeys = LEGACY_FIXED_SCHEDULE_KEYS[legacyId] || [];
    for (const lk of legacyKeys) {
      if (VALID_QUINCENA_MODES.includes(budgetSchedule?.[lk])) {
        return budgetSchedule[lk];
      }
    }
    if (VALID_QUINCENA_MODES.includes(fixedSchedule?.[legacyId])) {
      return fixedSchedule[legacyId];
    }
    if (VALID_QUINCENA_MODES.includes(DEFAULT_FIXED_SCHEDULE[legacyId])) {
      return DEFAULT_FIXED_SCHEDULE[legacyId];
    }
  }

  return 'BOTH';
}

export function isSubscriptionBudgetItem(item) {
  return normalizeText(item?.categoriaTx) === 'suscripcion' || normalizeText(item?.concepto).startsWith('suscrip');
}

export function normalizeScenarioSubItem(sub, idx = 0) {
  const nombre = String(sub?.nombre || `Suscripción ${idx + 1}`).trim() || `Suscripción ${idx + 1}`;
  const baseId = makeSubId(nombre) || `sub_${idx}`;
  return {
    id: sub?.id || `${baseId}_${idx}`,
    nombre,
    monto: round2(Math.max(0, toNumber(sub?.monto))),
    quincena: sub?.quincena === 'Q2' ? 'Q2' : 'Q1',
    activo: sub?.activo !== false
  };
}

export function formatSubscriptionsNote(subItems = []) {
  return (Array.isArray(subItems) ? subItems : [])
    .filter((s) => s && s.activo !== false && toNumber(s.monto) > 0 && s.nombre)
    .map((s) => `${s.nombre} ${round2(toNumber(s.monto))}`)
    .join(' + ');
}

export function computeBudgetItemTotals(item, budgetSchedule = {}, fixedSchedule = {}) {
  if (!item || item.activo === false) {
    return { total: 0, q1: 0, q2: 0 };
  }
  if (Array.isArray(item.subItems) && (item.subItems.length > 0 || isSubscriptionBudgetItem(item))) {
    if (item.subItems.length > 0) {
      let q1 = 0;
      let q2 = 0;
      for (const sub of item.subItems) {
        if (!sub || sub.activo === false) continue;
        const amt = Math.max(0, toNumber(sub.monto));
        if (sub.quincena === 'Q2') q2 += amt;
        else q1 += amt;
      }
      q1 = round2(q1);
      q2 = round2(q2);
      return { total: round2(q1 + q2), q1, q2 };
    }
  }
  const monto = round2(Math.max(0, toNumber(item.monto ?? item.tope)));
  const qMode = resolveConceptQuincena(item, budgetSchedule, fixedSchedule);
  if (qMode === 'Q1') return { total: monto, q1: monto, q2: 0 };
  if (qMode === 'Q2') return { total: monto, q1: 0, q2: monto };
  const q1 = round2(monto / 2);
  return { total: monto, q1, q2: round2(monto - q1) };
}

export function normalizeScenario(scenario, fallbackData = null, prefs = {}) {
  if (!scenario || typeof scenario !== 'object') return null;
  const fallbackPres = Array.isArray(fallbackData?.presupuesto) ? fallbackData.presupuesto : [];
  const rawPres = Array.isArray(scenario.presupuesto) ? scenario.presupuesto : [];
  const subSchedule = prefs?.subscriptionSchedule || {};

  const presupuesto = rawPres.map((item, idx) => {
    const concepto = String(item?.concepto || 'Concepto').trim() || 'Concepto';
    const categoriaTx = String(item?.categoriaTx || inferCategoryTx(concepto, fallbackPres)).trim() || concepto;
    const matched = fallbackPres.find(
      (p) => p && (
        normalizeText(p.categoriaTx) === normalizeText(categoriaTx) ||
        normalizeText(p.concepto) === normalizeText(concepto)
      )
    );
    const notas = item?.notas !== undefined ? String(item.notas || '') : String(matched?.notas || '');
    const quincena = resolveConceptQuincena({ ...item, concepto, categoriaTx });
    let monto = Math.max(0, toNumber(item?.monto ?? item?.tope));
    let subItems;

    if (isSubscriptionBudgetItem({ concepto, categoriaTx })) {
      if (Array.isArray(item?.subItems) && item.subItems.length > 0) {
        subItems = item.subItems.map((s, sIdx) => normalizeScenarioSubItem(s, sIdx));
      } else if (item?.subItemsCleared === true) {
        subItems = [];
      } else {
        const resolvedSubs = fallbackData
          ? getPreloadableSubscriptions(fallbackData, subSchedule)
          : parseSubscriptionsFromNote(notas).map((s) => ({
              ...s,
              quincena: subSchedule?.[s.id] === 'Q2' ? 'Q2' : 'Q1'
            }));
        if (resolvedSubs.length > 0) {
          subItems = resolvedSubs.map((s, sIdx) => normalizeScenarioSubItem({ ...s, activo: true }, sIdx));
        } else if (Array.isArray(item?.subItems)) {
          subItems = [];
        }
      }
      if (Array.isArray(subItems) && subItems.length > 0) {
        monto = round2(subItems.reduce((acc, s) => (s.activo !== false ? acc + s.monto : acc), 0));
      }
    }

    const out = {
      id: item?.id || `b_${idx}_${Date.now()}`,
      grupo: String(item?.grupo || matched?.grupo || 'Otros').trim() || 'Otros',
      concepto,
      categoriaTx,
      monto,
      quincena,
      activo: item?.activo !== false,
      notas
    };
    if (Array.isArray(subItems)) {
      out.subItems = subItems;
      if (item?.subItemsCleared === true && subItems.length === 0) {
        out.subItemsCleared = true;
      }
    }
    return out;
  });

  return {
    ...scenario,
    id: scenario.id || `scen_${Date.now()}`,
    nombre: String(scenario.nombre || 'Escenario'),
    nominaQuincenal: Math.max(0, toNumber(scenario.nominaQuincenal)),
    quincenasMes: Number(scenario.quincenasMes) === 3 ? 3 : 2,
    ingresosExtra: Array.isArray(scenario.ingresosExtra) ? scenario.ingresosExtra.map((x) => ({ ...x })) : [],
    presupuesto,
    ahorrosActivos: scenario.ahorrosActivos !== false,
    ahorros: Array.isArray(scenario.ahorros) ? scenario.ahorros.map((s) => ({ ...s })) : []
  };
}

/**
 * Parsea la nota de Suscripciones en Presupuesto, ej:
 * "Nube 50 + IA Pro 400 + Club+ 150 + Fitness App 200"
 * Separa por " + " (con espacios) para no romper nombres con "+" como "Meli+ 400".
 */
export function parseSubscriptionsFromNote(noteText) {
  if (!noteText || typeof noteText !== 'string') return [];
  const parts = noteText.split(/\s+\+\s+/);
  const subs = [];
  for (const raw of parts) {
    const seg = raw.trim();
    const m = seg.match(/^(.+?)\s+\$?(\d+(?:[.,]\d+)?)$/);
    if (!m) continue;
    const nombre = m[1].trim();
    const monto = toNumber(m[2].replace(',', ''));
    const id = makeSubId(nombre);
    if (!id || monto <= 0) continue;
    subs.push({ id, nombre, monto: round2(monto) });
  }
  return subs;
}

function matchesSubscriptionTx(tx, sub) {
  if (isRegulatorTx(tx) || tx.tipo !== 'Gasto') return false;
  if (normalizeText(tx.categoria) !== 'suscripcion') return false;
  const txName = normalizeText(tx.concepto);
  if (!txName) return false;
  const subFull = normalizeText(sub.nombre);
  const subBase = subFull.replace(/\++$/, '').trim();
  if (txName === subFull || txName === subBase) return true;
  if (subBase.length >= 3 && txName.includes(subBase)) return true;
  return false;
}

/**
 * Obtiene las suscripciones precargables desde LifeOS (notas de Presupuesto o, en su defecto,
 * transacciones históricas de la categoría Suscripcion), resolviendo su quincena Q1/Q2.
 */
export function getPreloadableSubscriptions(data, customSubSchedule = {}) {
  const presList = Array.isArray(data?.presupuesto) ? data.presupuesto : [];
  const subRow = presList.find((p) => isSubscriptionBudgetItem(p));
  const txs = normalizeTransactions(data?.transacciones)
    .filter((tx) => !isRegulatorTx(tx) && tx.tipo === 'Gasto' && normalizeText(tx.categoria) === 'suscripcion')
    .sort((a, b) => {
      if (a.fechaTime !== b.fechaTime) return b.fechaTime.localeCompare(a.fechaTime);
      return b.rowIndex - a.rowIndex;
    });

  const parsed = parseSubscriptionsFromNote(subRow?.notas || '');
  if (parsed.length > 0) {
    return parsed.map((sub) => {
      const override = customSubSchedule?.[sub.id];
      if (override === 'Q1' || override === 'Q2') {
        return { ...sub, quincena: override };
      }
      const lastTx = txs.find((tx) => matchesSubscriptionTx(tx, sub));
      if (lastTx) {
        const q = getActiveQuincena(lastTx.fechaBudgetISO).q;
        return { ...sub, quincena: q === 2 ? 'Q2' : 'Q1' };
      }
      return { ...sub, quincena: 'Q1' };
    });
  }

  const seen = new Map();
  for (const tx of txs) {
    const nombre = String(tx.concepto || '').trim();
    const norm = normalizeText(nombre);
    if (!norm || norm === 'suscripcion' || norm === 'suscripciones') continue;
    const id = makeSubId(nombre);
    if (!id || seen.has(id)) continue;
    const override = customSubSchedule?.[id];
    const q = override === 'Q1' || override === 'Q2'
      ? override
      : (getActiveQuincena(tx.fechaBudgetISO).q === 2 ? 'Q2' : 'Q1');
    seen.set(id, {
      id,
      nombre,
      monto: round2(Math.max(0, toNumber(tx.monto))),
      quincena: q
    });
  }
  return Array.from(seen.values()).filter((s) => s.monto > 0);
}

/**
 * Resuelve la quincena asignada ('Q1' o 'Q2') a cada suscripción individual:
 * 1. Override del usuario en customSubSchedule[sub.id]
 * 2. Última transacción histórica en categoría Suscripcion
 * 3. Default 'Q1' si aún no tiene movimientos registrados
 */
export function resolveSubscriptionsSchedule(data, customSubSchedule = {}) {
  const presList = Array.isArray(data?.presupuesto) ? data.presupuesto : [];
  const subRow = presList.find((p) => isSubscriptionBudgetItem(p));

  if (Array.isArray(subRow?.subItems) && (subRow.subItems.length > 0 || subRow.subItemsCleared)) {
    const subscriptions = subRow.subItems
      .filter((s) => s && s.activo !== false)
      .map((s, idx) => {
        const norm = normalizeScenarioSubItem(s, idx);
        return {
          id: norm.id,
          nombre: norm.nombre,
          monto: norm.monto,
          quincena: norm.quincena
        };
      });
    return { subscriptions };
  }

  const parsed = parseSubscriptionsFromNote(subRow?.notas || '');
  if (parsed.length === 0) return { subscriptions: [] };

  const txs = normalizeTransactions(data?.transacciones)
    .filter((tx) => !isRegulatorTx(tx) && tx.tipo === 'Gasto' && normalizeText(tx.categoria) === 'suscripcion')
    .sort((a, b) => {
      if (a.fechaTime !== b.fechaTime) return b.fechaTime.localeCompare(a.fechaTime);
      return b.rowIndex - a.rowIndex;
    });

  const subscriptions = parsed.map((sub) => {
    const override = customSubSchedule?.[sub.id];
    if (override === 'Q1' || override === 'Q2') {
      return { ...sub, quincena: override };
    }
    const lastTx = txs.find((tx) => matchesSubscriptionTx(tx, sub));
    if (lastTx) {
      const q = getActiveQuincena(lastTx.fechaBudgetISO).q;
      return { ...sub, quincena: q === 2 ? 'Q2' : 'Q1' };
    }
    return { ...sub, quincena: 'Q1' };
  });

  return { subscriptions };
}

function resolveLegacyScheduleFromPrefs(legacyId, customSchedule = {}, budgetSchedule = {}) {
  const keys = LEGACY_FIXED_SCHEDULE_KEYS[legacyId] || [];
  for (const k of keys) {
    if (VALID_QUINCENA_MODES.includes(budgetSchedule?.[k])) {
      return budgetSchedule[k];
    }
  }
  if (VALID_QUINCENA_MODES.includes(customSchedule?.[legacyId])) {
    return customSchedule[legacyId];
  }
  return DEFAULT_FIXED_SCHEDULE[legacyId] || 'BOTH';
}

/**
 * Calcula los gastos fijos pendientes para el mes presupuestal y para la quincena seleccionada.
 * Respeta Finanzas!B19 para el pendiente mensual exacto, y aplica schedule (Q1/Q2/BOTH) para Q1.
 * Suscripciones se calcula de forma individual por quincena si existen partidas en la nota.
 * En Q2 todo pendiente mensual restante recae en Q2 para no perder ningún compromiso del mes.
 */
export function computeFixedExpenses(data, qObj, customSchedule = {}, customSubSchedule = {}, budgetSchedule = {}) {
  const reglas = data.reglas || {};
  const txs = normalizeTransactions(data.transacciones);

  const r1 = getQuincenaRange(qObj.year, qObj.month, 1);
  const r2 = getQuincenaRange(qObj.year, qObj.month, 2);
  const monthStart = r1.start;
  const monthEnd = r2.end;

  const buildSubItemsFromSubscriptions = (subscriptions, subPresMes, suscripcionMes, suscripcionQ1, suscripcionQ2) => {
    if (!Array.isArray(subscriptions) || subscriptions.length === 0) return null;

    const subItems = subscriptions.map((sub) => {
      const sumSubInRange = (start, end) => round2(
        txs
          .filter((tx) => tx.fechaBudgetISO >= start && tx.fechaBudgetISO < end && matchesSubscriptionTx(tx, sub))
          .reduce((acc, tx) => acc + tx.monto, 0)
      );
      const pagadoQ1 = sumSubInRange(r1.start, r1.end);
      const pagadoQ2 = sumSubInRange(r2.start, r2.end);
      const pagadoMes = sumSubInRange(monthStart, monthEnd);
      const pagadoEnMes = pagadoMes > 0;
      const pendienteMes = pagadoEnMes ? 0 : sub.monto;
      const pendienteQuincena = qObj.q === 1
        ? (sub.quincena === 'Q1' && !pagadoEnMes ? sub.monto : 0)
        : pendienteMes;

      return {
        id: sub.id,
        nombre: sub.nombre,
        monto: sub.monto,
        quincena: sub.quincena,
        pagadoMes,
        pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
        pendienteMes,
        pendienteQuincena: round2(pendienteQuincena),
        pagado: (qObj.q === 1 ? (sub.quincena === 'Q1' ? pagadoEnMes : true) : pagadoEnMes)
      };
    });

    const subPendQ = round2(subItems.reduce((acc, s) => acc + s.pendienteQuincena, 0));
    const subPendMes = round2(subItems.reduce((acc, s) => acc + s.pendienteMes, 0));
    const totalPres = subPresMes > 0 ? subPresMes : round2(subItems.reduce((acc, s) => acc + s.monto, 0));

    return {
      id: 'suscripcion',
      nombre: 'Suscripciones',
      categoria: 'Suscripcion',
      cadencia: 'PER_ITEM',
      presupuestoMes: totalPres,
      pagadoMes: suscripcionMes,
      pagadoQuincena: qObj.q === 1 ? suscripcionQ1 : suscripcionQ2,
      pendienteMes: subPendMes,
      pendienteQuincena: subPendQ,
      pagado: subPendQ <= 0.01,
      subItems
    };
  };

  const buildSubItemsResult = (subRowNotas, subPresMes, suscripcionMes, suscripcionQ1, suscripcionQ2) => {
    const parsed = parseSubscriptionsFromNote(subRowNotas || '');
    if (parsed.length === 0) return null;

    const subTxs = txs
      .filter((tx) => !isRegulatorTx(tx) && tx.tipo === 'Gasto' && normalizeText(tx.categoria) === 'suscripcion')
      .sort((a, b) => {
        if (a.fechaTime !== b.fechaTime) return b.fechaTime.localeCompare(a.fechaTime);
        return b.rowIndex - a.rowIndex;
      });

    const subscriptions = parsed.map((sub) => {
      const override = customSubSchedule?.[sub.id];
      if (override === 'Q1' || override === 'Q2') {
        return { ...sub, quincena: override };
      }
      const lastTx = subTxs.find((tx) => matchesSubscriptionTx(tx, sub));
      if (lastTx) {
        const q = getActiveQuincena(lastTx.fechaBudgetISO).q;
        return { ...sub, quincena: q === 2 ? 'Q2' : 'Q1' };
      }
      return { ...sub, quincena: 'Q1' };
    });

    return buildSubItemsFromSubscriptions(subscriptions, subPresMes, suscripcionMes, suscripcionQ1, suscripcionQ2);
  };

  if (data.vigenteScenario) {
    const items = [];
    const fixedBudgetItems = (data.presupuesto || []).filter((it) => {
      if (!it || it.activo === false) return false;
      const grp = normalizeText(it.grupo);
      return grp === 'fijos' || grp === 'extra prestamo';
    });

    for (const item of fixedBudgetItems) {
      const catName = item.categoriaTx || item.concepto;
      const legacyId = mapConceptToLegacyFixedId(item);
      const cadencia = normalizeQuincenaMode(item.quincena, resolveConceptQuincena(item));
      const presupuestoMes = Math.max(0, toNumber(item.tope));
      const pagadoQ1 = sumCategoryInRange(txs, r1.start, r1.end, catName);
      const pagadoQ2 = sumCategoryInRange(txs, r2.start, r2.end, catName);
      const pagadoMes = sumCategoryInRange(txs, monthStart, monthEnd, catName);

      if (legacyId === 'renta') {
        const rentaMesPendiente = pagadoQ1 === 0 && pagadoMes === 0 ? presupuestoMes : 0;
        let pendienteQuincena = rentaMesPendiente;
        if (qObj.q === 1) {
          if (cadencia === 'Q2') pendienteQuincena = 0;
          else if (cadencia === 'BOTH') {
            pendienteQuincena = round2(Math.min(rentaMesPendiente, Math.max(0, round2(presupuestoMes / 2) - pagadoQ1)));
          } else pendienteQuincena = rentaMesPendiente;
        }
        items.push({
          id: item.id || 'renta',
          nombre: item.concepto || 'Renta',
          categoria: catName,
          cadencia,
          presupuestoMes,
          pagadoMes,
          pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
          pendienteMes: rentaMesPendiente,
          pendienteQuincena: round2(pendienteQuincena),
          pagado: (qObj.q === 1 ? pendienteQuincena : rentaMesPendiente) <= 0.01
        });
        continue;
      }

      if (legacyId === 'prestamo') {
        if (cadencia === 'BOTH') {
          const unit = round2(presupuestoMes / 2);
          const pendQ1 = pagadoQ1 === 0 ? unit : 0;
          const pendQ2 = pagadoQ2 === 0 ? unit : 0;
          const mesPend = round2(pendQ1 + pendQ2);
          const qPend = qObj.q === 1 ? pendQ1 : pendQ2;
          items.push({
            id: item.id || 'prestamo',
            nombre: item.concepto || 'Préstamo quincenal',
            categoria: catName,
            cadencia: 'BOTH',
            presupuestoMes,
            pagadoMes: round2(pagadoQ1 + pagadoQ2),
            pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
            pendienteMes: mesPend,
            pendienteQuincena: round2(qPend),
            pagado: qPend <= 0.01
          });
        } else {
          const mesPend = round2(Math.max(0, presupuestoMes - pagadoMes));
          const qPend = qObj.q === 1 ? (cadencia === 'Q1' ? mesPend : 0) : mesPend;
          items.push({
            id: item.id || 'prestamo',
            nombre: item.concepto || 'Préstamo',
            categoria: catName,
            cadencia,
            presupuestoMes,
            pagadoMes,
            pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
            pendienteMes: mesPend,
            pendienteQuincena: round2(qPend),
            pagado: qPend <= 0.01
          });
        }
        continue;
      }

      if (legacyId === 'suscripcion') {
        if (Array.isArray(item.subItems) && item.subItems.length > 0) {
          const activeSubs = item.subItems
            .filter((s) => s && s.activo !== false)
            .map((s, idx) => normalizeScenarioSubItem(s, idx));
          if (activeSubs.length > 0) {
            const subRes = buildSubItemsFromSubscriptions(activeSubs, presupuestoMes, pagadoMes, pagadoQ1, pagadoQ2);
            if (subRes) {
              subRes.id = item.id || 'suscripcion';
              subRes.nombre = item.concepto || 'Suscripciones';
              items.push(subRes);
              continue;
            }
          } else {
            items.push({
              id: item.id || 'suscripcion',
              nombre: item.concepto || 'Suscripciones',
              categoria: catName,
              cadencia: 'PER_ITEM',
              presupuestoMes: 0,
              pagadoMes,
              pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
              pendienteMes: 0,
              pendienteQuincena: 0,
              pagado: true,
              subItems: []
            });
            continue;
          }
        }
        if (!Array.isArray(item.subItems) && item.notas) {
          const subRes = buildSubItemsResult(item.notas, presupuestoMes, pagadoMes, pagadoQ1, pagadoQ2);
          if (subRes) {
            subRes.id = item.id || 'suscripcion';
            subRes.nombre = item.concepto || 'Suscripciones';
            items.push(subRes);
            continue;
          }
        }
      }

      const pendienteMes = round2(Math.max(0, presupuestoMes - pagadoMes));
      let pendienteQuincena = 0;
      if (qObj.q === 1) {
        if (cadencia === 'Q1') pendienteQuincena = pendienteMes;
        else if (cadencia === 'BOTH') {
          const metaQ1 = round2(presupuestoMes / 2);
          pendienteQuincena = round2(Math.min(pendienteMes, Math.max(0, metaQ1 - pagadoQ1)));
        }
      } else {
        pendienteQuincena = pendienteMes;
      }

      items.push({
        id: item.id || makeConceptKey(item),
        nombre: item.concepto,
        categoria: catName,
        cadencia,
        presupuestoMes,
        pagadoMes,
        pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
        pendienteMes,
        pendienteQuincena,
        pagado: pendienteQuincena <= 0.01
      });
    }

    const pendienteQuincena = round2(items.reduce((acc, it) => acc + it.pendienteQuincena, 0));
    const pendienteMes = round2(items.reduce((acc, it) => acc + it.pendienteMes, 0));
    const pagadoQuincenaTotal = round2(items.reduce((acc, it) => acc + it.pagadoQuincena, 0));
    const itemsPendientes = items.filter((it) => it.pendienteQuincena > 0.01).length;

    return {
      pendienteQuincena,
      pendienteMes,
      pagadoQuincenaTotal,
      itemsPendientes,
      items
    };
  }

  const schedule = {
    renta: resolveLegacyScheduleFromPrefs('renta', customSchedule, budgetSchedule),
    prestamo: resolveLegacyScheduleFromPrefs('prestamo', customSchedule, budgetSchedule),
    gasolina: resolveLegacyScheduleFromPrefs('gasolina', customSchedule, budgetSchedule),
    suscripcion: resolveLegacyScheduleFromPrefs('suscripcion', customSchedule, budgetSchedule),
    extraPrestamo: resolveLegacyScheduleFromPrefs('extraPrestamo', customSchedule, budgetSchedule),
    gym: resolveLegacyScheduleFromPrefs('gym', customSchedule, budgetSchedule),
    telefonia: resolveLegacyScheduleFromPrefs('telefonia', customSchedule, budgetSchedule)
  };

  const rentaQ1Pagada = sumCategoryInRange(txs, r1.start, r1.end, 'Renta');
  const rentaMesPagada = sumCategoryInRange(txs, monthStart, monthEnd, 'Renta');
  const prestamoQ1Pagado = sumCategoryInRange(txs, r1.start, r1.end, 'Prestamo');
  const prestamoQ2Pagado = sumCategoryInRange(txs, r2.start, r2.end, 'Prestamo');
  const gasolinaMes = sumCategoryInRange(txs, monthStart, monthEnd, 'Gasolina');
  const gymMes = sumCategoryInRange(txs, monthStart, monthEnd, 'Gym');
  const telefoniaMes = sumCategoryInRange(txs, monthStart, monthEnd, 'Telefonia');
  const suscripcionMes = sumCategoryInRange(txs, monthStart, monthEnd, 'Suscripcion');
  const extraPrestamoMes = sumCategoryInRange(txs, monthStart, monthEnd, 'Extra préstamo');

  const gasolinaQ1 = sumCategoryInRange(txs, r1.start, r1.end, 'Gasolina');
  const gymQ1 = sumCategoryInRange(txs, r1.start, r1.end, 'Gym');
  const telefoniaQ1 = sumCategoryInRange(txs, r1.start, r1.end, 'Telefonia');
  const suscripcionQ1 = sumCategoryInRange(txs, r1.start, r1.end, 'Suscripcion');
  const extraPrestamoQ1 = sumCategoryInRange(txs, r1.start, r1.end, 'Extra préstamo');

  const items = [];

  // 1. Renta (por defecto Q1 en LifeOS)
  const rentaPresupuesto = toNumber(reglas.rentaQ1);
  const rentaMesPendiente = rentaQ1Pagada === 0 && rentaMesPagada === 0 ? rentaPresupuesto : 0;
  let rentaQuincenaPendiente = rentaMesPendiente;
  if (qObj.q === 1) {
    if (schedule.renta === 'Q2') rentaQuincenaPendiente = 0;
    else if (schedule.renta === 'BOTH') {
      rentaQuincenaPendiente = round2(Math.min(rentaMesPendiente, Math.max(0, round2(rentaPresupuesto / 2) - rentaQ1Pagada)));
    } else rentaQuincenaPendiente = rentaMesPendiente;
  }

  items.push({
    id: 'renta',
    nombre: 'Renta',
    categoria: 'Renta',
    cadencia: schedule.renta,
    presupuestoMes: rentaPresupuesto,
    pagadoMes: rentaMesPagada,
    pagadoQuincena: qObj.q === 1 ? rentaQ1Pagada : sumCategoryInRange(txs, r2.start, r2.end, 'Renta'),
    pendienteMes: rentaMesPendiente,
    pendienteQuincena: round2(rentaQuincenaPendiente),
    pagado: (qObj.q === 1 ? rentaQuincenaPendiente : rentaMesPendiente) <= 0.01
  });

  // 2. Préstamo (por defecto dos pagos quincenales iguales, adaptable a Q1/Q2)
  const prestamoUnit = toNumber(reglas.prestamoQuincena);
  const prestamoTotalMes = round2(prestamoUnit * 2);
  if (schedule.prestamo === 'BOTH') {
    const prestamoPendQ1 = prestamoQ1Pagado === 0 ? prestamoUnit : 0;
    const prestamoPendQ2 = prestamoQ2Pagado === 0 ? prestamoUnit : 0;
    const prestamoMesPendiente = round2(prestamoPendQ1 + prestamoPendQ2);
    const prestamoQuincenaPendiente = qObj.q === 1 ? prestamoPendQ1 : prestamoPendQ2;

    items.push({
      id: 'prestamo',
      nombre: 'Préstamo quincenal',
      categoria: 'Prestamo',
      cadencia: 'BOTH',
      presupuestoMes: prestamoTotalMes,
      pagadoMes: round2(prestamoQ1Pagado + prestamoQ2Pagado),
      pagadoQuincena: qObj.q === 1 ? prestamoQ1Pagado : prestamoQ2Pagado,
      pendienteMes: prestamoMesPendiente,
      pendienteQuincena: round2(prestamoQuincenaPendiente),
      pagado: prestamoQuincenaPendiente <= 0.01
    });
  } else {
    const pagadoMesPrestamo = round2(prestamoQ1Pagado + prestamoQ2Pagado);
    const prestamoMesPendiente = round2(Math.max(0, prestamoTotalMes - pagadoMesPrestamo));
    const prestamoQuincenaPendiente = qObj.q === 1
      ? (schedule.prestamo === 'Q1' ? prestamoMesPendiente : 0)
      : prestamoMesPendiente;

    items.push({
      id: 'prestamo',
      nombre: 'Préstamo quincenal',
      categoria: 'Prestamo',
      cadencia: schedule.prestamo,
      presupuestoMes: prestamoTotalMes,
      pagadoMes: pagadoMesPrestamo,
      pagadoQuincena: qObj.q === 1 ? prestamoQ1Pagado : prestamoQ2Pagado,
      pendienteMes: prestamoMesPendiente,
      pendienteQuincena: round2(prestamoQuincenaPendiente),
      pagado: prestamoQuincenaPendiente <= 0.01
    });
  }

  // Helper para fijos mensuales (Gasolina, Gym, Telefonía, Suscripciones, Extra préstamo)
  const addMonthlyFixed = ({ id, nombre, categoria, reglaVal, pagadoMes, pagadoQ1, pagadoQ2 }) => {
    const presupuestoMes = toNumber(reglaVal);
    const pendienteMes = round2(Math.max(0, presupuestoMes - pagadoMes));
    const cadencia = schedule[id] || 'BOTH';

    let pendienteQuincena = 0;
    if (qObj.q === 1) {
      if (cadencia === 'Q1') {
        pendienteQuincena = pendienteMes;
      } else if (cadencia === 'BOTH') {
        const metaQ1 = round2(presupuestoMes / 2);
        pendienteQuincena = round2(Math.min(pendienteMes, Math.max(0, metaQ1 - pagadoQ1)));
      } else {
        pendienteQuincena = 0;
      }
    } else {
      // En Q2 todo lo restante del presupuesto mensual es exigible en Q2
      pendienteQuincena = pendienteMes;
    }

    items.push({
      id,
      nombre,
      categoria,
      cadencia,
      presupuestoMes,
      pagadoMes,
      pagadoQuincena: qObj.q === 1 ? pagadoQ1 : pagadoQ2,
      pendienteMes,
      pendienteQuincena,
      pagado: pendienteQuincena <= 0.01
    });
  };

  addMonthlyFixed({
    id: 'gasolina',
    nombre: 'Gasolina',
    categoria: 'Gasolina',
    reglaVal: reglas.gasolina,
    pagadoMes: gasolinaMes,
    pagadoQ1: gasolinaQ1,
    pagadoQ2: sumCategoryInRange(txs, r2.start, r2.end, 'Gasolina')
  });

  const presList = Array.isArray(data?.presupuesto) ? data.presupuesto : [];
  const subRow = presList.find(
    (p) => normalizeText(p?.categoriaTx) === 'suscripcion' || normalizeText(p?.concepto).startsWith('suscrip')
  );
  const suscripcionQ2 = sumCategoryInRange(txs, r2.start, r2.end, 'Suscripcion');
  const subItemResult = buildSubItemsResult(
    subRow?.notas || '',
    toNumber(reglas.suscripcion),
    suscripcionMes,
    suscripcionQ1,
    suscripcionQ2
  );

  if (subItemResult) {
    items.push(subItemResult);
  } else {
    addMonthlyFixed({
      id: 'suscripcion',
      nombre: 'Suscripciones',
      categoria: 'Suscripcion',
      reglaVal: reglas.suscripcion,
      pagadoMes: suscripcionMes,
      pagadoQ1: suscripcionQ1,
      pagadoQ2: suscripcionQ2
    });
  }

  addMonthlyFixed({
    id: 'gym',
    nombre: 'Gym',
    categoria: 'Gym',
    reglaVal: reglas.gym,
    pagadoMes: gymMes,
    pagadoQ1: gymQ1,
    pagadoQ2: sumCategoryInRange(txs, r2.start, r2.end, 'Gym')
  });

  addMonthlyFixed({
    id: 'telefonia',
    nombre: 'Telefonía',
    categoria: 'Telefonia',
    reglaVal: reglas.telefonia,
    pagadoMes: telefoniaMes,
    pagadoQ1: telefoniaQ1,
    pagadoQ2: sumCategoryInRange(txs, r2.start, r2.end, 'Telefonia')
  });

  addMonthlyFixed({
    id: 'extraPrestamo',
    nombre: 'Extra al préstamo',
    categoria: 'Extra préstamo',
    reglaVal: reglas.extraPrestamo,
    pagadoMes: extraPrestamoMes,
    pagadoQ1: extraPrestamoQ1,
    pagadoQ2: sumCategoryInRange(txs, r2.start, r2.end, 'Extra préstamo')
  });

  const pendienteQuincena = round2(items.reduce((acc, it) => acc + it.pendienteQuincena, 0));
  const pendienteMes = round2(items.reduce((acc, it) => acc + it.pendienteMes, 0));
  const pagadoQuincenaTotal = round2(items.reduce((acc, it) => acc + it.pagadoQuincena, 0));
  const itemsPendientes = items.filter((it) => it.pendienteQuincena > 0.01).length;

  return {
    pendienteQuincena,
    pendienteMes,
    pagadoQuincenaTotal,
    itemsPendientes,
    items
  };
}

/**
 * Calcula el progreso del presupuesto mensual del mes seleccionado (por categoría),
 * incluyendo también el prorrateo/asignación por quincena (Qna 1 / Qna 2 / Ambas).
 */
export function computeMonthlyBudgetProgress(data, qObj, options = {}) {
  const txs = normalizeTransactions(data.transacciones);
  const budgetItems = (data.presupuesto || []).filter((item) => item && item.concepto && item.activo !== false);
  const isVigente = Boolean(data.vigenteScenario);

  const r1 = getQuincenaRange(qObj.year, qObj.month, 1);
  const r2 = getQuincenaRange(qObj.year, qObj.month, 2);
  const activeRange = qObj.q === 1 ? r1 : r2;

  const spendEffectiveMonthByCat = {};
  const spendQuincenaByCat = {};
  for (const tx of txs) {
    if (isRegulatorTx(tx) || tx.tipo !== 'Gasto') continue;
    const key = (tx.categoria || 'Otro').trim().toLowerCase();
    if (tx.fechaBudgetISO >= r1.start && tx.fechaBudgetISO < r2.end) {
      spendEffectiveMonthByCat[key] = round2((spendEffectiveMonthByCat[key] || 0) + tx.monto);
    }
    if (tx.fechaBudgetISO >= activeRange.start && tx.fechaBudgetISO < activeRange.end) {
      spendQuincenaByCat[key] = round2((spendQuincenaByCat[key] || 0) + tx.monto);
    }
  }

  let totalTopeQ1 = 0;
  let totalTopeQ2 = 0;

  const rows = budgetItems.map((item) => {
    const catKey = (item.categoriaTx || item.concepto || '').trim().toLowerCase();
    let itemTotals = computeBudgetItemTotals(item, options.budgetSchedule, options.fixedSchedule);
    const tope = Array.isArray(item.subItems) ? itemTotals.total : toNumber(item.tope);
    let quincena = resolveConceptQuincena(item, options.budgetSchedule, options.fixedSchedule);

    let subItems;
    if (isSubscriptionBudgetItem(item)) {
      const subsSource = Array.isArray(item.subItems)
        ? item.subItems
            .filter((s) => s && s.activo !== false)
            .map((s, idx) => normalizeScenarioSubItem(s, idx))
        : resolveSubscriptionsSchedule(
            { presupuesto: [item], transacciones: data.transacciones },
            options.subscriptionSchedule || {}
          ).subscriptions;

      if (subsSource.length > 0) {
        subItems = subsSource.map((sub) => {
          const sumSub = (start, end) => round2(
            txs
              .filter((tx) => tx.fechaBudgetISO >= start && tx.fechaBudgetISO < end && matchesSubscriptionTx(tx, sub))
              .reduce((acc, tx) => acc + tx.monto, 0)
          );
          const gastoMes = sumSub(r1.start, r2.end);
          const gastoQuincena = sumSub(activeRange.start, activeRange.end);
          const topeMes = round2(sub.monto);
          const topeQuincenaSub = ((qObj.q === 1 && sub.quincena !== 'Q2') || (qObj.q === 2 && sub.quincena === 'Q2'))
            ? topeMes
            : 0;
          return {
            id: sub.id,
            nombre: sub.nombre,
            monto: topeMes,
            quincena: sub.quincena === 'Q2' ? 'Q2' : 'Q1',
            topeMes,
            gastoMes,
            disponibleMes: round2(topeMes - gastoMes),
            topeQuincena: topeQuincenaSub,
            gastoQuincena,
            disponibleQuincena: round2(topeQuincenaSub - gastoQuincena),
            pagadoEnMes: gastoMes > 0
          };
        });

        const hasQ1 = subItems.some((s) => s.quincena !== 'Q2');
        const hasQ2 = subItems.some((s) => s.quincena === 'Q2');
        quincena = hasQ1 && hasQ2 ? 'PER_ITEM' : (hasQ2 ? 'Q2' : 'Q1');

        if (!Array.isArray(item.subItems)) {
          const subQ1 = round2(subItems.filter((s) => s.quincena !== 'Q2').reduce((a, s) => a + s.topeMes, 0));
          const subQ2 = round2(subItems.filter((s) => s.quincena === 'Q2').reduce((a, s) => a + s.topeMes, 0));
          itemTotals = { total: round2(subQ1 + subQ2), q1: subQ1, q2: subQ2 };
        }
      }
    }

    totalTopeQ1 += itemTotals.q1;
    totalTopeQ2 += itemTotals.q2;

    const gastoReal = !isVigente && typeof item.gastoReal === 'number' && !Number.isNaN(item.gastoReal)
      ? item.gastoReal
      : (spendEffectiveMonthByCat[catKey] || 0);
    const gastoCalc = spendEffectiveMonthByCat[catKey] ?? gastoReal;
    const pct = tope > 0 ? gastoCalc / tope : (gastoCalc > 0 ? 1.01 : 0);
    let estado = 'En rango';
    if (pct > 1) estado = 'Excedido';
    else if (pct >= 0.85) estado = 'Alerta';

    const topeQuincena = qObj.q === 1 ? itemTotals.q1 : itemTotals.q2;
    const gastoQuincena = spendQuincenaByCat[catKey] || 0;
    const disponibleQuincena = round2(topeQuincena - gastoQuincena);
    const pctQuincena = topeQuincena > 0 ? gastoQuincena / topeQuincena : (gastoQuincena > 0 ? 1.01 : 0);

    let estadoQuincena = 'En rango';
    if (topeQuincena <= 0 && gastoQuincena <= 0) estadoQuincena = 'Otra quincena';
    else if (pctQuincena > 1) estadoQuincena = 'Excedido';
    else if (pctQuincena >= 0.85) estadoQuincena = 'Alerta';

    const rowOut = {
      id: item.id || makeConceptKey(item),
      grupo: item.grupo || 'Otros',
      concepto: item.concepto,
      categoriaTx: item.categoriaTx || item.concepto,
      quincena,
      tope,
      gastoReal: round2(gastoCalc),
      disponible: round2(tope - gastoCalc),
      pct,
      estado,
      topeQuincena: round2(topeQuincena),
      gastoQuincena: round2(gastoQuincena),
      disponibleQuincena,
      pctQuincena,
      estadoQuincena
    };
    if (subItems) rowOut.subItems = subItems;
    return rowOut;
  });

  const excedidas = rows.filter((r) => r.estado === 'Excedido');
  const alertas = rows.filter((r) => r.estado === 'Alerta');
  const excedidasQuincena = rows.filter((r) => r.estadoQuincena === 'Excedido');
  const alertasQuincena = rows.filter((r) => r.estadoQuincena === 'Alerta');

  const totalTopeMes = round2(rows.reduce((acc, r) => acc + r.tope, 0));
  const totalGastoMes = round2(rows.reduce((acc, r) => acc + r.gastoReal, 0));
  const totalTopeQuincena = round2(rows.reduce((acc, r) => acc + r.topeQuincena, 0));
  const totalGastoQuincena = round2(rows.reduce((acc, r) => acc + r.gastoQuincena, 0));

  return {
    rows,
    excedidas,
    alertas,
    excedidasQuincena,
    alertasQuincena,
    totalTopeMes,
    totalGastoMes,
    totalTopeQ1: round2(totalTopeQ1),
    totalTopeQ2: round2(totalTopeQ2),
    totalTopeQuincena,
    totalGastoQuincena
  };
}

/**
 * Adapta una copia virtual de los datos de LifeOS al escenario vigente seleccionado,
 * sin mutar el payload original sincronizado desde Drive.
 */
export function applyVigenteScenario(baseData, vigenteScenario) {
  if (!vigenteScenario) return baseData;
  const base = baseData || { reglas: {}, tarjetas: [], presupuesto: [], transacciones: [] };
  const scen = normalizeScenario(vigenteScenario, base);
  if (!scen) return base;

  const evalRes = evaluateScenario(scen);
  const activeItems = scen.presupuesto.filter((item) => item && item.activo !== false);

  const presupuestoEfectivo = activeItems.map((item) => {
    const hasSubItems = Array.isArray(item.subItems);
    const subItems = hasSubItems
      ? item.subItems.filter((s) => s && s.activo !== false).map((s, idx) => normalizeScenarioSubItem(s, idx))
      : undefined;
    const totals = computeBudgetItemTotals(item);
    const out = {
      id: item.id,
      grupo: item.grupo || 'Otros',
      concepto: item.concepto,
      categoriaTx: item.categoriaTx || item.concepto,
      tope: totals.total,
      quincena: normalizeQuincenaMode(item.quincena, resolveConceptQuincena(item)),
      notas: hasSubItems ? formatSubscriptionsNote(subItems) : (item.notas || '')
    };
    if (hasSubItems) out.subItems = subItems;
    return out;
  });

  const sumByLegacy = (legacyKey) => round2(
    presupuestoEfectivo
      .filter((it) => mapConceptToLegacyFixedId(it) === legacyKey)
      .reduce((acc, it) => acc + it.tope, 0)
  );

  const prestamoTotal = sumByLegacy('prestamo');
  const reglasBase = base.reglas || {};
  const reglasEfectivas = {
    ...reglasBase,
    topeMensual: evalRes.presupuestoTotal,
    nominaEstimada: evalRes.nominaQuincenal,
    ingresosExtraQuincena: round2(evalRes.extrasTotal / evalRes.numQuincenas),
    rentaQ1: sumByLegacy('renta'),
    prestamoQuincena: round2(prestamoTotal / 2),
    gasolina: sumByLegacy('gasolina'),
    gym: sumByLegacy('gym'),
    telefonia: sumByLegacy('telefonia'),
    suscripcion: sumByLegacy('suscripcion'),
    extraPrestamo: sumByLegacy('extraPrestamo')
  };

  return {
    ...base,
    reglas: reglasEfectivas,
    presupuesto: presupuestoEfectivo,
    vigenteScenario: scen,
    vigenteEvaluation: evalRes
  };
}

/**
 * Calcula todo el estado del dashboard en un único paso.
 */
export function computeDashboardState(data, selectedQuincena, options = {}) {
  const todayISO = options.todayISO || getMexicoTodayISO();
  const qObj = selectedQuincena || getActiveQuincena(todayISO);
  const effectiveData = options.vigenteScenario
    ? applyVigenteScenario(data, options.vigenteScenario)
    : data;

  const fixedSchedule = options.fixedSchedule || {};
  const budgetSchedule = options.budgetSchedule || {};
  const subscriptionSchedule = options.subscriptionSchedule || {};

  const tdc = computeTdcSummary(effectiveData, qObj, { fixedSchedule, budgetSchedule });
  const quincena = computeQuincenaSummary(effectiveData, qObj, todayISO, {
    fixedSchedule,
    budgetSchedule,
    subscriptionSchedule
  });
  const fijos = computeFixedExpenses(
    effectiveData,
    qObj,
    fixedSchedule,
    subscriptionSchedule,
    budgetSchedule
  );
  const presupuesto = computeMonthlyBudgetProgress(effectiveData, qObj, {
    fixedSchedule,
    budgetSchedule,
    subscriptionSchedule
  });

  return {
    quincenaInfo: formatQuincenaLabel(qObj),
    selectedQuincena: qObj,
    vigenteScenario: effectiveData?.vigenteScenario
      ? {
          id: effectiveData.vigenteScenario.id,
          nombre: effectiveData.vigenteScenario.nombre,
          evaluacion: effectiveData.vigenteEvaluation
        }
      : null,
    tdc,
    quincena,
    fijos,
    presupuesto
  };
}

/**
 * Evalúa un escenario hipotético completo:
 * - nominaQuincenal * numeroQuincenas (2 o 3)
 * - ingresosExtra (lista editable con toggle activo)
 * - itemsPresupuesto (lista editable: agregar, editar, quitar, toggle activo, quincena Q1/Q2/BOTH)
 * - ahorros (toggle maestro + metas editables en monto fijo MXN o % del excedente/ingreso)
 * Devuelve presupuesto total, ahorro total, ingresos totales, balance libre/déficit y desglose Q1/Q2.
 */
export function evaluateScenario(scenario, liveMonthlyBudgetTotal = 0) {
  const nominaQuincenal = Math.max(0, toNumber(scenario.nominaQuincenal));
  const numQuincenas = Number(scenario.quincenasMes) === 3 ? 3 : 2;
  const nominaTotal = round2(nominaQuincenal * numQuincenas);

  const extrasList = Array.isArray(scenario.ingresosExtra) ? scenario.ingresosExtra : [];
  const extrasTotal = round2(
    extrasList.reduce((acc, item) => (item.activo !== false ? acc + Math.max(0, toNumber(item.monto)) : acc), 0)
  );
  const ingresosTotales = round2(nominaTotal + extrasTotal);

  const budgetItems = Array.isArray(scenario.presupuesto) ? scenario.presupuesto : [];
  const presupuestoPorGrupo = {};
  let presupuestoTotal = 0;
  let q1Presupuesto = 0;
  let q2Presupuesto = 0;

  for (const item of budgetItems) {
    if (item.activo === false) continue;
    const totals = computeBudgetItemTotals(item);
    const grupo = (item.grupo || 'Otros').trim() || 'Otros';

    presupuestoTotal += totals.total;
    presupuestoPorGrupo[grupo] = round2((presupuestoPorGrupo[grupo] || 0) + totals.total);
    q1Presupuesto += totals.q1;
    q2Presupuesto += totals.q2;
  }
  presupuestoTotal = round2(presupuestoTotal);
  q1Presupuesto = round2(q1Presupuesto);
  q2Presupuesto = round2(q2Presupuesto);

  const excedenteAntesAhorro = round2(ingresosTotales - presupuestoTotal);

  const savingsEnabled = scenario.ahorrosActivos !== false;
  const savingsItems = Array.isArray(scenario.ahorros) ? scenario.ahorros : [];
  const ahorrosDetalle = savingsItems.map((s) => {
    const val = Math.max(0, toNumber(s.valor));
    let montoCalculado = 0;
    if (savingsEnabled && s.activo !== false) {
      if (s.modo === 'percent_surplus') {
        montoCalculado = round2(Math.max(0, excedenteAntesAhorro) * (val / 100));
      } else if (s.modo === 'percent_income') {
        montoCalculado = round2(ingresosTotales * (val / 100));
      } else {
        montoCalculado = round2(val);
      }
    }
    return {
      ...s,
      montoCalculado
    };
  });

  const ahorroTotal = round2(ahorrosDetalle.reduce((acc, s) => acc + s.montoCalculado, 0));
  const totalComprometido = round2(presupuestoTotal + ahorroTotal);
  const balanceLibre = round2(ingresosTotales - totalComprometido);

  let estado = 'healthy';
  if (balanceLibre < -0.01) estado = 'deficit';
  else if (ingresosTotales > 0 && balanceLibre / ingresosTotales < 0.05) estado = 'tight';

  const divisorQuincenal = numQuincenas;
  const qIngresos = round2(nominaQuincenal + extrasTotal / divisorQuincenal);
  const qAhorro = round2(ahorroTotal / divisorQuincenal);

  return {
    nominaQuincenal,
    numQuincenas,
    nominaTotal,
    extrasTotal,
    ingresosTotales,
    presupuestoTotal,
    presupuestoPorGrupo,
    excedenteAntesAhorro,
    savingsEnabled,
    ahorroTotal,
    ahorrosDetalle,
    totalComprometido,
    balanceLibre,
    estado,
    porQuincena: {
      ingresos: round2(ingresosTotales / divisorQuincenal),
      presupuesto: round2(presupuestoTotal / divisorQuincenal),
      ahorro: round2(ahorroTotal / divisorQuincenal),
      libre: round2(balanceLibre / divisorQuincenal)
    },
    desgloseQuincenas: {
      q1: {
        ingresos: qIngresos,
        presupuesto: q1Presupuesto,
        ahorro: qAhorro,
        libre: round2(qIngresos - q1Presupuesto - qAhorro)
      },
      q2: {
        ingresos: qIngresos,
        presupuesto: q2Presupuesto,
        ahorro: qAhorro,
        libre: round2(qIngresos - q2Presupuesto - qAhorro)
      }
    },
    deltaVsLifeOS: liveMonthlyBudgetTotal > 0 ? round2(presupuestoTotal - liveMonthlyBudgetTotal) : 0
  };
}

/**
 * Construye un escenario inicial clonado desde el presupuesto real de LifeOS.
 */
export function buildScenarioFromLifeOS(data, name = 'Mi Presupuesto Actual', prefs = {}) {
  const reglas = data?.reglas || {};
  const basePresupuesto = Array.isArray(data?.presupuesto) && data.presupuesto.length > 0
    ? data.presupuesto
    : [];

  const resolvedSubs = getPreloadableSubscriptions(data, prefs?.subscriptionSchedule || {});
  const presupuesto = basePresupuesto.map((item, idx) => {
    const isSub = isSubscriptionBudgetItem(item);
    const subItems = isSub && resolvedSubs.length > 0
      ? resolvedSubs.map((s, sIdx) => normalizeScenarioSubItem({ ...s, activo: true }, sIdx))
      : undefined;
    const monto = subItems && subItems.length > 0
      ? round2(subItems.reduce((acc, s) => acc + s.monto, 0))
      : toNumber(item.tope);
    const out = {
      id: `item_${idx}_${Date.now()}`,
      grupo: item.grupo || 'Otros',
      concepto: item.concepto || 'Concepto',
      categoriaTx: item.categoriaTx || item.concepto || 'Concepto',
      monto,
      quincena: resolveConceptQuincena(item, prefs.budgetSchedule, prefs.fixedSchedule),
      activo: true,
      notas: item.notas || ''
    };
    if (subItems) out.subItems = subItems;
    return out;
  });

  return {
    id: `scen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nombre: name,
    nominaQuincenal: toNumber(reglas.nominaEstimada) || 10000,
    quincenasMes: 2,
    ingresosExtra: [],
    presupuesto,
    ahorrosActivos: true,
    ahorros: [
      {
        id: `sav_${Date.now()}`,
        nombre: 'Fondo de ahorro',
        modo: 'percent_surplus',
        valor: 50,
        activo: true
      }
    ]
  };
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatMXN(value, opts = {}) {
  const num = toNumber(value);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: opts.decimals ?? 2,
    maximumFractionDigits: opts.decimals ?? 2
  }).format(abs);
  if (num < -0.005) return `-${formatted}`;
  if (opts.showPlus && num > 0.005) return `+${formatted}`;
  return formatted;
}
