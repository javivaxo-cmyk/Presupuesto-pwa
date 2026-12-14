import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyVigenteScenario,
  buildScenarioFromLifeOS,
  computeDashboardState,
  computeFixedExpenses,
  computeQuincenaSummary,
  computeTdcSummary,
  evaluateScenario,
  getActiveQuincena,
  getPreloadableSubscriptions,
  getQuincenaRange,
  normalizeScenario,
  parseSubscriptionsFromNote,
  resolveSubscriptionsSchedule,
  shiftQuincena,
  workdayPrev
} from '../js/finance-engine.js';

test('workdayPrev replica WORKDAY.INTL(fecha, -1) ajustando fines de semana al viernes', () => {
  // 1 dic 2026 es martes -> lunes 30 nov 2026
  assert.equal(workdayPrev('2026-12-01'), '2026-11-30');
  // 16 nov 2026 es lunes -> viernes 13 nov 2026
  assert.equal(workdayPrev('2026-11-16'), '2026-11-13');
  // 16 dic 2026 es miércoles -> martes 15 dic 2026
  assert.equal(workdayPrev('2026-12-16'), '2026-12-15');
  // 1 ene 2027 es viernes -> jueves 31 dic 2026
  assert.equal(workdayPrev('2027-01-01'), '2026-12-31');
  // 1 feb 2027 es lunes -> viernes 29 ene 2027
  assert.equal(workdayPrev('2027-02-01'), '2027-01-29');
});

test('getQuincenaRange calcula rangos [start, end) exactos para dic 2026 y ene 2027', () => {
  const decQ1 = getQuincenaRange(2026, 12, 1);
  assert.equal(decQ1.start, '2026-11-30');
  assert.equal(decQ1.end, '2026-12-15');
  assert.equal(decQ1.payday, '2026-12-15');

  const decQ2 = getQuincenaRange(2026, 12, 2);
  assert.equal(decQ2.start, '2026-12-15');
  assert.equal(decQ2.end, '2026-12-31');
  assert.equal(decQ2.payday, '2026-12-31');

  const janQ1 = getQuincenaRange(2027, 1, 1);
  assert.equal(janQ1.start, '2026-12-31');
  assert.equal(janQ1.end, '2027-01-15');
});

test('getActiveQuincena cambia justo el día de nómina', () => {
  assert.deepEqual(
    { y: getActiveQuincena('2026-11-29').year, m: getActiveQuincena('2026-11-29').month, q: getActiveQuincena('2026-11-29').q },
    { y: 2026, m: 11, q: 2 }
  );
  assert.deepEqual(
    { y: getActiveQuincena('2026-11-30').year, m: getActiveQuincena('2026-11-30').month, q: getActiveQuincena('2026-11-30').q },
    { y: 2026, m: 12, q: 1 }
  );
  assert.deepEqual(
    { y: getActiveQuincena('2026-12-14').year, m: getActiveQuincena('2026-12-14').month, q: getActiveQuincena('2026-12-14').q },
    { y: 2026, m: 12, q: 1 }
  );
  assert.deepEqual(
    { y: getActiveQuincena('2026-12-15').year, m: getActiveQuincena('2026-12-15').month, q: getActiveQuincena('2026-12-15').q },
    { y: 2026, m: 12, q: 2 }
  );
  assert.deepEqual(
    { y: getActiveQuincena('2026-12-31').year, m: getActiveQuincena('2026-12-31').month, q: getActiveQuincena('2026-12-31').q },
    { y: 2027, m: 1, q: 1 }
  );
});

test('shiftQuincena navega correctamente hacia adelante y atrás entre años', () => {
  const q1 = getQuincenaRange(2026, 12, 1);
  const prev = shiftQuincena(q1, -1);
  assert.equal(prev.year, 2026);
  assert.equal(prev.month, 11);
  assert.equal(prev.q, 2);

  const q2 = shiftQuincena(q1, 1);
  assert.equal(q2.year, 2026);
  assert.equal(q2.month, 12);
  assert.equal(q2.q, 2);

  const nextJan = shiftQuincena(q2, 1);
  assert.equal(nextJan.year, 2027);
  assert.equal(nextJan.month, 1);
  assert.equal(nextJan.q, 1);
});

