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

export function renderDashboardView(container, state, uiState, handlers) {
  const { tdc, quincena, fijos, presupuesto, quincenaInfo } = state;
  const fixedScope = uiState.fixedScope === 'mes' ? 'mes' : 'quincena';
  const showTdcDetail = Boolean(uiState.showTdcDetail);
  const showFixedDetail = Boolean(uiState.showFixedDetail);

  const utilPct = Math.round(tdc.utilizacionGlobal * 1000) / 10;
  const quincenaCapPct = Math.round(quincena.pctTope * 100);
  const quincenaBarColor = quincena.pctTope > 1 ? 'danger' : (quincena.pctTope >= 0.85 ? 'warn' : 'info');

  const fixedAmount = fixedScope === 'mes' ? fijos.pendienteMes : fijos.pendienteQuincena;
  const activeCards = tdc.cards.filter((c) => c.saldoVivo > 0.01);
  const recommendedCards = tdc.cards.filter((c) => c.recommendedNow);
  const recentTxs = quincena.transacciones.slice(0, 5);
  const highlightBudget = presupuesto.rows
    .slice()
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5);
  const isDemo = Boolean(uiState.isDemo);

  const covBadge = tdc.cobertura.cubreTotal
    ? `<span class="kpi-rank accent">Cubierto · +${escapeHtml(formatMXN(tdc.cobertura.margenTrasLiquidar))}</span>`
    : `<span class="kpi-rank danger">Falta · ${escapeHtml(formatMXN(tdc.cobertura.margenTrasLiquidar))}</span>`;

  const daysText = quincena.diasRestantes !== null
    ? `${quincena.diasRestantes} día${quincena.diasRestantes === 1 ? '' : 's'} para nómina`
    : quincenaInfo.paydayText;

  container.innerHTML = `
    ${isDemo ? `
      <div class="mini-row" style="border-color:rgba(245,158,11,0.35);background:var(--warn-soft);padding:10px 12px;">
        <div class="mini-row-left" style="font-size:12.5px;color:var(--text);">
          <span class="status-dot pending"></span>
          <span><strong>Modo Demo (datos ficticios)</strong> · Conecta tu hoja LifeOS en ⚙️ para ver tus cifras reales</span>
        </div>
        <button type="button" class="btn-pill" id="btn-demo-connect" style="min-height:32px;padding:4px 10px;white-space:nowrap;">Conectar</button>
      </div>
    ` : ''}

    <!-- 1. HERO: SALDO TOTAL DE TDC (SIN FILTRO QUINCENAL) -->
    <section class="card hero-tdc" aria-label="Saldo total de tarjetas de crédito">
      <div class="kpi-header">
        <div>
          <p class="kpi-label">1 · Saldo total TDC</p>
          <p class="kpi-subline">Total actual · sin filtro quincenal</p>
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
        <div>
          <p class="kpi-label">2 · Gasto total de la quincena</p>
          <p class="kpi-subline">${escapeHtml(quincenaInfo.rangeText)} · ${escapeHtml(daysText)}</p>
        </div>
        <span class="kpi-rank ${quincena.pctTope > 1 ? 'danger' : 'info'}">${quincenaCapPct}% del tope</span>
      </div>

      <div class="hero-amount-md tabular">${escapeHtml(formatMXN(quincena.gastoTotal))}</div>

      <div class="chip-row">
        <div class="stat-chip">
          <span class="stat-chip-label">Crédito</span>
          <span class="stat-chip-val tabular">${escapeHtml(formatMXN(quincena.gastoCredito))}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Débito</span>
          <span class="stat-chip-val tabular">${escapeHtml(formatMXN(quincena.gastoDebito))}</span>
        </div>
        ${quincena.gastoVales > 0 ? `
          <div class="stat-chip">
            <span class="stat-chip-label">Vales</span>
            <span class="stat-chip-val tabular">${escapeHtml(formatMXN(quincena.gastoVales))}</span>
          </div>
        ` : ''}
      </div>

      <div class="progress-track" aria-hidden="true">
        <div class="progress-fill ${quincenaBarColor}" style="width:${Math.min(100, quincenaCapPct)}%"></div>
      </div>
      <p class="kpi-subline tabular" style="margin-top:6px;">
        Gasto de bolsillo: ${escapeHtml(formatMXN(quincena.gastoBolsillo))} vs referencia ${escapeHtml(formatMXN(quincena.topeQuincenalReferencia, { decimals: 0 }))}
      </p>
    </section>

    <!-- 3. TERCER KPI: MONTO PENDIENTE PARA GASTOS FIJOS DE LA QUINCENA -->
    <section class="card" aria-label="Pendiente para gastos fijos">
      <div class="kpi-header">
        <div>
          <p class="kpi-label">3 · Pendiente gastos fijos</p>
          <p class="kpi-subline">
            ${fijos.itemsPendientes === 0
              ? 'Compromisos de la quincena cubiertos'
              : `${fijos.itemsPendientes} concepto${fijos.itemsPendientes === 1 ? '' : 's'} por cubrir`}
          </p>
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
          const isOk = pend <= 0.01;
          const subHtml = Array.isArray(item.subItems) && item.subItems.length > 0
            ? `
              <div style="margin-left:14px;padding-left:10px;border-left:2px solid var(--border);display:flex;flex-direction:column;gap:5px;">
                ${item.subItems.map((sub) => {
                  const subPend = fixedScope === 'mes' ? sub.pendienteMes : sub.pendienteQuincena;
                  const scheduledOtherQ = fixedScope === 'quincena' && state.selectedQuincena.q === 1 && sub.quincena === 'Q2' && sub.pendienteMes > 0.01;
                  const subOk = subPend <= 0.01 && !scheduledOtherQ;
                  let rightTxt = formatMXN(subPend);
                  let rightColor = 'var(--warn)';
                  if (scheduledOtherQ) {
                    rightTxt = `Prog. Q2 (${formatMXN(sub.monto, { decimals: 0 })})`;
                    rightColor = 'var(--text-muted)';
                  } else if (subOk) {
                    rightTxt = 'Cubierto';
                    rightColor = 'var(--accent-bright)';
                  }
                  return `
                    <div class="mini-row" style="padding:6px 9px;font-size:12.5px;">
                      <div class="mini-row-left">
                        <span class="status-dot ${subOk ? 'ok' : (scheduledOtherQ ? 'danger' : 'pending')}" style="${scheduledOtherQ ? 'background:var(--info);' : ''}"></span>
                        <span>${escapeHtml(sub.nombre)} <span style="font-size:10.5px;color:var(--text-muted);">(${escapeHtml(sub.quincena)})</span></span>
                      </div>
                      <span class="tabular" style="font-weight:700;color:${rightColor};">${escapeHtml(rightTxt)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            `
            : '';

          return `
            <div class="mini-row">
              <div class="mini-row-left">
                <span class="status-dot ${isOk ? 'ok' : 'pending'}"></span>
                <div>
                  <strong>${escapeHtml(item.nombre)}</strong>
                  <div style="font-size:11px;color:var(--text-muted);">Pagado: ${escapeHtml(formatMXN(pag))}</div>
                </div>
              </div>
              <span class="tabular" style="font-weight:700;color:${isOk ? 'var(--accent-bright)' : 'var(--warn)'};">
                ${isOk ? 'Cubierto' : escapeHtml(formatMXN(pend))}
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

    <!-- PRESUPUESTO DEL MES -->
    <section class="card">
      <div class="section-title" style="margin-top:0;margin-bottom:10px;">
        <span>Semáforo presupuesto del mes</span>
        <span class="kpi-rank ${presupuesto.excedidas.length > 0 ? 'danger' : 'accent'}">
          ${presupuesto.excedidas.length > 0 ? `${presupuesto.excedidas.length} excedida(s)` : 'En rango'}
        </span>
      </div>
      <div class="budget-list">
        ${highlightBudget.map((b) => {
          const pct = Math.round(b.pct * 100);
          const color = b.pct > 1 ? 'danger' : (b.pct >= 0.85 ? 'warn' : '');
          return `
            <div class="budget-row">
              <div class="budget-row-top">
                <span class="name">${escapeHtml(b.concepto)}</span>
                <span class="nums tabular">${escapeHtml(formatMXN(b.gastoReal, { decimals: 0 }))} / ${escapeHtml(formatMXN(b.tope, { decimals: 0 }))} (${pct}%)</span>
              </div>
              <div class="progress-track" style="margin-top:2px;height:5px;">
                <div class="progress-fill ${color}" style="width:${Math.min(100, pct)}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    <!-- ÚLTIMOS MOVIMIENTOS (SOLO LECTURA) -->
    <section class="card">
      <div class="section-title" style="margin-top:0;margin-bottom:10px;">
        <span>Últimos movimientos de la quincena</span>
        <button type="button" class="btn-text" style="font-size:12.5px;min-height:auto;padding:2px 4px;" data-goto="movimientos">Ver todos</button>
      </div>
      <div class="tx-list">
        ${recentTxs.length === 0
          ? '<div class="empty-state">Sin movimientos registrados en esta quincena.</div>'
          : recentTxs.map((tx) => {
            const cls = tx.tipo === 'Ingreso' ? 'income' : (tx.tipo === 'Pago_tarjeta' ? 'payment' : '');
            const prefix = tx.tipo === 'Ingreso' ? '+' : (tx.tipo === 'Pago_tarjeta' ? '⇄ ' : '-');
            return `
              <div class="tx-item">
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

  container.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onNavigate(btn.dataset.goto);
    });
  });
}
