/**
 * Google Apps Script Web App de SOLO LECTURA para LifeOS.
 *
 * INSTRUCCIONES (PROYECTO INDEPENDIENTE — SIN TOCAR TU LIFEOS ACTUAL):
 * 1. Entra a https://script.google.com y haz clic en "Nuevo proyecto".
 *    (IMPORTANTE: NO reemplaces tu Code.gs actual dentro de LifeOS para no
 *    afectar tu Atajo de iPhone ni tus automatizaciones existentes.)
 * 2. Pega este código en Code.gs y guarda el proyecto.
 * 3. En Configuración del proyecto -> Propiedades de la secuencia de comandos,
 *    agrega estas dos propiedades:
 *      - API_TOKEN:      (inventa una clave secreta larga y privada)
 *      - SPREADSHEET_ID: (el ID de tu libro LifeOS en Drive, entre /d/ y /edit)
 * 4. Implementar -> Nueva implementación -> Tipo: Aplicación web
 *      - Ejecutar como: Yo
 *      - Quién tiene acceso: Cualquier usuario
 * 5. Copia la URL /exec y pégala junto con tu API_TOKEN en ⚙️ Configuración de la PWA.
 *
 * NOTA: Este script solo expone doGet (solo lectura). No modifica ni escribe filas.
 */

function doGet(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var tokenExpected = props.getProperty('API_TOKEN');
    var tokenProvided = (e && e.parameter && e.parameter.token) ? String(e.parameter.token).trim() : '';

    if (!tokenExpected) {
      return jsonResponse({ error: 'Falta configurar API_TOKEN en Script Properties.' });
    }
    if (!tokenProvided || tokenProvided !== tokenExpected) {
      return jsonResponse({ error: 'Token inválido o no autorizado.' });
    }

    var spreadsheetId = props.getProperty('SPREADSHEET_ID');
    var ss = spreadsheetId
      ? SpreadsheetApp.openById(String(spreadsheetId).trim())
      : SpreadsheetApp.getActiveSpreadsheet();

    if (!ss) {
      return jsonResponse({ error: 'Falta configurar SPREADSHEET_ID en Script Properties.' });
    }

    var tz = ss.getSpreadsheetTimeZone() || 'America/Mexico_City';

    var payload = {
      source: 'live',
      generatedAt: new Date().toISOString(),
      timeZone: tz,
      reglas: readReglas_(ss),
      tarjetas: readTarjetas_(ss),
      presupuesto: readPresupuesto_(ss),
      transacciones: readTransacciones_(ss, tz)
    };

    return jsonResponse(payload);
  } catch (err) {
    return jsonResponse({ error: 'Error interno en Apps Script: ' + (err && err.message ? err.message : String(err)) });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function toNum_(val) {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    var n = Number(val.replace(/[$,\s]/g, ''));
    return isFinite(n) ? n : 0;
  }
  return 0;
}

function formatDate_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, tz, 'yyyy-MM-dd');
  }
  return '';
}

function formatDateTime_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, "yyyy-MM-dd'T'HH:mm:ss");
  }
  var d = formatDate_(val, tz);
  return d ? d + 'T00:00:00' : '';
}

function readReglas_(ss) {
  var sheet = ss.getSheetByName('Reglas financieras');
  var out = {
    topeMensual: 0,
    rentaQ1: 0,
    prestamoQuincena: 0,
    gasolina: 0,
    gym: 0,
    telefonia: 0,
    suscripcion: 0,
    despensaMinima: 0,
    despensaMaxima: 0,
    valesMensuales: 0,
    extraPrestamo: 0,
    nominaEstimada: 0,
    efectivoAdicional: 0,
    saldoConciliado: 0,
    ultimaFilaConciliada: 0
  };
  if (!sheet) return out;

  var rows = sheet.getRange(1, 1, Math.min(sheet.getLastRow(), 30), 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var label = String(rows[i][0] || '').trim().toLowerCase();
    var val = rows[i][1];
    if (!label) continue;

    if (label.indexOf('tope mensual') === 0) out.topeMensual = toNum_(val);
    else if (label.indexOf('renta q1') === 0) out.rentaQ1 = toNum_(val);
    else if (label.indexOf('préstamo por quincena') === 0 || label.indexOf('prestamo por quincena') === 0) out.prestamoQuincena = toNum_(val);
    else if (label === 'gasolina') out.gasolina = toNum_(val);
    else if (label === 'gym') out.gym = toNum_(val);
    else if (label.indexOf('telefonia') === 0 || label.indexOf('telefonía') === 0) out.telefonia = toNum_(val);
    else if (label.indexOf('suscripcion') === 0 || label.indexOf('suscripción') === 0) out.suscripcion = toNum_(val);
    else if (label.indexOf('despensa mínima') === 0 || label.indexOf('despensa minima') === 0) out.despensaMinima = toNum_(val);
    else if (label.indexOf('despensa máxima') === 0 || label.indexOf('despensa maxima') === 0) out.despensaMaxima = toNum_(val);
    else if (label.indexOf('vales mensuales') === 0) out.valesMensuales = toNum_(val);
    else if (label.indexOf('extra al préstamo') === 0 || label.indexOf('extra al prestamo') === 0) out.extraPrestamo = toNum_(val);
    else if (label.indexOf('nómina próxima') === 0 || label.indexOf('nomina proxima') === 0) out.nominaEstimada = toNum_(val);
    else if (label.indexOf('efectivo adicional') === 0) out.efectivoAdicional = toNum_(val);
    else if (label.indexOf('saldo conciliado') === 0) out.saldoConciliado = toNum_(val);
    else if (label.indexOf('última fila conciliada') === 0 || label.indexOf('ultima fila conciliada') === 0) out.ultimaFilaConciliada = toNum_(val);
  }
  return out;
}