function createSyntheticDataset() {
  return {
    reglas: {
      topeMensual: 18500,
      rentaQ1: 3180,
      prestamoQuincena: 1959.27,
      gasolina: 2400,
      gym: 600,
      telefonia: 209,
      suscripcion: 1217,
      extraPrestamo: 700,
      nominaEstimada: 10670,
      efectivoAdicional: 0,
      saldoConciliado: 5000,
      ultimaFilaConciliada: 10
    },
    tarjetas: [
      { nombre: 'BBVA AZUL', diaCorte: 17, usarQuincena: 'Primer quincena', limite: 20000, saldoActual: 1000 },
      { nombre: 'KLAR', diaCorte: 1, usarQuincena: 'Segunda quincena', limite: 10000, saldoActual: 4000 }
    ],
    presupuesto: [
      { grupo: 'Fijos', concepto: 'Renta', categoriaTx: 'Renta', tope: 3180 },
      { grupo: 'Discrecional', concepto: 'Social', categoriaTx: 'Social', tope: 1000 }
    ],
    transacciones: [
      // Regulador año 2000 debe ignorarse en gasto de quincena
      { rowIndex: 2, fechaISO: '2000-01-01', fechaBudgetISO: '2000-01-01', concepto: 'Regulador', monto: 5000, tipo: 'Gasto', cuenta: 'KLAR', categoria: 'Otro' },
      // Fila <= 10 (ya incluida en saldoConciliado)
      { rowIndex: 9, fechaISO: '2026-11-30', fechaBudgetISO: '2026-11-30', concepto: 'Préstamo Q1', monto: 1959.27, tipo: 'Gasto', cuenta: 'Debito', categoria: 'Prestamo' },
      { rowIndex: 10, fechaISO: '2026-12-02', fechaBudgetISO: '2026-12-02', concepto: 'Renta', monto: 3000, tipo: 'Gasto', cuenta: 'Debito', categoria: 'Renta' },
      // Filas > 10 posteriores a la conciliación
      { rowIndex: 11, fechaISO: '2026-12-03', fechaBudgetISO: '2026-12-03', concepto: 'Gasolina', monto: 600, tipo: 'Gasto', cuenta: 'BBVA', categoria: 'Gasolina' },
      { rowIndex: 12, fechaISO: '2026-12-05', fechaBudgetISO: '2026-12-05', concepto: 'Suscripción', monto: 500, tipo: 'Gasto', cuenta: 'KLAR', categoria: 'Suscripcion' },
      { rowIndex: 13, fechaISO: '2026-12-06', fechaBudgetISO: '2026-12-06', concepto: 'Abono KLAR', monto: 300, tipo: 'Pago_tarjeta', cuenta: 'KLAR', categoria: 'Otro' },
      { rowIndex: 14, fechaISO: '2026-12-07', fechaBudgetISO: '2026-12-07', concepto: 'Despensa vales', monto: 400, tipo: 'Gasto', cuenta: 'Vales de despensa', categoria: 'Despensa' }
    ]
  };
}

test('computeTdcSummary ignora filtro de quincena y calcula saldo conciliado + movimientos posteriores', () => {
  const data = createSyntheticDataset();
  const qDec1 = getQuincenaRange(2026, 12, 1);
  const qNov1 = getQuincenaRange(2026, 11, 1);

  const res1 = computeTdcSummary(data, qDec1);
  const res2 = computeTdcSummary(data, qNov1);

  // 5000 + 600 (BBVA) + 500 (KLAR) - 300 (Pago_tarjeta KLAR) = 5800
  assert.equal(res1.saldoTotal, 5800);
  assert.equal(res2.saldoTotal, 5800);

  // BBVA AZUL: 1000 + 600 = 1600; KLAR: 4000 + 500 - 300 = 4200
  const bbva = res1.cards.find((c) => c.nombre === 'BBVA AZUL');
  const klar = res1.cards.find((c) => c.nombre === 'KLAR');
  assert.equal(bbva.saldoVivo, 1600);
  assert.equal(klar.saldoVivo, 4200);
  assert.equal(bbva.recommendedNow, true);
  assert.equal(klar.recommendedNow, false);
});

test('computeQuincenaSummary excluye Pago_tarjeta y reguladores y separa crédito/débito/vales', () => {
  const data = createSyntheticDataset();
  const qDec1 = getQuincenaRange(2026, 12, 1);
  const qSummary = computeQuincenaSummary(data, qDec1, '2026-12-10');

  // Gastos Q1: 1959.27 (Debito) + 3000 (Debito) + 600 (BBVA) + 500 (KLAR) + 400 (Vales) = 6459.27
  assert.equal(qSummary.gastoTotal, 6459.27);
  assert.equal(qSummary.gastoCredito, 1100);
  assert.equal(qSummary.gastoDebito, 4959.27);
  assert.equal(qSummary.gastoVales, 400);
  assert.equal(qSummary.gastoBolsillo, 6059.27);
  assert.equal(qSummary.abonosTarjetas, 300);
  assert.equal(qSummary.diasRestantes, 5); // 10 dic al 15 dic
});

