// ==========================================================================
// CONTEXT METER — Port Vanilla JS (ES Module) do componente React Bits
// Adaptado para orçamento financeiro mensal em Reais (R$)
// ==========================================================================

import { escapeHtml, formatCurrency } from './utils.js';

const DEFAULT_PALETTE = ['#6366f1', '#f43f5e', '#f59e0b', '#10b981', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b'];

function sanitizeAmount(n) {
    return Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0;
}

export class ContextMeter {
    constructor(container, options = {}) {
        this.container = container;
        this.title = options.title || 'Orçamento do mês';
        this.segments = Math.max(16, Math.min(96, Math.round(options.segments ?? 48)));
        this.showRemaining = options.showRemaining ?? true;
        this.onSelect = options.onSelect || null;
        this.onOpenChange = options.onOpenChange || null;

        this.open = Boolean(options.defaultOpen ?? true);
        this.hoverIndex = -1;
        this.focusedIndex = -1;
        this.pinnedIndex = -1;

        this.items = [];
        this.limit = 1;
        this.hasIncome = true;
        this.panelId = `cm-body-${Math.random().toString(36).slice(2, 8)}`;

        this.renderShell();
        this.bindEvents();
    }

    get activeIndex() {
        if (this.hoverIndex >= 0) return this.hoverIndex;
        if (this.focusedIndex >= 0) return this.focusedIndex;
        return this.pinnedIndex;
    }

    formatPercent(value, max) {
        if (max <= 0) return value > 0 ? '100%' : '0%';
        const pct = Math.round((value / max) * 100);
        return pct > 999 ? '999%+' : `${pct}%`;
    }

    renderShell() {
        const strokeWidth = Math.min(5, 138 / this.segments);
        const linesMarkup = Array.from({ length: this.segments }, (_, i) => {
            const angle = (360 * i) / this.segments;
            return `
                <g transform="rotate(${angle} 40 40)">
                    <line
                        class="context-meter__seg"
                        data-seg="${i}"
                        x1="40"
                        y1="3"
                        x2="40"
                        y2="12"
                        stroke="var(--cm-empty)"
                        stroke-width="${strokeWidth.toFixed(2)}"
                        stroke-linecap="round"
                    />
                </g>
            `;
        }).join('');

        this.container.innerHTML = `
            <div class="context-meter ${this.open ? 'is-open' : ''}">
                <div class="context-meter__panel">
                    <button
                        type="button"
                        class="context-meter__toggle"
                        aria-expanded="${this.open}"
                        aria-controls="${this.panelId}"
                    >
                        <span class="context-meter__dial" aria-hidden="true">
                            <svg viewBox="0 0 80 80" width="100%" height="100%">
                                ${linesMarkup}
                            </svg>
                            <span class="context-meter__percent">0%</span>
                        </span>
                        <span class="context-meter__reading">
                            <span class="context-meter__detail">
                                <span class="context-meter__name"></span>
                                <span class="context-meter__sub"></span>
                            </span>
                            <span class="context-meter__name context-meter__compact">0% usado</span>
                        </span>
                        <span class="context-meter__chevron" aria-hidden="true">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="m6 9 6 6 6-6"/>
                            </svg>
                        </span>
                    </button>

                    <div class="context-meter__clip" id="${this.panelId}" aria-hidden="${!this.open}">
                        <div class="context-meter__body">
                            <div class="context-meter__list"></div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        this.rootEl = this.container.querySelector('.context-meter');
        this.toggleBtn = this.container.querySelector('.context-meter__toggle');
        this.percentEl = this.container.querySelector('.context-meter__percent');
        this.nameEl = this.container.querySelector('.context-meter__detail .context-meter__name');
        this.subEl = this.container.querySelector('.context-meter__sub');
        this.compactEl = this.container.querySelector('.context-meter__compact');
        this.clipEl = this.container.querySelector('.context-meter__clip');
        this.listEl = this.container.querySelector('.context-meter__list');
        this.segEls = Array.from(this.container.querySelectorAll('.context-meter__seg'));
    }

    bindEvents() {
        this.toggleBtn.addEventListener('click', () => this.toggle());

        this.rootEl.addEventListener('keydown', event => {
            if (event.key === 'Escape' && this.open) {
                event.preventDefault();
                this.toggle();
                this.toggleBtn.focus({ preventScroll: true });
            }
        });

        this.listEl.addEventListener('pointerleave', () => {
            if (this.hoverIndex !== -1) {
                this.hoverIndex = -1;
                this.syncVisualState();
            }
        });

        this.listEl.addEventListener('pointermove', event => {
            if (event.pointerType !== 'mouse') return;
            const row = event.target.closest('.context-meter__row');
            const nextHover = row ? Number(row.dataset.index) : -1;
            if (nextHover !== this.hoverIndex) {
                this.hoverIndex = nextHover;
                this.syncVisualState();
            }
        });

        this.listEl.addEventListener('focusin', event => {
            const row = event.target.closest('.context-meter__row');
            if (row && row.matches(':focus-visible')) {
                this.focusedIndex = Number(row.dataset.index);
                this.syncVisualState();
            }
        });

        this.listEl.addEventListener('focusout', () => {
            if (this.focusedIndex !== -1) {
                this.focusedIndex = -1;
                this.syncVisualState();
            }
        });

        this.listEl.addEventListener('click', event => {
            const row = event.target.closest('.context-meter__row');
            if (!row) return;

            const idx = Number(row.dataset.index);
            this.pinnedIndex = this.pinnedIndex === idx ? -1 : idx;
            this.syncVisualState();

            if (typeof this.onSelect === 'function') {
                this.onSelect(this.pinnedIndex >= 0 ? this.items[this.pinnedIndex] : null);
            }
        });
    }

    resetSelection() {
        const hadPinned = this.pinnedIndex !== -1;
        this.hoverIndex = -1;
        this.focusedIndex = -1;
        this.pinnedIndex = -1;
        if (hadPinned && typeof this.onSelect === 'function') {
            this.onSelect(null);
        }
    }

    toggle() {
        if (this.open) {
            this.resetSelection();
        }
        this.open = !this.open;
        this.rootEl.classList.toggle('is-open', this.open);
        this.toggleBtn.setAttribute('aria-expanded', String(this.open));
        this.clipEl.setAttribute('aria-hidden', String(!this.open));
        this.syncVisualState();

        if (typeof this.onOpenChange === 'function') {
            this.onOpenChange(this.open);
        }
    }

    update({ items = [], limit = 0, hasIncome = true } = {}) {
        this.items = items.map((item, idx) => ({
            label: item.label,
            value: sanitizeAmount(item.value),
            color: item.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length],
        }));

        this.hasIncome = hasIncome;
        this.total = this.items.reduce((sum, item) => sum + item.value, 0);
        this.limit = sanitizeAmount(limit);
        this.effectiveMax = this.limit > 0 ? this.limit : Math.max(1, this.total);
        this.over = (this.limit > 0 && this.total > this.limit) || (!this.hasIncome && this.total > 0);

        if (this.pinnedIndex >= this.items.length) {
            this.pinnedIndex = -1;
        }
        this.hoverIndex = -1;
        this.focusedIndex = -1;

        this.renderList();
        this.syncVisualState();
    }

    renderList() {
        if (this.items.length === 0) {
            this.listEl.innerHTML = `<div class="context-meter__empty-msg">Sem despesas registradas neste mês.</div>`;
            return;
        }

        const rowsHtml = this.items
            .map((item, idx) => {
                const widthPct = Math.min(100, (item.value / this.effectiveMax) * 100);
                return `
                    <button type="button" class="context-meter__row" data-index="${idx}" aria-pressed="false">
                        <span class="context-meter__swatch" style="background: ${item.color}"></span>
                        <span class="context-meter__item">${escapeHtml(item.label)}</span>
                        <span class="context-meter__bar">
                            <span class="context-meter__fill" data-fill-width="${widthPct.toFixed(1)}" style="background: ${item.color}"></span>
                        </span>
                        <span class="context-meter__count">${formatCurrency(item.value)}</span>
                    </button>
                `;
            })
            .join('');

        let footerHtml = '';
        if (this.showRemaining || this.over) {
            const label = !this.hasIncome && this.total > 0
                ? 'Sem receitas no mês'
                : this.over
                    ? 'Acima da renda'
                    : 'Disponível';
            const remainingVal = this.hasIncome
                ? formatCurrency(Math.abs(this.limit - this.total))
                : formatCurrency(this.total);

            footerHtml = `
                <div class="context-meter__remaining ${this.over ? 'is-over' : ''}">
                    <span>${label}</span>
                    <span>${remainingVal}</span>
                </div>
            `;
        }

        this.listEl.innerHTML = rowsHtml + footerHtml;
    }

    syncVisualState() {
        const activeIdx = this.activeIndex;
        const chosen = activeIdx >= 0 ? this.items[activeIdx] : null;

        // Calcula os limites acumulados para cada segmento do dial
        let acc = 0;
        const ends = this.items.map(item => {
            acc += item.value;
            return acc / this.effectiveMax;
        });

        this.segEls.forEach((line, i) => {
            const pos = (i + 0.5) / this.segments;
            const owner = ends.findIndex(end => end > pos);
            const segItem = owner >= 0 ? this.items[owner] : null;
            const isLit = Boolean(chosen && owner === activeIdx);
            const isDimmed = Boolean(chosen && !isLit);

            line.setAttribute('stroke', segItem ? segItem.color : 'var(--cm-empty)');
            line.classList.toggle('is-lit', isLit);
            line.classList.toggle('is-dimmed', isDimmed);
        });

        const pctValue = chosen ? chosen.value : this.total;
        const pctBase = this.limit > 0 ? this.limit : this.total;
        const pctText = this.formatPercent(pctValue, pctBase);

        this.percentEl.textContent = pctText;
        this.percentEl.classList.toggle('is-over', this.over && !chosen);

        this.nameEl.textContent = chosen ? chosen.label : this.title;
        if (chosen) {
            const shareOfExpenses = this.total > 0 ? Math.round((chosen.value / this.total) * 100) : 0;
            this.subEl.textContent = `${formatCurrency(chosen.value)} (${shareOfExpenses}% dos gastos)`;
        } else if (this.hasIncome && this.limit > 0) {
            this.subEl.textContent = `${formatCurrency(this.total)} / ${formatCurrency(this.limit)}`;
        } else {
            this.subEl.textContent = `${formatCurrency(this.total)} em despesas`;
        }

        const totalPctText = this.formatPercent(this.total, pctBase);
        this.compactEl.textContent = `${totalPctText} usado`;
        this.compactEl.classList.toggle('is-over', this.over);

        this.toggleBtn.setAttribute(
            'aria-label',
            `${this.title}, ${formatCurrency(this.total)} gastos${this.hasIncome ? ` de ${formatCurrency(this.limit)}` : ''}${this.over ? ', acima do limite' : ''}`
        );

        // Atualiza linhas e barras animadas
        const rows = this.listEl.querySelectorAll('.context-meter__row');
        rows.forEach((row, idx) => {
            const isActive = activeIdx === idx;
            row.dataset.active = isActive ? 'true' : 'false';
            row.setAttribute('aria-pressed', String(this.pinnedIndex === idx));

            const fill = row.querySelector('.context-meter__fill');
            if (fill) {
                fill.style.width = this.open ? `${fill.dataset.fillWidth}%` : '0%';
                fill.classList.toggle('is-dimmed', Boolean(chosen && !isActive));
            }
        });
    }
}
