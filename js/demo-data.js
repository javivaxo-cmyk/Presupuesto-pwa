/**
 * Datos ficticios de demostración con la estructura exacta de LifeOS.
 * NO contiene credenciales, IDs reales ni información financiera personal.
 * Las fechas se generan relativas a la quincena activa actual para que
 * la demo siempre luzca consistente al abrir la PWA.
 */
import { addDaysISO, getActiveQuincena, getMexicoTodayISO, getQuincenaRange, shiftQuincena } from './finance-engine.js';

export function createDemoPayload(todayISO = getMexicoTodayISO()) {
  const active = getActiveQuincena(todayISO);
  const r1 = getQuincenaRange(active.year, active.month, 1);
  const r2 = getQuincenaRange(active.year, active.month, 2);
  const prevMonthQ2 = shiftQuincena(r1, -1);

  const d = (base, offset) => {
    const target = addDaysISO(base, offset);
    return target < active.end ? target : addDaysISO(active.end, -1);
  };

  const baseStart = active.q === 1 ? r1.start : r2.start;

  const transacciones = [
    {
      rowIndex: 2,
      fechaISO: '2000-01-01',
      fechaBudgetISO: '2000-01-01',
      fechaTime: '2000-01-01T00:00:00',
      concepto: 'Regulador saldo inicial',
      monto: 10000,
      tipo: 'Ingreso',
      cuenta: 'Debito',
      categoria: 'Salario',
      notas: 'Registro histórico',
      metodo: 'Debito'
    },
    {
      rowIndex: 99,
      fechaISO: addDaysISO(prevMonthQ2.start, 2),
      fechaBudgetISO: addDaysISO(prevMonthQ2.start, 2),
      fechaTime: `${addDaysISO(prevMonthQ2.start, 2)}T10:00:00`,
      concepto: 'Fitness App',
      monto: 200,
      tipo: 'Gasto',
      cuenta: 'KLAR',
      categoria: 'Suscripcion',
      notas: 'Renovación mensual',
      metodo: 'Credito'
    },
    {
      rowIndex: 101,
      fechaISO: r1.start,
      fechaBudgetISO: r1.start,
      fechaTime: `${r1.start}T09:00:00`,
      concepto: 'Nómina quincenal',
      monto: 9500,
      tipo: 'Ingreso',
      cuenta: 'Debito',
      categoria: 'Ingreso',
      notas: 'Depósito demo',
      metodo: 'Debito'
    },
    {
      rowIndex: 102,
      fechaISO: r1.start,
      fechaBudgetISO: r1.start,
      fechaTime: `${r1.start}T09:05:00`,
      concepto: 'Préstamo quincenal',
      monto: 1650,
      tipo: 'Gasto',
      cuenta: 'Debito',
      categoria: 'Prestamo',
      notas: 'Pago automático',
      metodo: 'Debito'
    },
    {
      rowIndex: 103,
      fechaISO: d(r1.start, 2),
      fechaBudgetISO: d(r1.start, 2),
      fechaTime: `${d(r1.start, 2)}T10:15:00`,
      concepto: 'Renta departamento',
      monto: 3200,
      tipo: 'Gasto',
      cuenta: 'Debito',
      categoria: 'Renta',
      notas: '',
      metodo: 'Debito'
    },
    {
      rowIndex: 104,
      fechaISO: d(baseStart, 1),
      fechaBudgetISO: d(baseStart, 1),
      fechaTime: `${d(baseStart, 1)}T14:20:00`,
      concepto: 'Supermercado semanal',
      monto: 745.5,
      tipo: 'Gasto',
      cuenta: 'KLAR',
      categoria: 'Despensa',
      notas: 'Despensa general',
      metodo: 'Credito'
    },
    {
      rowIndex: 105,
      fechaISO: d(baseStart, 2),
      fechaBudgetISO: d(baseStart, 2),
      fechaTime: `${d(baseStart, 2)}T18:10:00`,
      concepto: 'Gasolina estación norte',
      monto: 600,
      tipo: 'Gasto',
      cuenta: 'NU',
      categoria: 'Gasolina',
      notas: '',
      metodo: 'Credito'
    },
    {
      rowIndex: 106,
      fechaISO: d(r1.start, 3),
      fechaBudgetISO: d(r1.start, 3),
      fechaTime: `${d(r1.start, 3)}T09:30:00`,
      concepto: 'Nube',
      monto: 50,
      tipo: 'Gasto',
      cuenta: 'NU',
      categoria: 'Suscripcion',
      notas: 'Almacenamiento',
      metodo: 'Credito'
    },
    {
      rowIndex: 1061,
      fechaISO: d(r1.start, 4),
      fechaBudgetISO: d(r1.start, 4),
      fechaTime: `${d(r1.start, 4)}T09:35:00`,
      concepto: 'Música',
      monto: 150,
      tipo: 'Gasto',
      cuenta: 'NU',
      categoria: 'Suscripcion',
      notas: 'Streaming',
      metodo: 'Credito'
    },
    {
      rowIndex: 107,
      fechaISO: d(baseStart, 4),
      fechaBudgetISO: d(baseStart, 4),
      fechaTime: `${d(baseStart, 4)}T20:45:00`,
      concepto: 'Cena con amigos',
      monto: 520,
      tipo: 'Gasto',
      cuenta: 'MP',
      categoria: 'Social',
      notas: '',
      metodo: 'Credito'
    },
    {
      rowIndex: 108,
      fechaISO: d(baseStart, 5),
      fechaBudgetISO: d(baseStart, 5),
      fechaTime: `${d(baseStart, 5)}T13:10:00`,
      concepto: 'Frutas y despensa rápida',
      monto: 310,
      tipo: 'Gasto',
      cuenta: 'Vales de despensa',
      categoria: 'Despensa',
      notas: '',
      metodo: 'Vales'
    },
    {
      rowIndex: 109,
      fechaISO: d(baseStart, 6),
      fechaBudgetISO: d(baseStart, 6),
      fechaTime: `${d(baseStart, 6)}T11:00:00`,
      concepto: 'Abono tarjeta azul',
      monto: 450,
      tipo: 'Pago_tarjeta',
      cuenta: 'BBVA',
      categoria: 'Otro',
      notas: 'Pago mensual',
      metodo: 'Credito'
    }
  ];

  // Si estamos en Q2 en el calendario actual, agregamos también el préstamo de Q2 como pagado o pendiente según toque
  if (active.q === 2) {
    transacciones.push({
      rowIndex: 110,
      fechaISO: r2.start,
      fechaBudgetISO: r2.start,
      fechaTime: `${r2.start}T09:01:00`,
      concepto: 'Nómina quincenal Q2',
      monto: 9500,
      tipo: 'Ingreso',
      cuenta: 'Debito',
      categoria: 'Ingreso',
      notas: 'Depósito demo',
      metodo: 'Debito'
    });
  }

  return {
    source: 'demo',
    generatedAt: new Date().toISOString(),
    reglas: {
      topeMensual: 16000,
      rentaQ1: 3200,
      prestamoQuincena: 1650,
      gasolina: 1800,
      gym: 550,
      telefonia: 220,
      suscripcion: 950,
      despensaMinima: 2000,
      despensaMaxima: 3600,
      valesMensuales: 1200,
      extraPrestamo: 600,
      nominaEstimada: 9500,
      efectivoAdicional: 0,
      saldoConciliado: 4280.5,
      ultimaFilaConciliada: 103
    },
    tarjetas: [
      {
        nombre: 'BBVA ORO',
        diaCorte: 24,
        usarQuincena: 'Primer quincena',
        limite: 45000,
        saldoActual: 0,
        estadoConciliacion: 'Conciliado'
      },
      {
        nombre: 'BBVA AZUL',
        diaCorte: 17,
        usarQuincena: 'Primer quincena',
        limite: 15000,
        saldoActual: 950,
        estadoConciliacion: 'Conciliado'
      },
      {
        nombre: 'MP',
        diaCorte: 22,
        usarQuincena: 'Primer quincena',
        limite: 30000,
        saldoActual: 680,
        estadoConciliacion: 'Conciliado'
      },
      {
        nombre: 'NU',
        diaCorte: 14,
        usarQuincena: 'Segunda quincena',
        limite: 18000,
        saldoActual: 1120,
        estadoConciliacion: 'Conciliado'
      },
      {
        nombre: 'KLAR',
        diaCorte: 1,
        usarQuincena: 'Segunda quincena',
        limite: 8000,
        saldoActual: 1530.5,
        estadoConciliacion: 'Conciliado'
      }
    ],
    presupuesto: [
      { grupo: 'Fijos', concepto: 'Renta', categoriaTx: 'Renta', tope: 3200 },
      { grupo: 'Fijos', concepto: 'Préstamo (2 pagos)', categoriaTx: 'Prestamo', tope: 3300 },
      { grupo: 'Fijos', concepto: 'Gasolina', categoriaTx: 'Gasolina', tope: 1800 },
      { grupo: 'Fijos', concepto: 'Gym', categoriaTx: 'Gym', tope: 550 },
      { grupo: 'Fijos', concepto: 'Telefonía', categoriaTx: 'Telefonia', tope: 220 },
      {
        grupo: 'Fijos',
        concepto: 'Suscripciones',
        categoriaTx: 'Suscripcion',
        tope: 950,
        notas: 'Nube 50 + IA Pro 400 + Música 150 + Club+ 150 + Fitness App 200'
      },
      { grupo: 'Despensa', concepto: 'Despensa', categoriaTx: 'Despensa', tope: 3600 },
      { grupo: 'Extra préstamo', concepto: 'Extra al préstamo', categoriaTx: 'Extra préstamo', tope: 600 },
      { grupo: 'Discrecional', concepto: 'Social', categoriaTx: 'Social', tope: 900 },
      { grupo: 'Discrecional', concepto: 'Hogar', categoriaTx: 'Hogar', tope: 380 },
      { grupo: 'Discrecional', concepto: 'Transporte', categoriaTx: 'Transporte', tope: 300 },
      { grupo: 'Discrecional', concepto: 'Ocio', categoriaTx: 'Ocio', tope: 200 }
    ],
    transacciones
  };
}