test('computeFixedExpenses respeta Finanzas!B19 en el mes y calendario de quincenas', () => {
  const data = createSyntheticDataset();
  const qDec1 = getQuincenaRange(2026, 12, 1);
  const fijosQ1 = computeFixedExpenses(data, qDec1);

  // Renta pagada (3000 > 0 -> 0 pendiente)
  // Préstamo Q1 pagado (1959.27 > 0 -> 0 en Q1, 1959.27 en Q2)
  // Gasolina: meta Q1 = 1200, pagado Q1 = 600 -> 600 en Q1, 1800 en mes
  // Suscripción: meta Q1 = 608.50, pagado Q1 = 500 -> 108.50 en Q1, 717 en mes
  // Extra préstamo: meta Q1 = 350, pagado Q1 = 0 -> 350 en Q1, 700 en mes
  // Gym (Q2) = 0 en Q1, 600 en mes; Telefonía (Q2) = 0 en Q1, 209 en mes
  assert.equal(fijosQ1.pendienteQuincena, 1058.5);
  assert.equal(fijosQ1.pendienteMes, 5985.27);

  // En Q2 todo lo pendiente restante del mes debe aparecer pendiente en Q2
  const qDec2 = getQuincenaRange(2026, 12, 2);
  const fijosQ2 = computeFixedExpenses(data, qDec2);
  assert.equal(fijosQ2.pendienteQuincena, 5985.27);
  assert.equal(fijosQ2.pendienteMes, 5985.27);
});

test('evaluateScenario modela nómina (2 o 3 quincenas), extras, presupuesto editable y ahorros', () => {
  const scenario = {
    nombre: 'Prueba 3 quincenas',
    nominaQuincenal: 10000,
    quincenasMes: 3,
    ingresosExtra: [
      { id: 'e1', concepto: 'Bono', monto: 2000, activo: true },
      { id: 'e2', concepto: 'Desactivado', monto: 5000, activo: false }
    ],
    presupuesto: [
      { id: 'b1', grupo: 'Fijos', concepto: 'Renta', monto: 3500, activo: true },
      { id: 'b2', grupo: 'Despensa', concepto: 'Despensa', monto: 4000, activo: true },
      { id: 'b3', grupo: 'Discrecional', concepto: 'Ocio', monto: 1500, activo: false }
    ],
    ahorrosActivos: true,
    ahorros: [
      { id: 's1', nombre: 'Fondo fijo', modo: 'fixed', valor: 2500, activo: true },
      { id: 's2', nombre: 'Meta % excedente', modo: 'percent_surplus', valor: 50, activo: true }
    ]
  };

  const res = evaluateScenario(scenario, 18500);
  // Ingresos: 10000 * 3 + 2000 = 32000
  assert.equal(res.nominaTotal, 30000);
  assert.equal(res.extrasTotal, 2000);
  assert.equal(res.ingresosTotales, 32000);

  // Presupuesto total activo: 3500 + 4000 = 7500
  assert.equal(res.presupuestoTotal, 7500);
  assert.equal(res.deltaVsLifeOS, -11000);

  // Excedente antes de ahorro: 32000 - 7500 = 24500
  // Ahorros: 2500 + 50% de 24500 (12250) = 14750
  assert.equal(res.ahorroTotal, 14750);
  assert.equal(res.balanceLibre, 9750);
  assert.equal(res.estado, 'healthy');

  // Si se quitan los ahorros (ahorrosActivos = false)
  const sinAhorro = evaluateScenario({ ...scenario, ahorrosActivos: false }, 18500);
  assert.equal(sinAhorro.ahorroTotal, 0);
  assert.equal(sinAhorro.balanceLibre, 24500);

  // Déficit cuando presupuesto excede ingresos
  const deficit = evaluateScenario({
    ...scenario,
    quincenasMes: 2,
    ingresosExtra: [],
    presupuesto: [{ id: 'x', grupo: 'Fijos', concepto: 'Todo', monto: 22000, activo: true }],
    ahorrosActivos: false
  });
  assert.equal(deficit.estado, 'deficit');
  assert.equal(deficit.balanceLibre, -2000);
});

test('computeDashboardState integra el pipeline completo sin errores', () => {
  const data = createSyntheticDataset();
  const state = computeDashboardState(data, getQuincenaRange(2026, 12, 1), { todayISO: '2026-12-10' });
  assert.equal(state.tdc.saldoTotal, 5800);
  assert.equal(state.quincena.gastoTotal, 6459.27);
  assert.equal(state.fijos.pendienteQuincena, 1058.5);
});

test('parseSubscriptionsFromNote separa correctamente incluyendo nombres con signo "+"', () => {
  const subs = parseSubscriptionsFromNote('Nube 50 + IA Pro 399 + Música 139 + App Fit 229 + Club+ 400');
  assert.equal(subs.length, 5);
  assert.deepEqual(subs.map((s) => ({ id: s.id, nombre: s.nombre, monto: s.monto })), [
    { id: 'nube', nombre: 'Nube', monto: 50 },
    { id: 'ia_pro', nombre: 'IA Pro', monto: 399 },
    { id: 'musica', nombre: 'Música', monto: 139 },
    { id: 'app_fit', nombre: 'App Fit', monto: 229 },
    { id: 'club', nombre: 'Club+', monto: 400 }
  ]);
  assert.deepEqual(parseSubscriptionsFromNote('Texto sin formato'), []);
});

