/**
 * Vista Escenarios (Simulador What-If):
 * Permite jugar libremente con:
 *  a) Ingreso por nómina (quincenal + 2 o 3 quincenas)
 *  b) Ingresos extra (agregar, editar, activar/desactivar, quitar)
 *  c) Todo el presupuesto (agregar, editar o quitar conceptos y montos)
 *  d) Definir o quitar ahorros (toggle maestro + metas fijas o %)
 *  e) Mostrar el Presupuesto Total del escenario, ahorro, ingresos y balance libre.
 */
import {
  buildScenarioFromLifeOS,
  computeBudgetItemTotals,
  evaluateScenario,
  formatMXN,
  getPreloadableSubscriptions,
  isSubscriptionBudgetItem,
  makeSubId,
  normalizeQuincenaMode,
  normalizeScenarioSubItem,
  normalizeText,
  resolveConceptQuincena,
  round2,
  toNumber
} from './finance-engine.js';
import { escapeHtml } from './ui-dashboard.js';

const PRESUPUESTO_GRUPOS = ['Fijos', 'Despensa', 'Extra préstamo', 'Discrecional', 'Otros'];

const TRASH_SVG = `
<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <polyline points="3 6 5 6 21 6"></polyline>
  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
  <path d="M10 11v6"></path>
  <path d="M14 11v6"></path>
</svg>`;