function readTarjetas_(ss) {
  var sheet = ss.getSheetByName('Tarjetas');
  if (!sheet) return [];

  var rows = sheet.getRange(9, 2, 15, 10).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var nombre = String(rows[i][0] || '').trim();
    if (!nombre) break;
    list.push({
      nombre: nombre,
      diaCorte: toNum_(rows[i][1]),
      usarQuincena: String(rows[i][2] || '').trim(),
      limite: toNum_(rows[i][3]),
      saldoActual: toNum_(rows[i][4]),
      saldoTXS: toNum_(rows[i][5]),
      disponible: toNum_(rows[i][6]),
      estadoConciliacion: String(rows[i][9] || '').trim()
    });
  }
  return list;
}

function readPresupuesto_(ss) {
  var calc = ss.getSheetByName('Calc_Presupuesto');
  var pres = ss.getSheetByName('Presupuesto');
  var out = [];
  var notesByConcept = {};

  if (pres) {
    var noteRows = pres.getRange(14, 3, 18, 8).getValues();
    for (var n = 0; n < noteRows.length; n++) {
      var nConcept = String(noteRows[n][0] || '').trim();
      var nText = String(noteRows[n][7] || '').trim();
      if (nConcept && nText) {
        notesByConcept[nConcept.toLowerCase()] = nText;
      }
    }
  }

  if (calc) {
    var rows = calc.getRange(4, 1, 25, 4).getValues();
    for (var i = 0; i < rows.length; i++) {
      var concepto = String(rows[i][0] || '').trim();
      var categoriaTx = String(rows[i][1] || '').trim();
      var tope = toNum_(rows[i][2]);
      if (!concepto) break;
      if (tope <= 0) continue;

      var grupo = 'Discrecional';
      if (['Renta', 'Prestamo', 'Gasolina', 'Gym', 'Telefonia', 'Suscripcion'].indexOf(categoriaTx) >= 0) {
        grupo = 'Fijos';
      } else if (categoriaTx === 'Despensa') {
        grupo = 'Despensa';
      } else if (categoriaTx === 'Extra préstamo') {
        grupo = 'Extra préstamo';
      }

      out.push({
        grupo: grupo,
        concepto: concepto,
        categoriaTx: categoriaTx || concepto,
        tope: tope,
        gastoReal: toNum_(rows[i][3]),
        notas: notesByConcept[concepto.toLowerCase()] || ''
      });
    }
  } else if (pres) {
    var pRows = pres.getRange(14, 2, 18, 9).getValues();
    for (var j = 0; j < pRows.length; j++) {
      var grp = String(pRows[j][0] || '').trim();
      var conc = String(pRows[j][1] || '').trim();
      if (!conc || conc.indexOf('Subtotal') === 0 || conc.indexOf('TOTAL') === 0) continue;
      out.push({
        grupo: grp || 'Otros',
        concepto: conc,
        categoriaTx: conc,
        tope: toNum_(pRows[j][2]),
        gastoReal: toNum_(pRows[j][3]),
        notas: String(pRows[j][8] || '').trim()
      });
    }
  }
  return out;
}

function readTransacciones_(ss, tz) {
  var sheet = ss.getSheetByName('Transacciones');
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, 12).getValues();
  var list = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && !row[1]) continue;
    var fechaISO = formatDate_(row[0], tz);
    if (!fechaISO) continue;

    list.push({
      rowIndex: i + 2,
      fechaISO: fechaISO,
      fechaBudgetISO: fechaISO,
      fechaTime: formatDateTime_(row[0], tz),
      concepto: String(row[1] || '').trim(),
      monto: toNum_(row[2]),
      tipo: String(row[3] || '').trim(),
      cuenta: String(row[4] || '').trim(),
      categoria: String(row[5] || '').trim(),
      notas: String(row[6] || '').trim(),
      metodo: String(row[11] || '').trim()
    });
  }
  return list;
}