test('computeFixedExpenses divide suscripciones por quincena individual e ignora otras categorías', () => {
  const data = {
    reglas: {
      topeMensual: 18500,
      rentaQ1: 3000,
      prestamoQuincena: 1900,
      gasolina: 2400,
      gym: 600,
      telefonia: 200,
      suscripcion: 1217,
      extraPrestamo: 700
    },
    presupuesto: [
      {
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        tope: 1217,
        notas: 'Nube 50 + IA Pro 399 + Música 139 + App Fit 229 + Club+ 400'
      }
    ],
    transacciones: [
      // App Fit cayó en Q2 de noviembre -> debe inferirse como Q2
      { rowIndex: 10, fechaISO: '2026-11-22', fechaBudgetISO: '2026-11-22', concepto: 'App Fit', monto: 229, tipo: 'Gasto', cuenta: 'KLAR', categoria: 'Suscripcion' },
      // Transacción en otra categoría con palabra similar NO debe contar ni marcar pagado Club+
      { rowIndex: 11, fechaISO: '2026-12-01', fechaBudgetISO: '2026-12-01', concepto: 'Salida Club', monto: 350, tipo: 'Gasto', cuenta: 'NU', categoria: 'Social' },
      // En dic Q1 ya se pagaron Nube, IA Pro (400 vs 399) y Música
      { rowIndex: 12, fechaISO: '2026-12-03', fechaBudgetISO: '2026-12-03', concepto: 'Nube', monto: 50, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' },
      { rowIndex: 13, fechaISO: '2026-12-03', fechaBudgetISO: '2026-12-03', concepto: 'IA Pro', monto: 400, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' },
      { rowIndex: 14, fechaISO: '2026-12-05', fechaBudgetISO: '2026-12-05', concepto: 'Música', monto: 139, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
    ]
  };

  const resolved = resolveSubscriptionsSchedule(data);
  const byId = Object.fromEntries(resolved.subscriptions.map((s) => [s.id, s]));
  assert.equal(byId.nube.quincena, 'Q1');
  assert.equal(byId.ia_pro.quincena, 'Q1');
  assert.equal(byId.musica.quincena, 'Q1');
  assert.equal(byId.app_fit.quincena, 'Q2');
  assert.equal(byId.club.quincena, 'Q1'); // Sin historial -> default Q1

  const fijosQ1 = computeFixedExpenses(data, getQuincenaRange(2026, 12, 1));
  const subItemQ1 = fijosQ1.items.find((i) => i.id === 'suscripcion');
  // En Q1 solo falta Club+ ($400). App Fit ($229) corresponde a Q2.
  assert.equal(subItemQ1.pendienteQuincena, 400);
  // En el mes faltan Club+ ($400) + App Fit ($229) = $629
  assert.equal(subItemQ1.pendienteMes, 629);
  assert.equal(subItemQ1.subItems.length, 5);

  // En Q2 todo lo pendiente restante del mes ($629) es exigible
  const fijosQ2 = computeFixedExpenses(data, getQuincenaRange(2026, 12, 2));
  const subItemQ2 = fijosQ2.items.find((i) => i.id === 'suscripcion');
  assert.equal(subItemQ2.pendienteQuincena, 629);

  // Override manual: mover Club+ a Q2 deja pendiente de suscripciones en Q1 = $0
  const fijosOverride = computeFixedExpenses(data, getQuincenaRange(2026, 12, 1), {}, { club: 'Q2' });
  const subOverride = fijosOverride.items.find((i) => i.id === 'suscripcion');
  assert.equal(subOverride.pendienteQuincena, 0);
  assert.equal(subOverride.pendienteMes, 629);
});

test('evaluateScenario calcula desgloseQuincenas Qna 1 y Qna 2 según asignación por concepto', () => {
  const scenario = {
    nombre: 'Con quincenas',
    nominaQuincenal: 10000,
    quincenasMes: 2,
    ingresosExtra: [{ id: 'e1', concepto: 'Bono', monto: 2000, activo: true }],
    presupuesto: [
      { id: 'b1', grupo: 'Fijos', concepto: 'Renta', monto: 3200, quincena: 'Q1', activo: true },
      { id: 'b2', grupo: 'Fijos', concepto: 'Gym', monto: 600, quincena: 'Q2', activo: true },
      { id: 'b3', grupo: 'Despensa', concepto: 'Despensa', monto: 3000, quincena: 'BOTH', activo: true },
      { id: 'b4', grupo: 'Discrecional', concepto: 'Inactivo', monto: 1000, quincena: 'Q1', activo: false }
    ],
    ahorrosActivos: true,
    ahorros: [{ id: 's1', nombre: 'Meta', modo: 'fixed', valor: 2000, activo: true }]
  };

  const res = evaluateScenario(scenario);
  assert.equal(res.presupuestoTotal, 6800);
  assert.equal(res.desgloseQuincenas.q1.ingresos, 11000);
  assert.equal(res.desgloseQuincenas.q2.ingresos, 11000);
  // Q1: Renta 3200 + Despensa/2 1500 = 4700
  assert.equal(res.desgloseQuincenas.q1.presupuesto, 4700);
  // Q2: Gym 600 + Despensa/2 1500 = 2100
  assert.equal(res.desgloseQuincenas.q2.presupuesto, 2100);
  assert.equal(res.desgloseQuincenas.q1.presupuesto + res.desgloseQuincenas.q2.presupuesto, res.presupuestoTotal);
  // Ahorro prorrateado = 1000/qna -> Q1 libre = 11000 - 4700 - 1000 = 5300; Q2 libre = 11000 - 2100 - 1000 = 7900
  assert.equal(res.desgloseQuincenas.q1.libre, 5300);
  assert.equal(res.desgloseQuincenas.q2.libre, 7900);
});

test('applyVigenteScenario y computeDashboardState adaptan toda la app al escenario vigente sin mutar baseData', () => {
  const baseData = createSyntheticDataset();
  const escenarioVigente = {
    id: 'scen_vig_1',
    nombre: 'Plan Optimizado',
    nominaQuincenal: 12000,
    quincenasMes: 2,
    ingresosExtra: [{ id: 'e1', concepto: 'Freelance', monto: 2000, activo: true }],
    presupuesto: [
      { id: 'p1', grupo: 'Fijos', concepto: 'Renta', categoriaTx: 'Renta', monto: 3500, quincena: 'Q2', activo: true },
      { id: 'p2', grupo: 'Fijos', concepto: 'Préstamo (2 pagos)', categoriaTx: 'Prestamo', monto: 4000, quincena: 'Q1', activo: true },
      { id: 'p3', grupo: 'Fijos', concepto: 'Gasolina', categoriaTx: 'Gasolina', monto: 2000, quincena: 'BOTH', activo: true },
      { id: 'p4', grupo: 'Fijos', concepto: 'Seguro auto', categoriaTx: 'Seguro auto', monto: 1200, quincena: 'Q1', activo: true },
      { id: 'p5', grupo: 'Fijos', concepto: 'Gym', categoriaTx: 'Gym', monto: 600, quincena: 'Q2', activo: false },
      { id: 'p6', grupo: 'Despensa', concepto: 'Despensa', categoriaTx: 'Despensa', monto: 3000, quincena: 'BOTH', activo: true },
      { id: 'p7', grupo: 'Discrecional', concepto: 'Social', categoriaTx: 'Social', monto: 1000, quincena: 'Q2', activo: true }
    ],
    ahorrosActivos: true,
    ahorros: [{ id: 'a1', nombre: 'Reserva', modo: 'fixed', valor: 2000, activo: true }]
  };

  const stateQ1 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 1), {
    todayISO: '2026-12-10',
    vigenteScenario: escenarioVigente
  });
  const stateQ2 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 2), {
    todayISO: '2026-12-20',
    vigenteScenario: escenarioVigente
  });

  // Base no mutada
  assert.equal(baseData.reglas.topeMensual, 18500);
  assert.equal(baseData.presupuesto.length, 2);

  // Metadatos vigente
  assert.equal(stateQ1.vigenteScenario.nombre, 'Plan Optimizado');

  // Cobertura TDC: nómina 12000 + extras/2 1000 = 13000
  assert.equal(stateQ1.tdc.cobertura.liquidezProxima, 13000);
  // Al cobrar Q1 (payday = q2Start -> nextQ = 2), toca Renta (Q2 = 3500) y no Préstamo (Q1 = 0)
  assert.equal(stateQ1.tdc.cobertura.obligacionesAlCobrar, 3500);
  // Al cobrar Q2 (payday = q2End -> nextQ = 1), toca Préstamo (Q1 = 4000) y no Renta (Q2 = 0)
  assert.equal(stateQ2.tdc.cobertura.obligacionesAlCobrar, 4000);

  // Tope quincenal adaptado al escenario: Q1 = 4000 + 1000 + 1200 + 1500 = 7700; Q2 = 3500 + 1000 + 1500 + 1000 = 7000
  assert.equal(stateQ1.quincena.topeQuincenalReferencia, 7700);
  assert.equal(stateQ2.quincena.topeQuincenalReferencia, 7000);

  // Fijos incluyen nuevo concepto "Seguro auto" y excluyen "Gym" inactivo
  assert.ok(stateQ1.fijos.items.some((it) => it.nombre === 'Seguro auto' && it.pendienteQuincena === 1200));
  assert.ok(!stateQ1.fijos.items.some((it) => it.nombre === 'Gym'));

  // Presupuesto mensual y por quincena adaptado (Gym inactivo excluido)
  assert.equal(stateQ1.presupuesto.totalTopeMes, 14700);
  assert.equal(stateQ1.presupuesto.totalTopeQ1, 7700);
  assert.equal(stateQ1.presupuesto.totalTopeQ2, 7000);
  assert.equal(stateQ1.presupuesto.totalTopeQuincena, 7700);
  assert.equal(stateQ2.presupuesto.totalTopeQuincena, 7000);
});

