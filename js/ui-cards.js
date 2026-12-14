/**
 * Vista Tarjetas: control total de TDC, cobertura de nómina y regla de uso por quincena.
 */
import { formatMXN, formatShortDateES } from './finance-engine.js';
import { escapeHtml } from './ui-dashboard.js';

export function renderCardsView(container, state) {
  const { tdc, selectedQuincena, vigenteScenario } = state;
  const utilPct = (tdc.utilizacionGlobal * 100).toFixed(1);

  const recommended = tdc.cards.filter((c) => c.recommendedNow);
  const others = tdc.cards.filter((c) => !c.recommendedNow);

  const renderCardItem = (c) => {
    const pct = Math.min(100, Math.round(c.utilizacion * 1000) / 10);
    const barColor = pct > 50 ? 'danger' : (pct > 30 ? 'warn' : '');
    return `
      <article class="tdc-card ${c.recommendedNow ? 'recommended' : ''}">
        <div class="tdc-top">
          <div class="tdc-brand-row">
            <span class="tdc-chip" aria-hidden="true"></span>
            <div>
              <div class="tdc-name">${escapeHtml(c.nombre)}</div>
              <div class="tdc-digits tabular">
                •••• Corte día ${c.diaCorte} · ${escapeHtml(c.usarQuincena || '')}
              </div>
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
        <div class="kpi-title-row">
          <span class="velvet-icon-badge mint" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <line x1="2" y1="10" x2="22" y2="10" />
              <line x1="6" y1="15" x2="10" y2="15" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">Deuda total en tarjetas</p>
            <p class="kpi-subline">Total actual · sin filtro quincenal</p>
          </div>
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
      <div class="kpi-header" style="margin-bottom:12px;">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge cyan" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">Cobertura próxima nómina</p>
            <p class="kpi-subline">Pago estimado ${escapeHtml(formatShortDateES(tdc.cobertura.fechaPago))}</p>
          </div>
        </div>
        ${vigenteScenario ? `<span class="kpi-rank accent">★ ${escapeHtml(vigenteScenario.nombre)}</span>` : ''}
      </div>
      <div class="collapse-list" style="margin-top:0;">
        <div class="mini-row">
          <span>${tdc.cobertura.extrasQuincena > 0 ? 'Nómina + extras escenario + efectivo' : 'Nómina estimada + efectivo libre'}</span>
          <span class="tabular"><strong>${escapeHtml(formatMXN(tdc.cobertura.liquidezProxima))}</strong></span>
        </div>
        <div class="mini-row">
          <span>(-) Obligaciones fijas Qna ${tdc.cobertura.nextQ || 1} al cobrar</span>
          <span class="tabular" style="color:var(--warn);">-${escapeHtml(formatMXN(tdc.cobertura.obligacionesAlCobrar))}</span>
        </div>
        <div class="mini-row">
          <span>(-) Saldo total tarjetas a liquidar</span>
          <span class="tabular" style="color:var(--danger);">-${escapeHtml(formatMXN(tdc.saldoTotal))}</span>
        </div>
        <div class="mini-row" style="border-color:rgba(45,212,191,0.36);background:linear-gradient(95deg, rgba(45,212,191,0.12), rgba(6,182,212,0.12));">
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
