/**
 * Vista Landing Page (Inicio) con la jerarquía estricta solicitada:
 * 1. Saldo total de TDC (única excepción al filtro temporal de la quincena)
 * 2. Gasto total de la quincena
 * 3. Monto pendiente para gastos fijos de la quincena
 * + Tarjetas recomendadas, presupuesto del mes y últimos movimientos (solo lectura).
 */
import { formatMXN, formatShortDateES } from './finance-engine.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatQuincenaTag(qMode) {
  if (qMode === 'Q1') return 'Qna 1';
  if (qMode === 'Q2') return 'Qna 2';
  if (qMode === 'PER_ITEM') return 'Por ítem';
  return 'Ambas';
}

export function renderTxIcon(tipo) {
  if (tipo === 'Ingreso') {
    return `
      <span class="tx-icon income" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="19" x2="12" y2="5" />
          <polyline points="5 12 12 5 19 12" />
        </svg>
      </span>
    `;
  }
  if (tipo === 'Pago_tarjeta') {
    return `
      <span class="tx-icon payment" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="17 1 21 5 17 9" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <polyline points="7 23 3 19 7 15" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      </span>
    `;
  }
  return `
    <span class="tx-icon expense" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    </span>
  `;
}

function renderQuincenaMoodFace(pctTope, capPct) {
  let moodKey = 'happy';
  let caption = 'En rango';
  let ariaText = `Estatus: En rango (${capPct}% del tope)`;
  let faceSvg = `
    <svg class="mood-face-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19 28.5 Q23 23.2 27 28.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" />
      <path d="M37 28.5 Q41 23.2 45 28.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" />
      <circle class="mood-cheek" cx="16.5" cy="34.5" r="2.8" fill="currentColor" />
      <circle class="mood-cheek" cx="47.5" cy="34.5" r="2.8" fill="currentColor" />
      <path d="M21.5 37 Q32 47.5 42.5 37" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" />
    </svg>
  `;

  if (pctTope > 1) {
    moodKey = 'sad';
    caption = 'Excedido';
    ariaText = `Estatus: Tope excedido (${capPct}% del tope)`;
    faceSvg = `
      <svg class="mood-face-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17.5 23.5 Q22.5 21 27 19.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        <path d="M46.5 23.5 Q41.5 21 37 19.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="23.5" cy="29.5" r="2.6" fill="currentColor" />
        <circle cx="40.5" cy="29.5" r="2.6" fill="currentColor" />
        <path d="M23 44 Q32 36 41 44" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" />
        <path class="mood-tear" d="M48 26.5 C48 26.5 51.2 31 51.2 33 C51.2 34.7 49.8 36 48 36 C46.2 36 44.8 34.7 44.8 33 C44.8 31 48 26.5 48 26.5 Z" fill="currentColor" />
      </svg>
    `;
  } else if (pctTope >= 0.85) {
    moodKey = 'neutral';
    caption = 'Cerca';
    ariaText = `Estatus: Cerca del tope (${capPct}% del tope)`;
    faceSvg = `
      <svg class="mood-face-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 21.5 Q23 20 27.5 21.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        <path d="M36.5 20.5 Q41 18 46 20.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="23" cy="28.5" r="2.8" fill="currentColor" />
        <circle cx="41" cy="28.5" r="2.8" fill="currentColor" />
        <circle cx="22" cy="27.3" r="0.9" fill="#FFFFFF" opacity="0.7" />
        <circle cx="40" cy="27.3" r="0.9" fill="#FFFFFF" opacity="0.7" />
        <path d="M23.5 40.5 Q28 38.8 32 40.5 Q36 42.2 40.5 40.5" stroke="currentColor" stroke-width="3.1" stroke-linecap="round" />
      </svg>
    `;
  }

  return `
    <div class="velvet-mood-box mood-${moodKey}" role="img" aria-label="${escapeHtml(ariaText)}">
      <div class="velvet-mood-circle">
        <span class="mood-led" aria-hidden="true"></span>
        <span class="mood-glass-orb" aria-hidden="true">${faceSvg}</span>
      </div>
      <span class="velvet-mood-caption">${escapeHtml(caption)}</span>
    </div>
  `;
}