test('Modo LifeOS base respeta budgetSchedule por concepto para Qna 1 y Qna 2', () => {
  const data = {
    reglas: {
      topeMensual: 10000,
      rentaQ1: 3000,
      prestamoQuincena: 1000,
      gasolina: 2000,
      gym: 500,
      telefonia: 200,
      suscripcion: 300,
      extraPrestamo: 0
    },
    tarjetas: [],
    presupuesto: [
      { grupo: 'Fijos', concepto: 'Renta', categoriaTx: 'Renta', tope: 3000 },
      { grupo: 'Fijos', concepto: 'Préstamo (2 pagos)', categoriaTx: 'Prestamo', tope: 2000 },
      { grupo: 'Fijos', concepto: 'Gasolina', categoriaTx: 'Gasolina', tope: 2000 },
      { grupo: 'Discrecional', concepto: 'Social', categoriaTx: 'Social', tope: 3000 }
    ],
    transacciones: []
  };

  const stateQ1 = computeDashboardState(data, getQuincenaRange(2026, 12, 1), {
    budgetSchedule: {
      renta: 'Q2',
      social: 'Q1'
    }
  });

  // Q1: Préstamo/2 (1000) + Gasolina/2 (1000) + Social (3000) = 5000
  assert.equal(stateQ1.quincena.topeQuincenalReferencia, 5000);
  const rentaRow = stateQ1.presupuesto.rows.find((r) => r.concepto === 'Renta');
  const socialRow = stateQ1.presupuesto.rows.find((r) => r.concepto === 'Social');
  assert.equal(rentaRow.quincena, 'Q2');
  assert.equal(rentaRow.topeQuincena, 0);
  assert.equal(socialRow.quincena, 'Q1');
  assert.equal(socialRow.topeQuincena, 3000);

  const rentaFijo = stateQ1.fijos.items.find((i) => i.id === 'renta');
  assert.equal(rentaFijo.cadencia, 'Q2');
  assert.equal(rentaFijo.pendienteQuincena, 0);
  assert.equal(rentaFijo.pendienteMes, 3000);
});

