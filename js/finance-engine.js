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
export function computeTdcSummary(data, activeQuincena) {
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
  const efectivoAdicional = toNumber(reglas.efectivoAdicional);
  const liquidezProxima = round2(nominaEstimada + efectivoAdicional);

  const range = activeQuincena
    ? getQuincenaRange(activeQuincena.year, activeQuincena.month, activeQuincena.q)
    : null;
  const nextPaydayIsQ2End = range ? range.payday === range.q2End : false;
  const obligacionesAlCobrar = round2(
    toNumber(reglas.prestamoQuincena) + (nextPaydayIsQ2End ? toNumber(reglas.rentaQ1) : 0)
  );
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
export function computeQuincenaSummary(data, qObj, todayISO = getMexicoTodayISO()) {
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
  const topeQuincenalReferencia = round2(toNumber(reglas.topeMensual) / 2);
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
 * Resuelve la quincena asignada ('Q1' o 'Q2') a cada suscripción individual:
 * 1. Override del usuario en customSubSchedule[sub.id]
 * 2. Última transacción histórica en categoría Suscripcion
 * 3. Default 'Q1' si aún no tiene movimientos registrados
 */
export function resolveSubscriptionsSchedule(data, customSubSchedule = {}) {
  const presList = Array.isArray(data?.presupuesto) ? data.presupuesto : [];
  const subRow = presList.find(
    (p) => normalizeText(p?.categoriaTx) === 'suscripcion' || normalizeText(p?.concepto).startsWith('suscrip')
  );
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

/**
 * Calcula los gastos fijos pendientes para el mes presupuestal y para la quincena seleccionada.
 * Respeta Finanzas!B19 para el pendiente mensual exacto, y aplica schedule (Q1/Q2/BOTH) para Q1.
 * Suscripciones se calcula de forma individual por quincena si existen partidas en la nota.
 * En Q2 todo pendiente mensual restante recae en Q2 para no perder ningún compromiso del mes.
 */
export function computeFixedExpenses(data, qObj, customSchedule = {}, customSubSchedule = {}) {
  const reglas = data.reglas || {};
  const schedule = { ...DEFAULT_FIXED_SCHEDULE, ...customSchedule };
  const txs = normalizeTransactions(data.transacciones);

  const r1 = getQuincenaRange(qObj.year, qObj.month, 1);
  const r2 = getQuincenaRange(qObj.year, qObj.month, 2);
  const monthStart = r1.start;
  const monthEnd = r2.end;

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

  // 1. Renta (se espera en Q1 por regla LifeOS)
  const rentaPresupuesto = toNumber(reglas.rentaQ1);
  const rentaMesPendiente = rentaQ1Pagada === 0 && rentaMesPagada === 0 ? rentaPresupuesto : 0;
  const rentaQuincenaPendiente =
    qObj.q === 1
      ? (schedule.renta === 'Q2' ? 0 : rentaMesPendiente)
      : (schedule.renta === 'Q2' ? rentaMesPendiente : (rentaMesPagada === 0 && rentaQ1Pagada === 0 ? rentaPresupuesto : 0));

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

  // 2. Préstamo (dos pagos quincenales iguales)
  const prestamoUnit = toNumber(reglas.prestamoQuincena);
  const prestamoPendQ1 = prestamoQ1Pagado === 0 ? prestamoUnit : 0;
  const prestamoPendQ2 = prestamoQ2Pagado === 0 ? prestamoUnit : 0;
  const prestamoMesPendiente = round2(prestamoPendQ1 + prestamoPendQ2);
  const prestamoQuincenaPendiente = qObj.q === 1 ? prestamoPendQ1 : prestamoPendQ2;

  items.push({
    id: 'prestamo',
    nombre: 'Préstamo quincenal',
    categoria: 'Prestamo',
    cadencia: 'BOTH',
    presupuestoMes: round2(prestamoUnit * 2),
    pagadoMes: round2(prestamoQ1Pagado + prestamoQ2Pagado),
    pagadoQuincena: qObj.q === 1 ? prestamoQ1Pagado : prestamoQ2Pagado,
    pendienteMes: prestamoMesPendiente,
    pendienteQuincena: round2(prestamoQuincenaPendiente),
    pagado: prestamoQuincenaPendiente <= 0.01
  });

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

  const { subscriptions } = resolveSubscriptionsSchedule(data, customSubSchedule);
  if (subscriptions.length > 0) {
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
    const subPresMes = toNumber(reglas.suscripcion) || round2(subItems.reduce((acc, s) => acc + s.monto, 0));

    items.push({
      id: 'suscripcion',
      nombre: 'Suscripciones',
      categoria: 'Suscripcion',
      cadencia: 'PER_ITEM',
      presupuestoMes: subPresMes,
      pagadoMes: suscripcionMes,
      pagadoQuincena: qObj.q === 1 ? suscripcionQ1 : sumCategoryInRange(txs, r2.start, r2.end, 'Suscripcion'),
      pendienteMes: subPendMes,
      pendienteQuincena: subPendQ,
      pagado: subPendQ <= 0.01,
      subItems
    });
  } else {
    addMonthlyFixed({
      id: 'suscripcion',
      nombre: 'Suscripciones',
      categoria: 'Suscripcion',
      reglaVal: reglas.suscripcion,
      pagadoMes: suscripcionMes,
      pagadoQ1: suscripcionQ1,
      pagadoQ2: sumCategoryInRange(txs, r2.start, r2.end, 'Suscripcion')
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
 * Calcula el progreso del presupuesto mensual del mes seleccionado (por categoría).
 */
export function computeMonthlyBudgetProgress(data, qObj) {
  const txs = normalizeTransactions(data.transacciones);
  const budgetItems = (data.presupuesto || []).filter((item) => item && item.concepto);

  const r1 = getQuincenaRange(qObj.year, qObj.month, 1);
  const r2 = getQuincenaRange(qObj.year, qObj.month, 2);

  // Sumar por categoría en el mes calendario del presupuesto (como Presupuesto usa columnas MES/AÑO)
  // y también en el rango quincenal efectivo [r1.start, r2.end).
  const spendEffectiveMonthByCat = {};
  for (const tx of txs) {
    if (isRegulatorTx(tx) || tx.tipo !== 'Gasto') continue;
    if (tx.fechaBudgetISO >= r1.start && tx.fechaBudgetISO < r2.end) {
      const key = (tx.categoria || 'Otro').trim().toLowerCase();
      spendEffectiveMonthByCat[key] = round2((spendEffectiveMonthByCat[key] || 0) + tx.monto);
    }
  }

  const rows = budgetItems.map((item) => {
    const catKey = (item.categoriaTx || item.concepto || '').trim().toLowerCase();
    const tope = toNumber(item.tope);
    const gastoReal = typeof item.gastoReal === 'number' && !Number.isNaN(item.gastoReal)
      ? item.gastoReal
      : (spendEffectiveMonthByCat[catKey] || 0);
    // Si tenemos transacciones cargadas para el periodo efectivo, calculamos sobre efectivo si difiere solo cuando no viene de la hoja
    const gastoCalc = spendEffectiveMonthByCat[catKey] ?? gastoReal;
    const pct = tope > 0 ? gastoCalc / tope : 0;
    let estado = 'En rango';
    if (pct > 1) estado = 'Excedido';
    else if (pct >= 0.85) estado = 'Alerta';

    return {
      grupo: item.grupo || 'Otros',
      concepto: item.concepto,
      categoriaTx: item.categoriaTx || item.concepto,
      tope,
      gastoReal: round2(gastoCalc),
      disponible: round2(tope - gastoCalc),
      pct,
      estado
    };
  });

  const excedidas = rows.filter((r) => r.estado === 'Excedido');
  const alertas = rows.filter((r) => r.estado === 'Alerta');

  return {
    rows,
    excedidas,
    alertas
  };
}

/**
 * Calcula todo el estado del dashboard en un único paso.
 */
export function computeDashboardState(data, selectedQuincena, options = {}) {
  const todayISO = options.todayISO || getMexicoTodayISO();
  const qObj = selectedQuincena || getActiveQuincena(todayISO);

  const tdc = computeTdcSummary(data, qObj);
  const quincena = computeQuincenaSummary(data, qObj, todayISO);
  const fijos = computeFixedExpenses(
    data,
    qObj,
    options.fixedSchedule || {},
    options.subscriptionSchedule || {}
  );
  const presupuesto = computeMonthlyBudgetProgress(data, qObj);

  return {
    quincenaInfo: formatQuincenaLabel(qObj),
    selectedQuincena: qObj,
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
 * - itemsPresupuesto (lista editable: agregar, editar, quitar, toggle activo)
 * - ahorros (toggle maestro + metas editables en monto fijo MXN o % del excedente/ingreso)
 * Devuelve presupuesto total, ahorro total, ingresos totales y balance libre/déficit.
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

  for (const item of budgetItems) {
    if (item.activo === false) continue;
    const monto = Math.max(0, toNumber(item.monto));
    const grupo = (item.grupo || 'Otros').trim() || 'Otros';
    presupuestoTotal += monto;
    presupuestoPorGrupo[grupo] = round2((presupuestoPorGrupo[grupo] || 0) + monto);
  }
  presupuestoTotal = round2(presupuestoTotal);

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
    deltaVsLifeOS: liveMonthlyBudgetTotal > 0 ? round2(presupuestoTotal - liveMonthlyBudgetTotal) : 0
  };
}

/**
 * Construye un escenario inicial clonado desde el presupuesto real de LifeOS.
 */
export function buildScenarioFromLifeOS(data, name = 'Mi Presupuesto Actual') {
  const reglas = data?.reglas || {};
  const basePresupuesto = Array.isArray(data?.presupuesto) && data.presupuesto.length > 0
    ? data.presupuesto
    : [];

  const presupuesto = basePresupuesto.map((item, idx) => ({
    id: `item_${idx}_${Date.now()}`,
    grupo: item.grupo || 'Otros',
    concepto: item.concepto || 'Concepto',
    monto: toNumber(item.tope),
    activo: true
  }));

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