export function renderDashboardView(container, state, uiState, handlers) {
  const { tdc, quincena, fijos, presupuesto, quincenaInfo, vigenteScenario } = state;
  const fixedScope = uiState.fixedScope === 'mes' ? 'mes' : 'quincena';
  const budgetScope = uiState.budgetScope === 'quincena' ? 'quincena' : 'mes';
  const showTdcDetail = Boolean(uiState.showTdcDetail);
  const showFixedDetail = Boolean(uiState.showFixedDetail);
  const showAllBudget = Boolean(uiState.showAllBudget);

  const utilPct = Math.round(tdc.utilizacionGlobal * 1000) / 10;
  const quincenaCapPct = Math.round(quincena.pctTope * 100);
  const quincenaBarColor = quincena.pctTope > 1 ? 'danger' : (quincena.pctTope >= 0.85 ? 'warn' : 'info');

  const fixedAmount = fixedScope === 'mes' ? fijos.pendienteMes : fijos.pendienteQuincena;
  const activeCards = tdc.cards.filter((c) => c.saldoVivo > 0.01);
  const recommendedCards = tdc.cards.filter((c) => c.recommendedNow);
  const recentTxs = quincena.transacciones.slice(0, 5);

  const isBudgetQ = budgetScope === 'quincena';
  const scopedRows = (isBudgetQ
    ? presupuesto.rows.filter((r) => r.topeQuincena > 0 || r.gastoQuincena > 0)
    : presupuesto.rows
  )
    .slice()
    .sort((a, b) => (isBudgetQ ? b.pctQuincena - a.pctQuincena : b.pct - a.pct));

  const sparkBudget = scopedRows.slice(0, 5);
  const visibleBudgetRows = showAllBudget ? scopedRows : scopedRows.slice(0, 5);

  const totalBudgetCap = isBudgetQ ? presupuesto.totalTopeQuincena : presupuesto.totalTopeMes;
  const totalBudgetSpent = isBudgetQ ? presupuesto.totalGastoQuincena : presupuesto.totalGastoMes;
  const totalBudgetRemaining = totalBudgetCap - totalBudgetSpent;
  const activeOverCount = isBudgetQ ? presupuesto.excedidasQuincena.length : presupuesto.excedidas.length;
  const isDemo = Boolean(uiState.isDemo);
  const vigEval = vigenteScenario?.evaluacion || null;

  const covBadge = tdc.cobertura.cubreTotal
    ? `<span class="kpi-rank accent">Cubierto · +${escapeHtml(formatMXN(tdc.cobertura.margenTrasLiquidar))}</span>`
    : `<span class="kpi-rank danger">Falta · ${escapeHtml(formatMXN(tdc.cobertura.margenTrasLiquidar))}</span>`;

  const daysText = quincena.diasRestantes !== null
    ? `${quincena.diasRestantes} día${quincena.diasRestantes === 1 ? '' : 's'} para nómina`
    : quincenaInfo.paydayText;

  container.innerHTML = `
    ${isDemo ? `
      <div class="demo-banner">
        <div class="demo-banner-text">
          <span class="status-dot pending"></span>
          <span><strong>Modo Demo</strong> · Conecta tu hoja LifeOS en ⚙️ para ver tus cifras reales</span>
        </div>
        <button type="button" class="btn-pill" id="btn-demo-connect" style="min-height:32px;padding:4px 12px;white-space:nowrap;">Conectar</button>
      </div>
    ` : ''}

    ${vigenteScenario ? `
      <div class="vigente-banner">
        <div class="vigente-banner-text">
          <span class="status-dot ok"></span>
          <div style="min-width:0;">
            <div><strong>Escenario vigente:</strong> ${escapeHtml(vigenteScenario.nombre)}</div>
            <div style="font-size:11px;color:var(--text-secondary);">
              Presupuesto ${escapeHtml(formatMXN(vigEval.presupuestoTotal, { decimals: 0 }))}/mes${vigEval.ahorroTotal > 0 ? ` · Meta ahorro ${escapeHtml(formatMXN(vigEval.ahorroTotal, { decimals: 0 }))}` : ''}
            </div>
          </div>
        </div>
        <button type="button" class="btn-pill" data-goto="escenarios" style="min-height:32px;padding:4px 12px;white-space:nowrap;">Editar</button>
      </div>
    ` : ''}

    <!-- 1. HERO: SALDO TOTAL DE TDC (SIN FILTRO QUINCENAL) -->
    <section class="card hero-tdc" aria-label="Saldo total de tarjetas de crédito">
      <div class="kpi-header">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge mint" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <line x1="2" y1="10" x2="22" y2="10" />
              <line x1="6" y1="15" x2="10" y2="15" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">1 · Saldo total TDC</p>
            <p class="kpi-subline">Total actual · sin filtro quincenal</p>
          </div>
        </div>
        ${covBadge}
      </div>

      <div class="hero-amount-lg tabular">${escapeHtml(formatMXN(tdc.saldoTotal))}</div>

      <p class="kpi-subline tabular">
        Uso global ${utilPct.toFixed(1)}% de ${escapeHtml(formatMXN(tdc.limiteTotal, { decimals: 0 }))}
        · Disponible ${escapeHtml(formatMXN(tdc.disponibleTotal, { decimals: 0 }))}
      </p>

      <div class="progress-track" aria-hidden="true">
        <div class="progress-fill ${utilPct > 30 ? 'warn' : ''}" style="width:${Math.min(100, utilPct)}%"></div>
      </div>

      <button type="button" class="expand-btn" id="toggle-tdc-detail" aria-expanded="${showTdcDetail}">
        <span>${activeCards.length} tarjeta${activeCards.length === 1 ? '' : 's'} con saldo actual</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
      </button>

      <div class="collapse-list ${showTdcDetail ? '' : 'hidden'}" id="tdc-detail-list">
        ${activeCards.length === 0
          ? '<div class="mini-row"><span>Todas tus tarjetas están en $0.00</span><span class="status-dot ok"></span></div>'
          : activeCards.map((c) => `
            <div class="mini-row">
              <div class="mini-row-left">
                <span class="status-dot ${c.recommendedNow ? 'ok' : 'pending'}"></span>
                <span><strong>${escapeHtml(c.nombre)}</strong> · Corte día ${c.diaCorte}</span>
              </div>
              <span class="tabular"><strong>${escapeHtml(formatMXN(c.saldoVivo))}</strong></span>
            </div>
          `).join('')}
      </div>
    </section>

    <!-- 2. HERO SECUNDARIO: GASTO TOTAL DE LA QUINCENA -->
    <section class="card" aria-label="Gasto total de la quincena">
      <div class="kpi-header">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge magenta" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">2 · Gasto total de la quincena</p>
            <p class="kpi-subline">${escapeHtml(quincenaInfo.rangeText)} · ${escapeHtml(daysText)}</p>
          </div>
        </div>
        <span class="kpi-rank ${quincena.pctTope > 1 ? 'danger' : 'info'}">${quincenaCapPct}% del tope</span>
      </div>

      <div class="velvet-kpi-split">
        <div class="velvet-kpi-split-main">
          <div class="hero-amount-md tabular">${escapeHtml(formatMXN(quincena.gastoTotal))}</div>
          <p class="kpi-subline tabular">
            Bolsillo: ${escapeHtml(formatMXN(quincena.gastoBolsillo))} vs ref. ${escapeHtml(formatMXN(quincena.topeQuincenalReferencia, { decimals: 0 }))}
          </p>
        </div>
        ${renderQuincenaMoodFace(quincena.pctTope, quincenaCapPct)}
      </div>

      <div class="chip-row">
        <div class="stat-chip">
          <span class="stat-chip-label">Crédito</span>
          <span class="stat-chip-val tabular" style="color:var(--cyan-bright);">${escapeHtml(formatMXN(quincena.gastoCredito))}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Débito</span>
          <span class="stat-chip-val tabular" style="color:var(--accent-bright);">${escapeHtml(formatMXN(quincena.gastoDebito))}</span>
        </div>
        ${quincena.gastoVales > 0 ? `
          <div class="stat-chip">
            <span class="stat-chip-label">Vales</span>
            <span class="stat-chip-val tabular" style="color:var(--warn);">${escapeHtml(formatMXN(quincena.gastoVales))}</span>
          </div>
        ` : ''}
      </div>

      <div class="progress-track" aria-hidden="true">
        <div class="progress-fill ${quincenaBarColor}" style="width:${Math.min(100, quincenaCapPct)}%"></div>
      </div>
    </section>

    <!-- 3. TERCER KPI: MONTO PENDIENTE PARA GASTOS FIJOS DE LA QUINCENA -->
    <section class="card" aria-label="Pendiente para gastos fijos">
      <div class="kpi-header">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge violet" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="3" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">3 · Pendiente gastos fijos</p>
            <p class="kpi-subline">
              ${fijos.itemsPendientes === 0
                ? 'Compromisos de la quincena cubiertos'
                : `${fijos.itemsPendientes} concepto${fijos.itemsPendientes === 1 ? '' : 's'} por cubrir`}
            </p>
          </div>
        </div>
        <div class="seg-control" role="group" aria-label="Alcance de gastos fijos">
          <button type="button" class="seg-btn ${fixedScope === 'quincena' ? 'active' : ''}" data-fixed-scope="quincena">Quincena</button>
          <button type="button" class="seg-btn ${fixedScope === 'mes' ? 'active' : ''}" data-fixed-scope="mes">Mes</button>
        </div>
      </div>

      <div class="hero-amount-sm tabular">${escapeHtml(formatMXN(fixedAmount))}</div>

      <button type="button" class="expand-btn" id="toggle-fixed-detail" aria-expanded="${showFixedDetail}">
        <span>Ver desglose de gastos fijos (${fijos.items.length})</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
      </button>

      <div class="collapse-list ${showFixedDetail ? '' : 'hidden'}" id="fixed-detail-list">
        ${fijos.items.map((item) => {
          const pend = fixedScope === 'mes' ? item.pendienteMes : item.pendienteQuincena;
          const pag = fixedScope === 'mes' ? item.pagadoMes : item.pagadoQuincena;
          const scheduledOtherQ = fixedScope === 'quincena'
            && state.selectedQuincena.q === 1
            && item.cadencia === 'Q2'
            && item.pendienteMes > 0.01;
          const isOk = pend <= 0.01 && !scheduledOtherQ;
          const subHtml = Array.isArray(item.subItems) && item.subItems.length > 0
            ? `
              <div style="margin-left:14px;padding-left:10px;border-left:2px solid var(--border);display:flex;flex-direction:column;gap:5px;">
                ${item.subItems.map((sub) => {
                  const subPend = fixedScope === 'mes' ? sub.pendienteMes : sub.pendienteQuincena;
                  const subOtherQ = fixedScope === 'quincena' && state.selectedQuincena.q === 1 && sub.quincena === 'Q2' && sub.pendienteMes > 0.01;
                  const subOk = subPend <= 0.01 && !subOtherQ;
                  let rightTxt = formatMXN(subPend);
                  let rightColor = 'var(--warn)';
                  if (subOtherQ) {
                    rightTxt = `Prog. Qna 2 (${formatMXN(sub.monto, { decimals: 0 })})`;
                    rightColor = 'var(--text-muted)';
                  } else if (subOk) {
                    rightTxt = 'Cubierto';
                    rightColor = 'var(--accent-bright)';
                  }
                  return `
                    <div class="mini-row" style="padding:6px 9px;font-size:12.5px;">
                      <div class="mini-row-left">
                        <span class="status-dot ${subOk ? 'ok' : (subOtherQ ? 'info' : 'pending')}"></span>
                        <span>${escapeHtml(sub.nombre)} <span style="font-size:10.5px;color:var(--text-muted);">(${escapeHtml(formatQuincenaTag(sub.quincena))})</span></span>
                      </div>
                      <span class="tabular" style="font-weight:700;color:${rightColor};">${escapeHtml(rightTxt)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            `
            : '';

          let mainRightTxt = isOk ? 'Cubierto' : formatMXN(pend);
          let mainRightColor = isOk ? 'var(--accent-bright)' : 'var(--warn)';
          if (scheduledOtherQ) {
            mainRightTxt = `Prog. Qna 2 (${formatMXN(item.pendienteMes, { decimals: 0 })})`;
            mainRightColor = 'var(--text-muted)';
          }

          return `
            <div class="mini-row">
              <div class="mini-row-left">
                <span class="status-dot ${isOk ? 'ok' : (scheduledOtherQ ? 'info' : 'pending')}"></span>
                <div>
                  <strong>${escapeHtml(item.nombre)}</strong>
                  ${item.cadencia !== 'PER_ITEM' ? `<span class="q-tag">${escapeHtml(formatQuincenaTag(item.cadencia))}</span>` : ''}
                  <div style="font-size:11px;color:var(--text-muted);">Pagado: ${escapeHtml(formatMXN(pag))}</div>
                </div>
              </div>
              <span class="tabular" style="font-weight:700;color:${mainRightColor};">
                ${escapeHtml(mainRightTxt)}
              </span>
            </div>
            ${subHtml}
          `;
        }).join('')}
      </div>
    </section>

    <!-- TARJETAS RECOMENDADAS ESTA QUINCENA -->
    <div>
      <div class="section-title">
        <span>Tarjetas para usar esta quincena</span>
        <button type="button" class="btn-text" style="font-size:12.5px;min-height:auto;padding:2px 4px;" data-goto="tarjetas">Ver todas</button>
      </div>
      <div class="pill-strip">
        ${recommendedCards.map((c) => `
          <div class="card-pill">
            <span class="status-dot ok"></span>
            <span>${escapeHtml(c.nombre)}</span>
            <span class="pill-cut">Corte ${c.diaCorte}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- PRESUPUESTO DEL MES / QUINCENA -->
    <section class="card">
      <div class="kpi-header" style="margin-bottom:12px;">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge cyan" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">Semáforo presupuesto</p>
            <p class="kpi-subline">${isBudgetQ ? `Programado para Qna ${state.selectedQuincena.q}` : 'Categorías de mayor consumo'}</p>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
          <span class="kpi-rank ${activeOverCount > 0 ? 'danger' : 'accent'}">
            ${activeOverCount > 0 ? `${activeOverCount} excedida(s)` : 'En rango'}
          </span>
          <div class="seg-control" role="group" aria-label="Alcance del presupuesto">
            <button type="button" class="seg-btn ${isBudgetQ ? 'active' : ''}" data-budget-scope="quincena">Qna ${state.selectedQuincena.q}</button>
            <button type="button" class="seg-btn ${!isBudgetQ ? 'active' : ''}" data-budget-scope="mes">Mes</button>
          </div>
        </div>
      </div>

      ${sparkBudget.length > 0 ? `
        <div class="velvet-spark-bars" aria-hidden="true">
          ${sparkBudget.map((b) => {
            const pctRaw = isBudgetQ ? b.pctQuincena : b.pct;
            const pct = Math.round(pctRaw * 100);
            const cls = pctRaw > 1 ? 'danger' : (pctRaw >= 0.85 ? 'warn' : '');
            const h = Math.max(10, Math.min(100, pct));
            return `
              <div class="spark-col">
                <span class="spark-pct tabular">${pct}%</span>
                <div class="spark-track">
                  <div class="spark-fill ${cls}" style="height:${h}%"></div>
                </div>
                <span class="spark-name">${escapeHtml(b.concepto)}</span>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="budget-summary-strip">
        <div class="budget-summary-box">
          <span class="budget-summary-lbl">${isBudgetQ ? `Ejercido en Qna ${state.selectedQuincena.q}` : 'Ejercido del mes'}</span>
          <span class="budget-summary-val tabular">${escapeHtml(formatMXN(totalBudgetSpent, { decimals: 0 }))}</span>
          <span class="budget-summary-sub tabular">de ${escapeHtml(formatMXN(totalBudgetCap, { decimals: 0 }))}</span>
        </div>
        <div class="budget-summary-box">
          <span class="budget-summary-lbl">${totalBudgetRemaining >= 0 ? (isBudgetQ ? `Disponible Qna ${state.selectedQuincena.q}` : 'Disponible del mes') : (isBudgetQ ? `Excedente Qna ${state.selectedQuincena.q}` : 'Excedente del mes')}</span>
          <span class="budget-summary-val tabular" style="color:${totalBudgetRemaining >= 0 ? 'var(--accent-bright)' : 'var(--danger)'};">
            ${escapeHtml(formatMXN(Math.abs(totalBudgetRemaining), { decimals: 0 }))}
          </span>
          <span class="budget-summary-sub">${scopedRows.length} categoría${scopedRows.length === 1 ? '' : 's'} activa${scopedRows.length === 1 ? '' : 's'}</span>
        </div>
      </div>

      ${vigEval && vigEval.ahorroTotal > 0 ? `
        <div class="vigente-saving-note tabular">
          <span>Meta de ahorro (${escapeHtml(vigenteScenario.nombre)})</span>
          <strong>${escapeHtml(formatMXN(isBudgetQ ? (state.selectedQuincena.q === 1 ? vigEval.desgloseQuincenas.q1.ahorro : vigEval.desgloseQuincenas.q2.ahorro) : vigEval.ahorroTotal, { decimals: 0 }))}${isBudgetQ ? ' / qna' : ' / mes'}</strong>
        </div>
      ` : ''}

      <div class="budget-ledger">
        ${visibleBudgetRows.length === 0
          ? '<div class="empty-state">Sin conceptos programados para esta quincena.</div>'
          : visibleBudgetRows.map((b) => {
            const disp = Number(isBudgetQ ? b.disponibleQuincena : b.disponible) || 0;
            const spent = isBudgetQ ? b.gastoQuincena : b.gastoReal;
            const cap = isBudgetQ ? b.topeQuincena : b.tope;
            const pctVal = isBudgetQ ? b.pctQuincena : b.pct;
            const isOver = disp < -0.01;
            const isAtLimit = disp >= -0.01 && disp <= 0.01;
            const isWarn = !isOver && (isAtLimit || pctVal >= 0.85);
            const dotCls = isOver ? 'danger' : (isWarn ? 'pending' : 'ok');
            const pillCls = isOver ? 'danger' : (isWarn ? 'warn' : 'ok');
            let pillText = `Restan ${formatMXN(disp, { decimals: 0 })}`;
            if (isOver) {
              pillText = `Exced. +${formatMXN(Math.abs(disp), { decimals: 0 })}`;
            } else if (isAtLimit) {
              pillText = 'Al límite';
            }

            const budgetSubHtml = Array.isArray(b.subItems) && b.subItems.length > 0
              ? `
                <div class="budget-sub-list">
                  ${b.subItems.map((sub) => {
                    const otherQ = isBudgetQ && (
                      (state.selectedQuincena.q === 1 && sub.quincena === 'Q2') ||
                      (state.selectedQuincena.q === 2 && sub.quincena === 'Q1')
                    );
                    const subSpent = isBudgetQ ? sub.gastoQuincena : sub.gastoMes;
                    const subCap = isBudgetQ ? sub.topeQuincena : sub.topeMes;
                    const subDisp = isBudgetQ ? sub.disponibleQuincena : sub.disponibleMes;

                    let sDot = 'pending';
                    let sPillCls = 'warn';
                    let sPillTxt = `Restan ${formatMXN(subDisp, { decimals: 0 })}`;
                    let sSubLine = `Gastado ${formatMXN(subSpent, { decimals: 0 })} · Tope ${formatMXN(subCap, { decimals: 0 })}`;

                    if (otherQ && subSpent <= 0.01) {
                      sDot = 'info';
                      sPillCls = 'info';
                      sPillTxt = `Prog. ${formatQuincenaTag(sub.quincena)} (${formatMXN(sub.topeMes, { decimals: 0 })})`;
                      sSubLine = `Programada en ${formatQuincenaTag(sub.quincena)}`;
                    } else if (subDisp < -0.01) {
                      sDot = 'danger';
                      sPillCls = 'danger';
                      sPillTxt = `Exced. +${formatMXN(Math.abs(subDisp), { decimals: 0 })}`;
                    } else if (subCap > 0 && subDisp <= 0.01) {
                      sDot = 'ok';
                      sPillCls = 'ok';
                      sPillTxt = 'Cubierto';
                    } else if (!isBudgetQ && subSpent <= 0.01) {
                      sDot = 'pending';
                      sPillCls = 'warn';
                      sPillTxt = `Pend. ${formatMXN(subDisp, { decimals: 0 })}`;
                    }

                    return `
                      <div class="budget-sub-row">
                        <div class="budget-ledger-left">
                          <span class="status-dot ${sDot}"></span>
                          <div style="min-width:0;">
                            <div class="budget-sub-name">
                              ${escapeHtml(sub.nombre)}
                              <span class="q-tag">${escapeHtml(formatQuincenaTag(sub.quincena))}</span>
                            </div>
                            <div class="budget-ledger-sub tabular">${escapeHtml(sSubLine)}</div>
                          </div>
                        </div>
                        <span class="budget-rem-pill tabular ${sPillCls}">${escapeHtml(sPillTxt)}</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              `
              : '';

            return `
              <div class="budget-ledger-row">
                <div class="budget-ledger-left">
                  <span class="status-dot ${dotCls}"></span>
                  <div style="min-width:0;">
                    <div class="budget-ledger-name">
                      ${escapeHtml(b.concepto)}
                      <span class="q-tag">${escapeHtml(formatQuincenaTag(b.quincena))}</span>
                    </div>
                    <div class="budget-ledger-sub tabular">
                      Gastado ${escapeHtml(formatMXN(spent, { decimals: 0 }))} · Tope ${escapeHtml(formatMXN(cap, { decimals: 0 }))}
                    </div>
                  </div>
                </div>
                <span class="budget-rem-pill tabular ${pillCls}">${escapeHtml(pillText)}</span>
              </div>
              ${budgetSubHtml}
            `;
          }).join('')}
      </div>

      ${scopedRows.length > 5 ? `
        <button type="button" class="expand-btn" id="toggle-all-budget" aria-expanded="${showAllBudget}">
          <span>${showAllBudget ? 'Ver solo top 5' : `Ver todas las categorías (${scopedRows.length})`}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
        </button>
      ` : ''}
    </section>

    <!-- ÚLTIMOS MOVIMIENTOS (SOLO LECTURA) -->
    <section class="card">
      <div class="kpi-header" style="margin-bottom:12px;">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge amber" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">Últimos movimientos</p>
            <p class="kpi-subline">Quincena activa · solo lectura</p>
          </div>
        </div>
        <button type="button" class="btn-text" style="font-size:12.5px;min-height:auto;padding:4px 6px;" data-goto="movimientos">Ver todos</button>
      </div>
      <div class="tx-list">
        ${recentTxs.length === 0
          ? '<div class="empty-state">Sin movimientos registrados en esta quincena.</div>'
          : recentTxs.map((tx) => {
            const cls = tx.tipo === 'Ingreso' ? 'income' : (tx.tipo === 'Pago_tarjeta' ? 'payment' : '');
            const prefix = tx.tipo === 'Ingreso' ? '+' : (tx.tipo === 'Pago_tarjeta' ? '⇄ ' : '-');
            return `
              <div class="tx-item">
                ${renderTxIcon(tx.tipo)}
                <div class="tx-main">
                  <div class="tx-name">${escapeHtml(tx.concepto || tx.categoria || 'Movimiento')}</div>
                  <div class="tx-meta">
                    <span>${escapeHtml(formatShortDateES(tx.fechaBudgetISO))}</span>
                    <span>·</span>
                    <span>${escapeHtml(tx.cuenta)}</span>
                    ${tx.categoria ? `<span>· ${escapeHtml(tx.categoria)}</span>` : ''}
                  </div>
                </div>
                <div class="tx-amount tabular ${cls}">${prefix}${escapeHtml(formatMXN(tx.monto))}</div>
              </div>
            `;
          }).join('')}
      </div>
    </section>
  `;

  container.querySelector('#btn-demo-connect')?.addEventListener('click', () => {
    handlers.onOpenSettings?.();
  });

  container.querySelector('#toggle-tdc-detail')?.addEventListener('click', () => {
    handlers.onToggleTdcDetail();
  });

  container.querySelector('#toggle-fixed-detail')?.addEventListener('click', () => {
    handlers.onToggleFixedDetail();
  });

  container.querySelectorAll('[data-fixed-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onChangeFixedScope(btn.dataset.fixedScope);
    });
  });

  container.querySelectorAll('[data-budget-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onChangeBudgetScope?.(btn.dataset.budgetScope);
    });
  });

  container.querySelector('#toggle-all-budget')?.addEventListener('click', () => {
    handlers.onToggleAllBudget?.();
  });

  container.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onNavigate(btn.dataset.goto);
    });
  });
}