test('normalizeScenario migra escenarios antiguos sin quincena ni categoriaTx', () => {
  const legacy = {
    id: 'legacy_1',
    nombre: 'Anterior',
    nominaQuincenal: 9500,
    quincenasMes: 2,
    presupuesto: [
      { id: '1', grupo: 'Fijos', concepto: 'Renta', monto: 3200, activo: true },
      { id: '2', grupo: 'Fijos', concepto: 'Gym', monto: 550, activo: true },
      { id: '3', grupo: 'Discrecional', concepto: 'Social', monto: 900, activo: true }
    ]
  };
  const migrated = normalizeScenario(legacy);
  assert.equal(migrated.presupuesto[0].quincena, 'Q1');
  assert.equal(migrated.presupuesto[0].categoriaTx, 'Renta');
  assert.equal(migrated.presupuesto[1].quincena, 'Q2');
  assert.equal(migrated.presupuesto[1].categoriaTx, 'Gym');
  assert.equal(migrated.presupuesto[2].quincena, 'BOTH');
  assert.equal(migrated.presupuesto[2].categoriaTx, 'Social');
});

test('evaluateScenario suma suscripciones individuales según Qna 1, Qna 2 y estado activo', () => {
  const scenario = {
    nombre: 'Subs individuales',
    nominaQuincenal: 10000,
    quincenasMes: 2,
    presupuesto: [
      {
        id: 'sub_parent',
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        monto: 999,
        activo: true,
        subItems: [
          { id: 'nube', nombre: 'Nube', monto: 50, quincena: 'Q1', activo: true },
          { id: 'ia', nombre: 'IA Pro', monto: 400, quincena: 'Q1', activo: true },
          { id: 'spotify', nombre: 'Spotify', monto: 199, quincena: 'Q2', activo: true },
          { id: 'pausada', nombre: 'Streaming Extra', monto: 250, quincena: 'Q2', activo: false }
        ]
      },
      { id: 'desp', grupo: 'Despensa', concepto: 'Despensa', monto: 3000, quincena: 'BOTH', activo: true }
    ],
    ahorrosActivos: false,
    ahorros: []
  };

  const res = evaluateScenario(scenario);
  // Activas: 50 + 400 (Q1 = 450) + 199 (Q2 = 199) = 649; Despensa = 3000 -> Total 3649
  assert.equal(res.presupuestoPorGrupo.Fijos, 649);
  assert.equal(res.presupuestoTotal, 3649);
  assert.equal(res.desgloseQuincenas.q1.presupuesto, 450 + 1500);
  assert.equal(res.desgloseQuincenas.q2.presupuesto, 199 + 1500);
});

