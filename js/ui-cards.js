/**
 * Vista Tarjetas: control total de TDC, cobertura de nómina y regla de uso por quincena.
 */
import { formatMXN, formatShortDateES } from './finance-engine.js';
import { escapeHtml } from './ui-dashboard.js';

export function renderCardsView(container, state) {
  const { tdc, selectedQuincena } = state;
  const utilPct = (tdc.utilizacionGlobal * 100).toFixed(1);

  const recommended = tdc.cards.filter((c) => c.recommendedNow);
  const others = tdc.cards.filter((c) => !c.recommendedNow);

  const renderCardItem = (c) => {
    const pct = Math.min(100, Math.round(c.utilizacion * 1000) / 10);
    const barColor = pct > 50 ? 'danger' : (pct > 30 ? 'warn' : '');
    return `
      <article class="tdc-card ${c.recommendedNow ? 'recommended' : ''}">
        <div class="tdc-top">
          <div>
            <div class="tdc-name">${escapeHtml(c.nombre)}</div>
            <div style="font-size:12px;color:var(--text-muted);">
              Corte día ${c.diaCorte} · ${escapeHtml(c.usarQuincena || '')}
            </div>
          </div>
          <span class="kpi-rank ${c.recommendedNow ? 'accent' : ''}">
            ${c.hasPostMovements ? 'Con movs. nuevos' : escapeHtml(c.estadoConciliacion || 'Conciliado')}
          </span>
        </div>

        <div class="tdc-metrics">
          <div>
            <div class="tdc-metric-lbl">Saldo actual</div>
            <div class="tdc-metric-val tabular">${escapeHtml(formatMXN(c.saldoVivo))}</div>
          </div>
          <div>
            <div class="tdc-metric-lbl">Disponible</div>
            <div class="tdc-metric-val tabular">${escapeHtml(formatMXN(c.disponible, { decimals: 0 }))}</div>
          </div>
          <div>
            <div class="tdc-metric-lbl">Uso / Límite</div>
            <div class="tdc-metric-val tabular">${pct.toFixed(1)}%</div>
          </div>
        </div>

        <div class="progress-track" style="height:6px;">
          <div class="progress-fill ${barColor}" style="width:${pct}%"></div>
        </div>
      </article>
    `;
  };

  container.innerHTML = `
    <section class="card hero-tdc">
      <div class="kpi-header">
        <div>
          <p class="kpi-label">Deuda total en tarjetas</p>
          <p class="kpi-subline">Total actual · sin filtro quincenal</p>
        </div>
        <span class="kpi-rank ${tdc.cobertura.cubreTotal ? 'accent' : 'danger'}">
          ${tdc.cobertura.cubreTotal ? 'Cobertura OK' : 'Revisar liquidez'}
        </span>
      </div>
      <div class="hero-amount-lg tabular">${escapeHtml(formatMXN(tdc.saldoTotal))}</div>
      <div class="chip-row">
        <div class="stat-chip">
          <span class="stat-chip-label">Límite total</span>
          <span class="stat-chip-val tabular">${escapeHtml(formatMXN(tdc.limiteTotal, { decimals: 0 }))}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Disponible</span>
          <span class="stat-chip-val tabular">${escapeHtml(formatMXN(tdc.disponibleTotal, { decimals: 0 }))}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Utilización</span>
          <span class="stat-chip-val tabular">${utilPct}%</span>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-title" style="margin-top:0;margin-bottom:8px;">
        <span>Cobertura próxima nómina</span>
        <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(formatShortDateES(tdc.cobertura.fechaPago))}</span>
      </div>
      <div class="collapse-list" style="margin-top:0;">
        <div class="mini-row">
          <span>Nómina estimada + efectivo libre</span>
          <span class="tabular"><strong>${escapeHtml(formatMXN(tdc.cobertura.liquidezProxima))}</strong></span>
        </div>
        <div class="mini-row">
          <span>(-) Obligaciones fijas al cobrar</span>
          <span class="tabular" style="color:var(--warn);">-${escapeHtml(formatMXN(tdc.cobertura.obligacionesAlCobrar))}</span>
        </div>
        <div class="mini-row">
          <span>(-) Saldo total tarjetas a liquidar</span>
          <span class="tabular" style="color:var(--danger);">-${escapeHtml(formatMXN(tdc.saldoTotal))}</span>
        </div>
        <div class="mini-row" style="border-color:rgba(16,185,129,0.3);">
          <span><strong>(=) Margen tras liquidar</strong></span>
          <span class="tabular" style="font-weight:800;color:${tdc.cobertura.cubreTotal ? 'var(--accent-bright)' : 'var(--danger)'};">
            ${escapeHtml(formatMXN(tdc.cobertura.margenTrasLiquidar))}
          </span>
        </div>
      </div>
    </section>

    <div>
      <div class="section-title">
        <span>Usar esta quincena (Q${selectedQuincena.q})</span>
        <span style="font-size:11.5px;color:var(--accent-bright);">${recommended.length} tarjeta(s)</span>
      </div>
      <div class="tdc-grid">
        ${recommended.map(renderCardItem).join('')}
      </div>
    </div>

    <div>
      <div class="section-title">
        <span>Otra quincena</span>
        <span style="font-size:11.5px;color:var(--text-muted);">${others.length} tarjeta(s)</span>
      </div>
      <div class="tdc-grid">
        ${others.map(renderCardItem).join('')}
      </div>
    </div>
  `;
}