export function renderScenariosView(container, ctx) {
  const { scenariosState, liveData, prefs, uiState, onSaveScenarios, onShowToast } = ctx;
  const viewPeriod = ['mensual', 'q1', 'q2'].includes(uiState.scenarioPeriod)
    ? uiState.scenarioPeriod
    : 'mensual';

  const getActive = () =>
    scenariosState.list.find((s) => s.id === scenariosState.activeId) || scenariosState.list[0];

  const liveMonthlyTotal = (liveData?.presupuesto || []).reduce((acc, i) => acc + toNumber(i.tope), 0);

  const persist = () => {
    onSaveScenarios({ ...scenariosState });
  };

  // Actualiza SOLO el resumen superior y subtotales sin destruir el input enfocado
  const refreshLiveMetrics = () => {
    const scen = getActive();

    for (const it of scen.presupuesto || []) {
      if (isSubscriptionBudgetItem(it) && Array.isArray(it.subItems) && (it.subItems.length > 0 || it.subItemsCleared)) {
        const subsList = it.subItems;
        const totals = computeBudgetItemTotals({ ...it, activo: true });
        it.monto = totals.total;
        const activeCount = subsList.filter((s) => s && s.activo !== false).length;

        const elAmt = container.querySelector(`[data-budget-amt="${it.id}"]`);
        if (elAmt && document.activeElement !== elAmt) elAmt.value = it.monto;

        const elSplit = container.querySelector(`[data-sub-qsplit="${it.id}"]`);
        if (elSplit) {
          elSplit.textContent = `Qna 1: ${formatMXN(totals.q1, { decimals: 0 })} · Qna 2: ${formatMXN(totals.q2, { decimals: 0 })}`;
        }

        const elCount = container.querySelector(`[data-sub-count="${it.id}"]`);
        if (elCount) {
          elCount.textContent = `${activeCount}/${subsList.length} activas`;
        }
      }
    }

    const res = evaluateScenario(scen, liveMonthlyTotal);
    const isQ1 = viewPeriod === 'q1';
    const isQ2 = viewPeriod === 'q2';

    const slice = isQ1
      ? res.desgloseQuincenas.q1
      : (isQ2 ? res.desgloseQuincenas.q2 : null);

    const presShown = slice ? slice.presupuesto : res.presupuestoTotal;
    const ingShown = slice ? slice.ingresos : res.ingresosTotales;
    const savShown = slice ? slice.ahorro : res.ahorroTotal;
    const freeShown = slice ? slice.libre : res.balanceLibre;

    const elHeroLbl = container.querySelector('#scen-hero-label');
    const elPres = container.querySelector('#scen-hero-presupuesto');
    const elIng = container.querySelector('#scen-kpi-ingresos');
    const elSav = container.querySelector('#scen-kpi-ahorro');
    const elFree = container.querySelector('#scen-kpi-libre');
    const elStatus = container.querySelector('#scen-status-badge');
    const elDelta = container.querySelector('#scen-delta-text');
    const elSplit = container.querySelector('#scen-q-split-line');
    const elNominaTotal = container.querySelector('#scen-nomina-total');

    if (elHeroLbl) {
      elHeroLbl.textContent = isQ1
        ? 'Presupuesto Qna 1 del escenario'
        : (isQ2 ? 'Presupuesto Qna 2 del escenario' : 'Presupuesto total del escenario');
    }
    if (elPres) elPres.textContent = formatMXN(presShown);
    if (elIng) elIng.textContent = formatMXN(ingShown);
    if (elSav) elSav.textContent = formatMXN(savShown);
    if (elFree) {
      elFree.textContent = formatMXN(freeShown);
      const isSliceDeficit = freeShown < -0.01;
      elFree.style.color = (isSliceDeficit || res.estado === 'deficit')
        ? 'var(--danger)'
        : (res.estado === 'tight' ? 'var(--warn)' : 'var(--accent-bright)');
    }
    if (elNominaTotal) {
      elNominaTotal.textContent = `${formatMXN(res.nominaTotal)} / mes`;
    }
    if (elStatus) {
      const sliceEstado = freeShown < -0.01
        ? 'deficit'
        : (ingShown > 0 && freeShown / ingShown < 0.05 ? 'tight' : 'healthy');
      const activeEstado = slice ? sliceEstado : res.estado;
      elStatus.className = `kpi-rank ${activeEstado === 'deficit' ? 'danger' : (activeEstado === 'tight' ? 'warn' : 'accent')}`;
      elStatus.textContent = activeEstado === 'deficit'
        ? 'Déficit'
        : (activeEstado === 'tight' ? 'Ajustado' : 'Saludable');
    }
    if (elDelta) {
      if (liveMonthlyTotal > 0 && !slice) {
        elDelta.textContent = `Vs LifeOS actual (${formatMXN(liveMonthlyTotal, { decimals: 0 })}): ${formatMXN(res.deltaVsLifeOS, { showPlus: true, decimals: 0 })}/mes`;
      } else if (slice) {
        elDelta.textContent = `Mes completo: ${formatMXN(res.presupuestoTotal, { decimals: 0 })}`;
      } else {
        elDelta.textContent = 'Total mensual del escenario';
      }
    }
    if (elSplit) {
      const q1P = formatMXN(res.desgloseQuincenas.q1.presupuesto, { decimals: 0 });
      const q2P = formatMXN(res.desgloseQuincenas.q2.presupuesto, { decimals: 0 });
      elSplit.textContent = `Qna 1: ${q1P} · Qna 2: ${q2P}`;
    }

    // Barra apilada
    const committedShown = presShown + savShown;
    const denom = Math.max(ingShown, committedShown, 1);
    const pctBudget = Math.min(100, (presShown / denom) * 100);
    const pctSave = Math.min(100 - pctBudget, (savShown / denom) * 100);
    const pctDeficit = freeShown < 0 ? Math.min(100, (Math.abs(freeShown) / denom) * 100) : 0;

    const segB = container.querySelector('#seg-bar-budget');
    const segS = container.querySelector('#seg-bar-save');
    const segD = container.querySelector('#seg-bar-deficit');
    if (segB) segB.style.width = `${pctBudget.toFixed(1)}%`;
    if (segS) segS.style.width = `${pctSave.toFixed(1)}%`;
    if (segD) segD.style.width = `${pctDeficit.toFixed(1)}%`;

    // Subtotales por grupo y ahorros calculados
    for (const grp of PRESUPUESTO_GRUPOS) {
      const elGrp = container.querySelector(`[data-group-subtotal="${grp}"]`);
      if (elGrp) elGrp.textContent = formatMXN(res.presupuestoPorGrupo[grp] || 0);
    }

    for (const sd of res.ahorrosDetalle) {
      const elSd = container.querySelector(`[data-saving-calc="${sd.id}"]`);
      if (elSd) elSd.textContent = `= ${formatMXN(sd.montoCalculado)}`;
    }
  };

  const fullRender = () => {
    const scen = getActive();
    const preloadableSubs = getPreloadableSubscriptions(liveData, prefs?.subscriptionSchedule || {});
    let didPreload = false;
    for (const it of scen.presupuesto || []) {
      if (
        isSubscriptionBudgetItem(it) &&
        !it.subItemsCleared &&
        (!Array.isArray(it.subItems) || it.subItems.length === 0) &&
        preloadableSubs.length > 0
      ) {
        it.subItems = preloadableSubs.map((s, idx) => normalizeScenarioSubItem({ ...s, activo: true }, idx));
        it.monto = computeBudgetItemTotals({ ...it, activo: true }).total;
        didPreload = true;
      }
    }
    if (didPreload) persist();

    const res = evaluateScenario(scen, liveMonthlyTotal);
    const isVigente = scenariosState.vigenteId === scen.id;

    // Agrupar conceptos del presupuesto
    const grouped = {};
    for (const grp of PRESUPUESTO_GRUPOS) grouped[grp] = [];
    for (const item of scen.presupuesto || []) {
      const grp = PRESUPUESTO_GRUPOS.includes(item.grupo) ? item.grupo : 'Otros';
      grouped[grp].push(item);
    }

    container.innerHTML = `
      <!-- RESUMEN PRINCIPAL DEL ESCENARIO (5e) -->
      <section class="card scenario-sticky" aria-label="Resumen del escenario">
        <div class="kpi-header">
          <div class="kpi-title-row">
            <span class="velvet-icon-badge cyan" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="4" y1="21" x2="4" y2="14" />
                <line x1="4" y1="10" x2="4" y2="3" />
                <line x1="12" y1="21" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12" y2="3" />
                <line x1="20" y1="21" x2="20" y2="16" />
                <line x1="20" y1="12" x2="20" y2="3" />
                <line x1="1" y1="14" x2="7" y2="14" />
                <line x1="9" y1="8" x2="15" y2="8" />
                <line x1="17" y1="16" x2="23" y2="16" />
              </svg>
            </span>
            <div>
              <p class="kpi-label" id="scen-hero-label">Presupuesto total del escenario</p>
              <p class="kpi-subline" id="scen-delta-text"></p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
            <span class="kpi-rank" id="scen-status-badge">Saludable</span>
            <div class="seg-control">
              <button type="button" class="seg-btn ${viewPeriod === 'mensual' ? 'active' : ''}" data-scen-period="mensual">Mes</button>
              <button type="button" class="seg-btn ${viewPeriod === 'q1' ? 'active' : ''}" data-scen-period="q1">Qna 1</button>
              <button type="button" class="seg-btn ${viewPeriod === 'q2' ? 'active' : ''}" data-scen-period="q2">Qna 2</button>
            </div>
          </div>
        </div>

        <div class="hero-amount-lg tabular" id="scen-hero-presupuesto">${escapeHtml(formatMXN(res.presupuestoTotal))}</div>
        <div class="scen-q-split tabular" id="scen-q-split-line"></div>

        <div class="chip-row">
          <div class="stat-chip">
            <span class="stat-chip-label">Ingresos totales</span>
            <span class="stat-chip-val tabular" id="scen-kpi-ingresos">${escapeHtml(formatMXN(res.ingresosTotales))}</span>
          </div>
          <div class="stat-chip">
            <span class="stat-chip-label">Ahorro definido</span>
            <span class="stat-chip-val tabular" id="scen-kpi-ahorro">${escapeHtml(formatMXN(res.ahorroTotal))}</span>
          </div>
          <div class="stat-chip">
            <span class="stat-chip-label">Libre / Balance</span>
            <span class="stat-chip-val tabular" id="scen-kpi-libre">${escapeHtml(formatMXN(res.balanceLibre))}</span>
          </div>
        </div>

        <div class="stacked-bar" aria-hidden="true">
          <div class="stack-seg-budget" id="seg-bar-budget"></div>
          <div class="stack-seg-save" id="seg-bar-save"></div>
          <div class="stack-seg-deficit" id="seg-bar-deficit"></div>
        </div>
        <div class="legend-row">
          <span class="legend-item"><span class="legend-dot" style="background:var(--info);"></span>Presupuesto</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--accent-bright);"></span>Ahorro</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--danger);"></span>Libre / Déficit</span>
        </div>
      </section>

      <!-- SELECTOR Y GESTIÓN DE ESCENARIOS -->
      <div class="scen-tabs">
        ${scenariosState.list.map((s) => {
          const sVigente = s.id === scenariosState.vigenteId;
          return `
            <button type="button" class="scen-pill ${s.id === scen.id ? 'active' : ''} ${sVigente ? 'is-vigente' : ''}" data-select-scen="${escapeHtml(s.id)}">
              ${sVigente ? '<span class="vigente-star" title="Escenario vigente">★</span>' : ''}${escapeHtml(s.nombre)}
            </button>
          `;
        }).join('')}
      </div>

      <div class="vigente-control-row">
        ${isVigente ? `
          <span class="kpi-rank accent vigente-pill">★ Vigente en toda la app</span>
          <button type="button" class="btn-pill" id="btn-scen-clear-vigente">Usar LifeOS base</button>
        ` : `
          <button type="button" class="btn-pill primary" id="btn-scen-set-vigente">★ Definir como vigente</button>
        `}
      </div>

      <div class="action-strip">
        <button type="button" class="btn-pill" id="btn-scen-new">+ Nuevo</button>
        <button type="button" class="btn-pill" id="btn-scen-dup">Duplicar</button>
        <button type="button" class="btn-pill" id="btn-scen-import">Importar LifeOS</button>
        ${scenariosState.list.length > 1
          ? '<button type="button" class="btn-pill danger" id="btn-scen-del">Eliminar</button>'
          : ''}
      </div>

      <!-- 5a. INGRESO POR NÓMINA -->
      <section class="card">
        <div class="kpi-header">
          <div class="kpi-title-row">
            <span class="velvet-icon-badge mint" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <circle cx="12" cy="12" r="2" />
                <path d="M6 12h.01M18 12h.01" />
              </svg>
            </span>
            <p class="kpi-label">A · Ingreso por nómina</p>
          </div>
          <span class="tabular" style="font-size:13px;font-weight:700;color:var(--accent-bright);" id="scen-nomina-total"></span>
        </div>

        <div class="field-group">
          <label class="field-label" for="input-scen-name">Nombre del escenario</label>
          <input id="input-scen-name" class="input input-sm" type="text" value="${escapeHtml(scen.nombre)}" />
        </div>

        <div class="field-group">
          <label class="field-label" for="input-nomina-q">
            <span>Nómina neta por quincena (MXN)</span>
            <span style="color:var(--text-muted);">Desliza o escribe</span>
          </label>
          <input id="input-nomina-q" class="input tabular" type="number" inputmode="decimal" step="50" min="0" value="${scen.nominaQuincenal}" />
          <input id="range-nomina-q" type="range" min="3000" max="35000" step="100" value="${Math.min(35000, Math.max(3000, toNumber(scen.nominaQuincenal)))}" />
        </div>

        <div class="field-group" style="flex-direction:row;align-items:center;justify-content:space-between;">
          <span class="field-label" style="margin:0;">Quincenas del mes</span>
          <div class="seg-control">
            <button type="button" class="seg-btn ${Number(scen.quincenasMes) !== 3 ? 'active' : ''}" data-qcount="2">2 quincenas</button>
            <button type="button" class="seg-btn ${Number(scen.quincenasMes) === 3 ? 'active' : ''}" data-qcount="3">3 quincenas</button>
          </div>
        </div>
      </section>

      <!-- 5b. INGRESOS EXTRA -->
      <section class="card">
        <div class="kpi-header">
          <div class="kpi-title-row">
            <span class="velvet-icon-badge amber" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </span>
            <p class="kpi-label">B · Ingresos extra</p>
          </div>
          <button type="button" class="btn-pill" id="btn-add-extra" style="min-height:32px;padding:4px 10px;">+ Agregar extra</button>
        </div>

        <div class="collapse-list" id="extras-list">
          ${(scen.ingresosExtra || []).length === 0
            ? '<div class="help-text">Sin ingresos extra en este escenario (bonos, freelance, aguinaldo, etc.).</div>'
            : scen.ingresosExtra.map((ex) => `
              <div class="edit-row extra-row" data-extra-id="${escapeHtml(ex.id)}">
                <button type="button" class="switch-btn ${ex.activo !== false ? 'on' : ''}" data-toggle-extra="${escapeHtml(ex.id)}" aria-label="Activar o desactivar ingreso extra"></button>
                <input class="input input-sm" type="text" data-extra-name="${escapeHtml(ex.id)}" value="${escapeHtml(ex.concepto)}" placeholder="Concepto" />
                <input class="input input-sm tabular" type="number" inputmode="decimal" min="0" step="50" data-extra-amt="${escapeHtml(ex.id)}" value="${toNumber(ex.monto)}" />
                <button type="button" class="del-btn" data-del-extra="${escapeHtml(ex.id)}" aria-label="Eliminar ingreso extra">${TRASH_SVG}</button>
              </div>
            `).join('')}
        </div>
      </section>

      <!-- 5c. PRESUPUESTO EDITABLE A VOLUNTAD -->
      <section class="card">
        <div class="kpi-header">
          <div class="kpi-title-row">
            <span class="velvet-icon-badge violet" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
            </span>
            <div>
              <p class="kpi-label">C · Presupuesto editable</p>
              <p class="kpi-subline">Agrega, edita o quita conceptos y montos</p>
            </div>
          </div>
        </div>

        ${PRESUPUESTO_GRUPOS.map((grp) => {
          const items = grouped[grp] || [];
          return `
            <div class="group-header">
              <span>${escapeHtml(grp)} (${items.length})</span>
              <span class="tabular" data-group-subtotal="${escapeHtml(grp)}">$0.00</span>
            </div>
            <div class="collapse-list" style="margin-top:0;">
              ${items.map((it) => {
                const isSubConcept = isSubscriptionBudgetItem(it);
                const subsList = isSubConcept ? (Array.isArray(it.subItems) ? it.subItems : []) : null;
                const qVal = normalizeQuincenaMode(it.quincena, resolveConceptQuincena(it));
                const subTotals = isSubConcept ? computeBudgetItemTotals({ ...it, subItems: subsList, activo: true }) : null;
                const activeSubCount = isSubConcept ? subsList.filter((s) => s && s.activo !== false).length : 0;

                return `
                  <div class="edit-row budget-row" data-budget-id="${escapeHtml(it.id)}">
                    <div class="budget-row-main">
                      <button type="button" class="switch-btn ${it.activo !== false ? 'on' : ''}" data-toggle-budget="${escapeHtml(it.id)}" aria-label="Activar o quitar del presupuesto"></button>
                      <input class="input input-sm" type="text" data-budget-name="${escapeHtml(it.id)}" value="${escapeHtml(it.concepto)}" placeholder="Concepto" />
                      <input class="input input-sm tabular ${isSubConcept ? 'input-readonly' : ''}" type="number" inputmode="decimal" min="0" step="10" data-budget-amt="${escapeHtml(it.id)}" value="${isSubConcept ? subTotals.total : toNumber(it.monto)}" ${isSubConcept ? 'readonly title="Total calculado desde tus suscripciones"' : ''} />
                      <button type="button" class="del-btn" data-del-budget="${escapeHtml(it.id)}" aria-label="Eliminar concepto">${TRASH_SVG}</button>
                    </div>
                    ${isSubConcept ? `
                      <div class="budget-row-qbar">
                        <span class="budget-row-qlbl tabular" data-sub-qsplit="${escapeHtml(it.id)}">Qna 1: ${escapeHtml(formatMXN(subTotals.q1, { decimals: 0 }))} · Qna 2: ${escapeHtml(formatMXN(subTotals.q2, { decimals: 0 }))}</span>
                        <span class="sub-count-badge" data-sub-count="${escapeHtml(it.id)}">${activeSubCount}/${subsList.length} activas</span>
                      </div>
                      <div class="sub-budget-panel" data-subpanel="${escapeHtml(it.id)}">
                        ${subsList.length === 0
                          ? '<div class="help-text">Sin suscripciones registradas. Agrega una abajo.</div>'
                          : subsList.map((sub) => `
                            <div class="sub-item-card" data-sub-item="${escapeHtml(sub.id)}">
                              <div class="sub-item-main">
                                <button type="button" class="switch-btn ${sub.activo !== false ? 'on' : ''}" data-toggle-sub="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" aria-label="Activar o desactivar suscripción"></button>
                                <input class="input input-sm" type="text" data-sub-name="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" value="${escapeHtml(sub.nombre)}" placeholder="Nombre" />
                                <input class="input input-sm tabular" type="number" inputmode="decimal" min="0" step="10" data-sub-amt="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" value="${toNumber(sub.monto)}" />
                                <button type="button" class="del-btn" data-del-sub="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" aria-label="Eliminar suscripción">${TRASH_SVG}</button>
                              </div>
                              <div class="sub-item-qbar">
                                <span class="budget-row-qlbl">Cobro en:</span>
                                <div class="q-seg" role="group" aria-label="Quincena de ${escapeHtml(sub.nombre)}">
                                  <button type="button" class="q-seg-btn ${sub.quincena !== 'Q2' ? 'active' : ''}" data-sub-q="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" data-q-val="Q1">Qna 1</button>
                                  <button type="button" class="q-seg-btn ${sub.quincena === 'Q2' ? 'active' : ''}" data-sub-q="${escapeHtml(sub.id)}" data-parent-id="${escapeHtml(it.id)}" data-q-val="Q2">Qna 2</button>
                                </div>
                              </div>
                            </div>
                          `).join('')}

                        <form class="sub-add-box" data-form-add-sub="${escapeHtml(it.id)}">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                            <div class="sub-add-title">+ Agregar suscripción</div>
                            ${preloadableSubs.length > 0 ? `
                              <button type="button" class="btn-pill" data-reload-subs="${escapeHtml(it.id)}" style="min-height:26px;padding:2px 9px;font-size:11px;">
                                ↻ Cargar de LifeOS
                              </button>
                            ` : ''}
                          </div>
                          <div class="sub-add-grid">
                            <input class="input input-sm" type="text" data-new-sub-name="${escapeHtml(it.id)}" placeholder="Ej. Netflix, Spotify..." required />
                            <input class="input input-sm tabular" type="number" inputmode="decimal" min="0" step="10" data-new-sub-amt="${escapeHtml(it.id)}" placeholder="Monto $" required />
                          </div>
                          <div class="sub-add-actions">
                            <select class="input input-sm" data-new-sub-q="${escapeHtml(it.id)}" style="flex:1;">
                              <option value="Q1">Cobro: Qna 1</option>
                              <option value="Q2">Cobro: Qna 2</option>
                            </select>
                            <button type="submit" class="btn-pill primary" style="min-height:36px;padding:4px 14px;">+ Agregar</button>
                          </div>
                        </form>
                      </div>
                    ` : `
                      <div class="budget-row-qbar">
                        <span class="budget-row-qlbl">Pago en:</span>
                        <div class="q-seg" role="group" aria-label="Quincena de pago para ${escapeHtml(it.concepto)}">
                          <button type="button" class="q-seg-btn ${qVal === 'Q1' ? 'active' : ''}" data-budget-q="${escapeHtml(it.id)}" data-q-val="Q1">Qna 1</button>
                          <button type="button" class="q-seg-btn ${qVal === 'Q2' ? 'active' : ''}" data-budget-q="${escapeHtml(it.id)}" data-q-val="Q2">Qna 2</button>
                          <button type="button" class="q-seg-btn ${qVal === 'BOTH' ? 'active' : ''}" data-budget-q="${escapeHtml(it.id)}" data-q-val="BOTH">Ambas</button>
                        </div>
                      </div>
                    `}
                  </div>
                `;
              }).join('')}
            </div>
          `;
        }).join('')}

        <form class="inline-add-box" id="form-add-budget">
          <div style="font-size:12.5px;font-weight:700;color:var(--text-secondary);">+ Agregar nuevo concepto al presupuesto</div>
          <div class="inline-add-grid">
            <input class="input input-sm" id="new-budget-name" type="text" placeholder="Ej. Viajes, Mascota..." required />
            <input class="input input-sm tabular" id="new-budget-amt" type="number" inputmode="decimal" min="0" step="10" placeholder="Monto $" required />
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select class="input input-sm" id="new-budget-group" style="flex:1;min-width:120px;">
              ${PRESUPUESTO_GRUPOS.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('')}
            </select>
            <select class="input input-sm" id="new-budget-q" style="flex:1;min-width:130px;">
              <option value="Q1">Pago: Qna 1</option>
              <option value="Q2">Pago: Qna 2</option>
              <option value="BOTH" selected>Pago: Ambas (50/50)</option>
            </select>
            <button type="submit" class="btn-pill primary">Agregar</button>
          </div>
        </form>
      </section>

      <!-- 5d. AHORROS (DEFINIR O QUITAR) -->
      <section class="card">
        <div class="kpi-header">
          <div class="kpi-title-row">
            <span class="velvet-icon-badge magenta" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" />
                <path d="M2 9v1c0 1.1.9 2 2 2h1" />
                <path d="M16 11h.01" />
              </svg>
            </span>
            <div>
              <p class="kpi-label">D · Ahorros del escenario</p>
              <p class="kpi-subline">${scen.ahorrosActivos !== false ? 'Ahorros activos en el cálculo' : 'Ahorros desactivados ($0.00)'}</p>
            </div>
          </div>
          <button type="button" class="switch-btn ${scen.ahorrosActivos !== false ? 'on' : ''}" id="toggle-master-savings" aria-label="Incluir o quitar ahorros"></button>
        </div>

        <div class="collapse-list" style="${scen.ahorrosActivos === false ? 'opacity:0.45;' : ''}">
          ${(scen.ahorros || []).map((sav) => `
            <div style="display:flex;flex-direction:column;gap:4px;">
              <div class="edit-row saving-row">
                <button type="button" class="switch-btn ${sav.activo !== false ? 'on' : ''}" data-toggle-sav="${escapeHtml(sav.id)}" aria-label="Activar meta de ahorro"></button>
                <input class="input input-sm" type="text" data-sav-name="${escapeHtml(sav.id)}" value="${escapeHtml(sav.nombre)}" placeholder="Meta" />
                <select class="input input-sm" data-sav-mode="${escapeHtml(sav.id)}">
                  <option value="fixed" ${sav.modo === 'fixed' ? 'selected' : ''}>MXN $</option>
                  <option value="percent_surplus" ${sav.modo === 'percent_surplus' ? 'selected' : ''}>% Exced.</option>
                  <option value="percent_income" ${sav.modo === 'percent_income' ? 'selected' : ''}>% Ingreso</option>
                </select>
                <input class="input input-sm tabular" type="number" inputmode="decimal" min="0" step="10" data-sav-val="${escapeHtml(sav.id)}" value="${toNumber(sav.valor)}" />
                <button type="button" class="del-btn" data-del-sav="${escapeHtml(sav.id)}" aria-label="Eliminar ahorro">${TRASH_SVG}</button>
              </div>
              <div style="text-align:right;font-size:11.5px;color:var(--accent-bright);padding-right:6px;" class="tabular" data-saving-calc="${escapeHtml(sav.id)}"></div>
            </div>
          `).join('')}
        </div>

        <button type="button" class="btn-pill" id="btn-add-saving" style="margin-top:10px;width:100%;justify-content:center;">
          + Agregar meta de ahorro
        </button>
      </section>
    `;

    refreshLiveMetrics();
    bindEvents();
  };

  const bindEvents = () => {
    const scen = getActive();

    // Toggle Mes / Qna 1 / Qna 2 en resumen
    container.querySelectorAll('[data-scen-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.scenarioPeriod = btn.dataset.scenPeriod;
        fullRender();
      });
    });

    // Seleccionar escenario
    container.querySelectorAll('[data-select-scen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scenariosState.activeId = btn.dataset.selectScen;
        persist();
        fullRender();
      });
    });

    // Definir o quitar escenario vigente
    container.querySelector('#btn-scen-set-vigente')?.addEventListener('click', () => {
      scenariosState.vigenteId = scen.id;
      persist();
      onShowToast(`"${scen.nombre}" ahora es tu escenario vigente`);
      fullRender();
    });

    container.querySelector('#btn-scen-clear-vigente')?.addEventListener('click', () => {
      scenariosState.vigenteId = null;
      persist();
      onShowToast('Se restauró el presupuesto base de LifeOS');
      fullRender();
    });

    // Gestión de escenarios
    container.querySelector('#btn-scen-new')?.addEventListener('click', () => {
      const preloadSubs = getPreloadableSubscriptions(liveData, prefs?.subscriptionSchedule || {});
      const fresh = buildScenarioFromLifeOS(
        { reglas: liveData?.reglas || {}, presupuesto: [] },
        `Escenario ${scenariosState.list.length + 1}`,
        prefs
      );
      fresh.presupuesto = [
        { id: `b_${Date.now()}_1`, grupo: 'Fijos', concepto: 'Renta', categoriaTx: 'Renta', monto: 3000, quincena: 'Q1', activo: true, notas: '' },
        { id: `b_${Date.now()}_2`, grupo: 'Despensa', concepto: 'Despensa', categoriaTx: 'Despensa', monto: 3500, quincena: 'BOTH', activo: true, notas: '' }
      ];
      if (preloadSubs.length > 0) {
        const subItems = preloadSubs.map((s, idx) => normalizeScenarioSubItem({ ...s, activo: true }, idx));
        const subTotal = round2(subItems.reduce((acc, s) => acc + s.monto, 0));
        fresh.presupuesto.push({
          id: `b_${Date.now()}_3`,
          grupo: 'Fijos',
          concepto: 'Suscripciones',
          categoriaTx: 'Suscripcion',
          monto: subTotal,
          quincena: 'BOTH',
          activo: true,
          notas: '',
          subItems
        });
      }
      scenariosState.list.push(fresh);
      scenariosState.activeId = fresh.id;
      persist();
      fullRender();
    });


    container.querySelector('#btn-scen-dup')?.addEventListener('click', () => {
      const copy = JSON.parse(JSON.stringify(scen));
      copy.id = `scen_${Date.now()}`;
      copy.nombre = `${scen.nombre} (Copia)`;
      scenariosState.list.push(copy);
      scenariosState.activeId = copy.id;
      persist();
      fullRender();
    });


    container.querySelector('#btn-scen-import')?.addEventListener('click', () => {
      const imported = buildScenarioFromLifeOS(
        liveData,
        `LifeOS ${new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })}`,
        prefs
      );
      scenariosState.list.push(imported);
      scenariosState.activeId = imported.id;
      persist();
      onShowToast('Escenario importado desde tu presupuesto LifeOS');
      fullRender();
    });

    container.querySelector('#btn-scen-del')?.addEventListener('click', () => {
      if (scenariosState.list.length <= 1) return;
      const wasVigente = scenariosState.vigenteId === scen.id;
      scenariosState.list = scenariosState.list.filter((s) => s.id !== scen.id);
      scenariosState.activeId = scenariosState.list[0].id;
      if (wasVigente) {
        scenariosState.vigenteId = null;
        onShowToast('Escenario eliminado. Se volvió al presupuesto base de LifeOS');
      }
      persist();
      fullRender();
    });


    // Nombre escenario
    container.querySelector('#input-scen-name')?.addEventListener('input', (e) => {
      scen.nombre = e.target.value;
      const pill = container.querySelector(`[data-select-scen="${scen.id}"]`);
      if (pill) {
        const star = scenariosState.vigenteId === scen.id ? '<span class="vigente-star" title="Escenario vigente">★</span>' : '';
        pill.innerHTML = `${star}${escapeHtml(scen.nombre || 'Sin nombre')}`;
      }
      persist();
    });

    // Nómina numérica y slider sincronizados
    const inpNomina = container.querySelector('#input-nomina-q');
    const rngNomina = container.querySelector('#range-nomina-q');
    inpNomina?.addEventListener('input', (e) => {
      scen.nominaQuincenal = Math.max(0, toNumber(e.target.value));
      if (rngNomina) rngNomina.value = Math.min(35000, Math.max(3000, scen.nominaQuincenal));
      persist();
      refreshLiveMetrics();
    });
    rngNomina?.addEventListener('input', (e) => {
      scen.nominaQuincenal = Math.max(0, toNumber(e.target.value));
      if (inpNomina) inpNomina.value = scen.nominaQuincenal;
      persist();
      refreshLiveMetrics();
    });

    // 2 o 3 quincenas
    container.querySelectorAll('[data-qcount]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scen.quincenasMes = Number(btn.dataset.qcount) === 3 ? 3 : 2;
        persist();
        fullRender();
      });
    });

    // Ingresos extra
    container.querySelector('#btn-add-extra')?.addEventListener('click', () => {
      scen.ingresosExtra = scen.ingresosExtra || [];
      scen.ingresosExtra.push({
        id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        concepto: 'Ingreso extra',
        monto: 1000,
        activo: true
      });
      persist();
      fullRender();
    });


    container.querySelectorAll('[data-toggle-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = scen.ingresosExtra.find((x) => x.id === btn.dataset.toggleExtra);
        if (!item) return;
        item.activo = item.activo === false;
        btn.classList.toggle('on', item.activo !== false);
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-extra-name]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.ingresosExtra.find((x) => x.id === inp.dataset.extraName);
        if (item) {
          item.concepto = inp.value;
          persist();
        }
      });
    });

    container.querySelectorAll('[data-extra-amt]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.ingresosExtra.find((x) => x.id === inp.dataset.extraAmt);
        if (item) {
          item.monto = Math.max(0, toNumber(inp.value));
          persist();
          refreshLiveMetrics();
        }
      });
    });

    container.querySelectorAll('[data-del-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scen.ingresosExtra = scen.ingresosExtra.filter((x) => x.id !== btn.dataset.delExtra);
        persist();
        fullRender();
      });
    });

    // Presupuesto editable
    container.querySelectorAll('[data-toggle-budget]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = scen.presupuesto.find((x) => x.id === btn.dataset.toggleBudget);
        if (!item) return;
        item.activo = item.activo === false;
        btn.classList.toggle('on', item.activo !== false);
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-budget-name]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.presupuesto.find((x) => x.id === inp.dataset.budgetName);
        if (item) {
          const prevConcepto = item.concepto;
          item.concepto = inp.value;
          if (!item.categoriaTx || normalizeText(item.categoriaTx) === normalizeText(prevConcepto)) {
            item.categoriaTx = inp.value.trim() || 'Concepto';
          }
          persist();
        }
      });
    });

    container.querySelectorAll('[data-budget-amt]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.presupuesto.find((x) => x.id === inp.dataset.budgetAmt);
        if (item) {
          item.monto = Math.max(0, toNumber(inp.value));
          persist();
          refreshLiveMetrics();
        }
      });
    });

    container.querySelectorAll('[data-budget-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.budgetQ;
        const item = scen.presupuesto.find((x) => x.id === id);
        if (!item) return;
        item.quincena = normalizeQuincenaMode(btn.dataset.qVal);
        container.querySelectorAll(`[data-budget-q="${id}"]`).forEach((b) => {
          b.classList.toggle('active', b.dataset.qVal === item.quincena);
        });
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-del-budget]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scen.presupuesto = scen.presupuesto.filter((x) => x.id !== btn.dataset.delBudget);
        persist();
        fullRender();
      });
    });

    container.querySelector('#form-add-budget')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameEl = container.querySelector('#new-budget-name');
      const amtEl = container.querySelector('#new-budget-amt');
      const grpEl = container.querySelector('#new-budget-group');
      const qEl = container.querySelector('#new-budget-q');
      const concepto = String(nameEl.value || '').trim();
      const monto = Math.max(0, toNumber(amtEl.value));
      const grupo = grpEl.value || 'Otros';
      const quincena = normalizeQuincenaMode(qEl?.value, 'BOTH');
      if (!concepto) return;
      const isSubNew = isSubscriptionBudgetItem({ concepto });
      const newItem = {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        grupo,
        concepto,
        categoriaTx: isSubNew ? 'Suscripcion' : concepto,
        monto,
        quincena,
        activo: true,
        notas: ''
      };
      if (isSubNew) {
        newItem.subItems = monto > 0
          ? [{
              id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              nombre: 'Suscripción 1',
              monto: round2(monto),
              quincena: quincena === 'Q2' ? 'Q2' : 'Q1',
              activo: true
            }]
          : [];
      }
      scen.presupuesto.push(newItem);
      persist();
      fullRender();
    });

    // Sub-apartado de suscripciones individuales
    const findSub = (parentId, subId) => {
      const parent = scen.presupuesto.find((x) => x.id === parentId);
      if (!parent || !Array.isArray(parent.subItems)) return { parent: null, sub: null };
      return { parent, sub: parent.subItems.find((s) => s.id === subId) || null };
    };

    container.querySelectorAll('[data-toggle-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { parent, sub } = findSub(btn.dataset.parentId, btn.dataset.toggleSub);
        if (!parent || !sub) return;
        sub.activo = sub.activo === false;
        btn.classList.toggle('on', sub.activo !== false);
        parent.monto = computeBudgetItemTotals({ ...parent, activo: true }).total;
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-sub-name]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const { sub } = findSub(inp.dataset.parentId, inp.dataset.subName);
        if (sub) {
          sub.nombre = inp.value;
          persist();
        }
      });
    });

    container.querySelectorAll('[data-sub-amt]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const { parent, sub } = findSub(inp.dataset.parentId, inp.dataset.subAmt);
        if (!parent || !sub) return;
        sub.monto = round2(Math.max(0, toNumber(inp.value)));
        parent.monto = computeBudgetItemTotals({ ...parent, activo: true }).total;
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-sub-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subId = btn.dataset.subQ;
        const parentId = btn.dataset.parentId;
        const { parent, sub } = findSub(parentId, subId);
        if (!parent || !sub) return;
        sub.quincena = btn.dataset.qVal === 'Q2' ? 'Q2' : 'Q1';
        container.querySelectorAll(`[data-sub-q="${subId}"][data-parent-id="${parentId}"]`).forEach((b) => {
          b.classList.toggle('active', b.dataset.qVal === sub.quincena);
        });
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-del-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parent = scen.presupuesto.find((x) => x.id === btn.dataset.parentId);
        if (!parent || !Array.isArray(parent.subItems)) return;
        parent.subItems = parent.subItems.filter((s) => s.id !== btn.dataset.delSub);
        if (parent.subItems.length === 0) {
          parent.subItemsCleared = true;
          parent.monto = 0;
        } else {
          parent.monto = computeBudgetItemTotals({ ...parent, activo: true }).total;
        }
        persist();
        fullRender();
      });
    });

    container.querySelectorAll('[data-reload-subs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parent = scen.presupuesto.find((x) => x.id === btn.dataset.reloadSubs);
        if (!parent) return;
        const preloadSubs = getPreloadableSubscriptions(liveData, prefs?.subscriptionSchedule || {});
        if (preloadSubs.length === 0) {
          onShowToast('No hay suscripciones registradas en LifeOS para cargar.');
          return;
        }
        parent.subItems = preloadSubs.map((s, idx) => normalizeScenarioSubItem({ ...s, activo: true }, idx));
        parent.subItemsCleared = false;
        parent.monto = computeBudgetItemTotals({ ...parent, activo: true }).total;
        persist();
        onShowToast('Suscripciones cargadas desde LifeOS');
        fullRender();
      });
    });

    container.querySelectorAll('[data-form-add-sub]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const parentId = form.dataset.formAddSub;
        const parent = scen.presupuesto.find((x) => x.id === parentId);
        if (!parent) return;
        const nameEl = form.querySelector(`[data-new-sub-name="${parentId}"]`);
        const amtEl = form.querySelector(`[data-new-sub-amt="${parentId}"]`);
        const qEl = form.querySelector(`[data-new-sub-q="${parentId}"]`);
        const nombre = String(nameEl?.value || '').trim();
        const monto = round2(Math.max(0, toNumber(amtEl?.value)));
        const quincena = qEl?.value === 'Q2' ? 'Q2' : 'Q1';
        if (!nombre) return;
        parent.subItems = parent.subItems || [];
        parent.subItemsCleared = false;
        const baseId = makeSubId(nombre) || 'sub';
        const uniqueId = parent.subItems.some((s) => s.id === baseId)
          ? `${baseId}_${Date.now().toString(36).slice(-4)}`
          : baseId;
        parent.subItems.push({
          id: uniqueId,
          nombre,
          monto,
          quincena,
          activo: true
        });
        parent.monto = computeBudgetItemTotals({ ...parent, activo: true }).total;
        uiState.showScenarioSubs = true;
        persist();
        fullRender();
      });
    });

    // Ahorros
    container.querySelector('#toggle-master-savings')?.addEventListener('click', () => {
      scen.ahorrosActivos = scen.ahorrosActivos === false;
      persist();
      fullRender();
    });


    container.querySelector('#btn-add-saving')?.addEventListener('click', () => {
      scen.ahorros = scen.ahorros || [];
      scen.ahorros.push({
        id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        nombre: 'Meta de ahorro',
        modo: 'fixed',
        valor: 1000,
        activo: true
      });
      scen.ahorrosActivos = true;
      persist();
      fullRender();
    });


    container.querySelectorAll('[data-toggle-sav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = scen.ahorros.find((x) => x.id === btn.dataset.toggleSav);
        if (!item) return;
        item.activo = item.activo === false;
        btn.classList.toggle('on', item.activo !== false);
        persist();
        refreshLiveMetrics();
      });
    });

    container.querySelectorAll('[data-sav-name]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.ahorros.find((x) => x.id === inp.dataset.savName);
        if (item) {
          item.nombre = inp.value;
          persist();
        }
      });
    });

    container.querySelectorAll('[data-sav-mode]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const item = scen.ahorros.find((x) => x.id === sel.dataset.savMode);
        if (item) {
          item.modo = sel.value;
          persist();
          refreshLiveMetrics();
        }
      });
    });

    container.querySelectorAll('[data-sav-val]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const item = scen.ahorros.find((x) => x.id === inp.dataset.savVal);
        if (item) {
          item.valor = Math.max(0, toNumber(inp.value));
          persist();
          refreshLiveMetrics();
        }
      });
    });

    container.querySelectorAll('[data-del-sav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scen.ahorros = scen.ahorros.filter((x) => x.id !== btn.dataset.delSav);
        persist();
        fullRender();
      });
    });
  };

  fullRender();
}