test('computeDashboardState usa suscripciones individuales del escenario vigente en fijos, tope y presupuesto', () => {
  const baseData = createSyntheticDataset();
  baseData.transacciones.push(
    { rowIndex: 20, fechaISO: '2026-12-03', fechaBudgetISO: '2026-12-03', concepto: 'Nube', monto: 50, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
  );
  const escenario = {
    id: 'scen_subs',
    nombre: 'Con subs custom',
    nominaQuincenal: 10000,
    quincenasMes: 2,
    presupuesto: [
      {
        id: 'p_sub',
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        monto: 0,
        activo: true,
        subItems: [
          { id: 'nube', nombre: 'Nube', monto: 50, quincena: 'Q1', activo: true },
          { id: 'nueva', nombre: 'Chat Plus', monto: 350, quincena: 'Q1', activo: true },
          { id: 'fit', nombre: 'Fitness', monto: 200, quincena: 'Q2', activo: true },
          { id: 'inactiva', nombre: 'Inactiva', monto: 500, quincena: 'Q1', activo: false }
        ]
      }
    ],
    ahorrosActivos: false,
    ahorros: []
  };

  const stateQ1 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 1), {
    todayISO: '2026-12-10',
    vigenteScenario: escenario
  });
  const stateQ2 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 2), {
    todayISO: '2026-12-20',
    vigenteScenario: escenario
  });

  // Tope quincenal: Q1 = 50 + 350 = 400; Q2 = 200
  assert.equal(stateQ1.quincena.topeQuincenalReferencia, 400);
  assert.equal(stateQ2.quincena.topeQuincenalReferencia, 200);

  // Fijos: Nube ya pagada en Q1 -> pendiente Q1 = 350 (Chat Plus); pendiente mes = 350 + 200 = 550
  const subFijoQ1 = stateQ1.fijos.items.find((it) => it.categoria === 'Suscripcion');
  assert.equal(subFijoQ1.cadencia, 'PER_ITEM');
  assert.equal(subFijoQ1.pendienteQuincena, 350);
  assert.equal(subFijoQ1.pendienteMes, 550);
  assert.equal(subFijoQ1.subItems.length, 3);

  const subRow = stateQ1.presupuesto.rows.find((r) => r.categoriaTx === 'Suscripcion');
  assert.equal(subRow.tope, 600);
  assert.equal(subRow.topeQuincena, 400);
  assert.equal(subRow.quincena, 'PER_ITEM');
});

