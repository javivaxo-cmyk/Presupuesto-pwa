/**
 * Vista Movimientos (SOLO LECTURA):
 * Filtra las transacciones de la quincena activa.
 * NO incluye formularios ni botones de captura (se registra vía Atajo de iPhone).
 */
import { formatMXN, formatShortDateES } from './finance-engine.js';
import { escapeHtml, renderTxIcon } from './ui-dashboard.js';

export function renderTransactionsView(container, state, uiState, onFilterChange) {
  const { quincena, quincenaInfo } = state;
  const search = (uiState.txSearch || '').trim().toLowerCase();
  const typeFilter = uiState.txType || 'ALL';
  const accountFilter = uiState.txAccount || 'ALL';

  const allTxs = quincena.transacciones || [];
  const accounts = Array.from(new Set(allTxs.map((t) => t.cuenta).filter(Boolean))).sort();

  const filtered = allTxs.filter((tx) => {
    if (typeFilter !== 'ALL' && tx.tipo !== typeFilter) return false;
    if (accountFilter !== 'ALL' && tx.cuenta !== accountFilter) return false;
    if (search) {
      const hay = `${tx.concepto} ${tx.categoria} ${tx.cuenta} ${tx.notas}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  // Agrupar por fecha
  const byDate = [];
  const dateMap = new Map();
  for (const tx of filtered) {
    const key = tx.fechaBudgetISO;
    if (!dateMap.has(key)) {
      const group = { date: key, items: [] };
      dateMap.set(key, group);
      byDate.push(group);
    }
    dateMap.get(key).items.push(tx);
  }

  container.innerHTML = `
    <section class="card filter-bar" aria-label="Filtros de movimientos">
      <div class="kpi-header">
        <div class="kpi-title-row">
          <span class="velvet-icon-badge violet" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
          </span>
          <div>
            <p class="kpi-label">Movimientos de ${escapeHtml(quincenaInfo.shortTitle)}</p>
            <p class="kpi-subline">Solo lectura · captura mediante tu Atajo iOS</p>
          </div>
        </div>
        <span class="kpi-rank">${filtered.length} reg.</span>
      </div>

      <div class="search-wrap">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input id="tx-search" class="input input-sm" type="search" placeholder="Buscar concepto, categoría o nota..." value="${escapeHtml(uiState.txSearch || '')}" />
      </div>

      <div class="seg-control" style="width:100%;justify-content:space-between;">
        ${[
          ['ALL', 'Todos'],
          ['Gasto', 'Gastos'],
          ['Pago_tarjeta', 'Abonos TDC'],
          ['Ingreso', 'Ingresos']
        ].map(([val, lbl]) => `
          <button type="button" class="seg-btn ${typeFilter === val ? 'active' : ''}" data-tx-type="${val}" style="flex:1;">${lbl}</button>
        `).join('')}
      </div>

      <select id="tx-account" class="input input-sm">
        <option value="ALL">Todas las cuentas</option>
        ${accounts.map((acc) => `<option value="${escapeHtml(acc)}" ${accountFilter === acc ? 'selected' : ''}>${escapeHtml(acc)}</option>`).join('')}
      </select>
    </section>

    ${byDate.length === 0
      ? '<section class="card"><div class="empty-state">No hay movimientos con los filtros actuales.</div></section>'
      : byDate.map((grp) => `
        <div>
          <div class="section-title">
            <span>${escapeHtml(formatShortDateES(grp.date))}</span>
            <span style="font-size:11.5px;color:var(--text-muted);">${grp.items.length} mov(s).</span>
          </div>
          <div class="tx-list">
            ${grp.items.map((tx) => {
              const cls = tx.tipo === 'Ingreso' ? 'income' : (tx.tipo === 'Pago_tarjeta' ? 'payment' : '');
              const prefix = tx.tipo === 'Ingreso' ? '+' : (tx.tipo === 'Pago_tarjeta' ? '⇄ ' : '-');
              return `
                <article class="tx-item">
                  ${renderTxIcon(tx.tipo)}
                  <div class="tx-main">
                    <div class="tx-name">${escapeHtml(tx.concepto || tx.categoria || 'Movimiento')}</div>
                    <div class="tx-meta">
                      <span>${escapeHtml(tx.cuenta)}</span>
                      ${tx.categoria ? `<span>· ${escapeHtml(tx.categoria)}</span>` : ''}
                      ${tx.notas ? `<span>· ${escapeHtml(tx.notas)}</span>` : ''}
                    </div>
                  </div>
                  <div class="tx-amount tabular ${cls}">${prefix}${escapeHtml(formatMXN(tx.monto))}</div>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `).join('')}
  `;

  const searchInp = container.querySelector('#tx-search');
  searchInp?.addEventListener('input', (e) => {
    onFilterChange({ txSearch: e.target.value }, { preserveSearchFocus: true });
  });

  container.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onFilterChange({ txType: btn.dataset.txType });
    });
  });

  container.querySelector('#tx-account')?.addEventListener('change', (e) => {
    onFilterChange({ txAccount: e.target.value });
  });
}