test('buildScenarioFromLifeOS y normalizeScenario inicializan subItems desde las notas de LifeOS', () => {
  const data = {
    reglas: { nominaEstimada: 9500 },
    presupuesto: [
      {
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        tope: 600,
        notas: 'Nube 50 + IA Pro 350 + Gym App 200'
      }
    ],
    transacciones: [
      { rowIndex: 10, fechaISO: '2026-11-22', fechaBudgetISO: '2026-11-22', concepto: 'Gym App', monto: 200, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
    ]
  };

  const built = buildScenarioFromLifeOS(data, 'Base');
  const subBuilt = built.presupuesto[0];
  assert.equal(subBuilt.subItems.length, 3);
  assert.equal(subBuilt.monto, 600);
  assert.equal(subBuilt.subItems.find((s) => s.nombre === 'Gym App').quincena, 'Q2');

  const migrated = normalizeScenario(
    {
      id: 'old_sub',
      nombre: 'Sin subItems',
      nominaQuincenal: 9500,
      quincenasMes: 2,
      presupuesto: [{ id: 's1', grupo: 'Fijos', concepto: 'Suscripciones', monto: 600, activo: true }]
    },
    data,
    { subscriptionSchedule: { ia_pro: 'Q2' } }
  );
  const subMigrated = migrated.presupuesto[0];
  assert.equal(subMigrated.subItems.length, 3);
  assert.equal(subMigrated.subItems.find((s) => s.id === 'ia_pro').quincena, 'Q2');
});

test('computeMonthlyBudgetProgress y computeFixedExpenses siempre desglosan suscripciones en modo LifeOS base y vigente', () => {
  const baseData = {
    reglas: {
      topeMensual: 600,
      rentaQ1: 0,
      prestamoQuincena: 0,
      gasolina: 0,
      gym: 0,
      telefonia: 0,
      suscripcion: 600,
      extraPrestamo: 0
    },
    presupuesto: [
      {
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        tope: 600,
        notas: 'Nube 50 + IA Pro 350 + Gym App 200'
      }
    ],
    transacciones: [
      { rowIndex: 10, fechaISO: '2026-11-22', fechaBudgetISO: '2026-11-22', concepto: 'Gym App', monto: 200, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' },
      { rowIndex: 11, fechaISO: '2026-12-03', fechaBudgetISO: '2026-12-03', concepto: 'Nube', monto: 50, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
    ]
  };

  // Incluso si fixedSchedule tiene suscripcion: 'Q1', computeFixedExpenses y presupuesto deben desglosarlas
  const stateBaseQ1 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 1), {
    todayISO: '2026-12-10',
    fixedSchedule: { suscripcion: 'Q1' }
  });
  const baseFixedSub = stateBaseQ1.fijos.items.find((i) => i.id === 'suscripcion');
  assert.equal(baseFixedSub.subItems.length, 3);

  const baseBudgetSub = stateBaseQ1.presupuesto.rows.find((r) => r.categoriaTx === 'Suscripcion');
  assert.equal(baseBudgetSub.quincena, 'PER_ITEM');
  assert.equal(baseBudgetSub.subItems.length, 3);
  assert.equal(baseBudgetSub.topeQuincena, 400); // Nube 50 + IA Pro 350
  const nubeSub = baseBudgetSub.subItems.find((s) => s.id === 'nube');
  const gymSub = baseBudgetSub.subItems.find((s) => s.id === 'gym_app');
  assert.equal(nubeSub.gastoMes, 50);
  assert.equal(nubeSub.gastoQuincena, 50);
  assert.equal(nubeSub.disponibleQuincena, 0);
  assert.equal(gymSub.quincena, 'Q2');
  assert.equal(gymSub.topeQuincena, 0);

  // Con escenario vigente con subItems
  const scen = {
    id: 'scen_sub_view',
    nombre: 'Escenario Subs',
    nominaQuincenal: 10000,
    quincenasMes: 2,
    presupuesto: [
      {
        id: 'p1',
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        monto: 250,
        activo: true,
        subItems: [
          { id: 'nube', nombre: 'Nube', monto: 50, quincena: 'Q1', activo: true },
          { id: 'gym_app', nombre: 'Gym App', monto: 200, quincena: 'Q2', activo: true }
        ]
      }
    ],
    ahorrosActivos: false,
    ahorros: []
  };
  const stateVigQ2 = computeDashboardState(baseData, getQuincenaRange(2026, 12, 2), {
    todayISO: '2026-12-20',
    vigenteScenario: scen
  });
  const vigBudgetSub = stateVigQ2.presupuesto.rows.find((r) => r.categoriaTx === 'Suscripcion');
  assert.equal(vigBudgetSub.subItems.length, 2);
  assert.equal(vigBudgetSub.topeQuincena, 200);
  assert.equal(vigBudgetSub.subItems.find((s) => s.id === 'gym_app').topeQuincena, 200);
});

test('normalizeScenario precarga suscripciones existentes incluso con monto editado o subItems vacío, y respeta subItemsCleared', () => {
  const data = {
    presupuesto: [
      {
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        tope: 600,
        notas: 'Nube 50 + IA Pro 350 + Gym App 200'
      }
    ],
    transacciones: [
      { rowIndex: 10, fechaISO: '2026-11-22', fechaBudgetISO: '2026-11-22', concepto: 'Gym App', monto: 200, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
    ]
  };

  // Monto distinto a 600 y subItems: [] sin subItemsCleared -> debe precargar las 3
  const migrated = normalizeScenario(
    {
      id: 'scen_edited',
      nombre: 'Editado',
      nominaQuincenal: 10000,
      quincenasMes: 2,
      presupuesto: [
        { id: 's1', grupo: 'Fijos', concepto: 'Suscripciones', monto: 850, subItems: [], activo: true }
      ]
    },
    data
  );
  assert.equal(migrated.presupuesto[0].subItems.length, 3);
  assert.equal(migrated.presupuesto[0].monto, 600);

  // Con subItemsCleared: true -> se respeta vacío
  const cleared = normalizeScenario(
    {
      id: 'scen_cleared',
      nombre: 'Limpio',
      nominaQuincenal: 10000,
      quincenasMes: 2,
      presupuesto: [
        { id: 's1', grupo: 'Fijos', concepto: 'Suscripciones', monto: 0, subItems: [], subItemsCleared: true, activo: true }
      ]
    },
    data
  );
  assert.equal(cleared.presupuesto[0].subItems.length, 0);
  assert.equal(cleared.presupuesto[0].subItemsCleared, true);
});

test('getPreloadableSubscriptions infiere suscripciones desde transacciones cuando no hay notas', () => {
  const dataSinNotas = {
    presupuesto: [{ grupo: 'Fijos', concepto: 'Suscripciones', categoriaTx: 'Suscripcion', tope: 500, notas: '' }],
    transacciones: [
      { rowIndex: 1, fechaISO: '2026-11-02', fechaBudgetISO: '2026-11-02', concepto: 'iCloud', monto: 49, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' },
      { rowIndex: 2, fechaISO: '2026-11-20', fechaBudgetISO: '2026-11-20', concepto: 'Spotify', monto: 199, tipo: 'Gasto', cuenta: 'KLAR', categoria: 'Suscripcion' },
      { rowIndex: 3, fechaISO: '2026-12-02', fechaBudgetISO: '2026-12-02', concepto: 'iCloud', monto: 59, tipo: 'Gasto', cuenta: 'NU', categoria: 'Suscripcion' }
    ]
  };
  const subs = getPreloadableSubscriptions(dataSinNotas);
  assert.equal(subs.length, 2);
  assert.deepEqual(subs, [
    { id: 'icloud', nombre: 'iCloud', monto: 59, quincena: 'Q1' },
    { id: 'spotify', nombre: 'Spotify', monto: 199, quincena: 'Q2' }
  ]);
});
