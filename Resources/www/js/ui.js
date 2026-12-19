// ==========================================================================
// INTERFACE (DOM) — Renderização Mobile-First, Abas, Bottom Sheet e Toast
// ==========================================================================

import { ALL_CATEGORY_NAMES, CATEGORIES, CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR } from './config.js';
import { renderIcons } from './icons.js';
import {
    escapeHtml,
    formatCurrency,
    formatDateBR,
    formatMonthLabel,
    getDefaultDateForMonth,
} from './utils.js';

let currentFormType = 'expense';
let toastTimer = null;
let brandShiny = null;
let brandProShiny = null;

function getShinyPalette(isDark) {
    return isDark
        ? { color: '#b5b5b5', shineColor: '#ffffff' }
        : { color: '#1e293b', shineColor: '#818cf8' };
}

function getProShinyPalette(isDark) {
    return isDark
        ? { color: '#3b82f6', shineColor: '#e0f2fe' }
        : { color: '#1d4ed8', shineColor: '#93c5fd' };
}

export function initBrandShinyText(ShinyTextClass) {
    const isDark = isDarkTheme();

    const el = document.getElementById('brandShinyText');
    if (el) {
        const palette = getShinyPalette(isDark);
        brandShiny = new ShinyTextClass(el, {
            text: 'Finanças',
            color: palette.color,
            shineColor: palette.shineColor,
            speed: 2,
            shineWidth: 40,
            softness: 0.8,
            trigger: 'loop',
        });
    }

    const proEl = document.getElementById('brandProShinyText');
    if (proEl) {
        const proPalette = getProShinyPalette(isDark);
        brandProShiny = new ShinyTextClass(proEl, {
            text: 'Pro',
            color: proPalette.color,
            shineColor: proPalette.shineColor,
            speed: 2,
            shineWidth: 40,
            softness: 0.8,
            trigger: 'loop',
        });
    }
}

// ==========================================
// TEMA E COR DA BARRA DO CELULAR
// ==========================================
export function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);

    const themeLabel = document.getElementById('themeLabel');
    if (themeLabel) {
        themeLabel.textContent = isDark ? 'Claro' : 'Escuro';
    }

    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#020617' : '#f8fafc');
    }

    if (brandShiny) {
        brandShiny.updateOptions(getShinyPalette(isDark));
    }
    if (brandProShiny) {
        brandProShiny.updateOptions(getProShinyPalette(isDark));
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.setSystemTheme === 'function') {
        window.AndroidBridge.setSystemTheme(isDark);
    }
    if (window.webkit?.messageHandlers?.iosBridge) {
        window.webkit.messageHandlers.iosBridge.postMessage({
            action: 'setSystemTheme',
            isDark,
        });
    }
}

export function isDarkTheme() {
    return document.documentElement.classList.contains('dark');
}

// ==========================================
// ABAS MOBILE (EXTRATO / ANÁLISES)
// ==========================================
export function setMobileTab(tab) {
    const main = document.getElementById('appMain');
    if (main) {
        main.setAttribute('data-mobile-tab', tab);
    }

    document.querySelectorAll('.bottom-nav-tab').forEach(btn => {
        const isActive = btn.dataset.tab === tab;
        btn.classList.toggle('is-active', isActive);
        if (isActive) {
            btn.setAttribute('aria-current', 'page');
        } else {
            btn.removeAttribute('aria-current');
        }
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==========================================
// CABEÇALHO E FILTROS
// ==========================================
export function renderMonthLabel(currentDate) {
    const label = document.getElementById('currentMonthLabel');
    if (label) {
        label.textContent = formatMonthLabel(currentDate);
    }
}

export function populateCategoryFilter() {
    const select = document.getElementById('filterCategory');
    if (!select) return;

    const currentValue = select.value;
    select.innerHTML =
        `<option value="all">Todas cat.</option>` +
        ALL_CATEGORY_NAMES.map(cat => {
            const safeCat = escapeHtml(cat);
            const selected = cat === currentValue ? 'selected' : '';
            return `<option value="${safeCat}" ${selected}>${safeCat}</option>`;
        }).join('');
}

export function updateQuickFilterChips(activeFilter) {
    document.querySelectorAll('#quickFilterChips .chip').forEach(chip => {
        chip.classList.toggle('is-active', chip.dataset.quickFilter === activeFilter);
    });
}

export function getFilterValues() {
    return {
        search: document.getElementById('searchInput')?.value || '',
        category: document.getElementById('filterCategory')?.value || 'all',
    };
}

// ==========================================
// CARDS DE KPI
// ==========================================
export function renderKPIs(monthTransactions) {
    const incomes = monthTransactions.filter(tx => tx.type === 'income');
    const expenses = monthTransactions.filter(tx => tx.type === 'expense');

    const totalIncome = incomes.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const totalExpense = expenses.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const balance = totalIncome - totalExpense;

    const balanceEl = document.getElementById('kpiBalance');
    balanceEl.textContent = formatCurrency(balance);
    balanceEl.classList.toggle('kpi-value--expense', balance < 0);

    document.getElementById('kpiIncome').textContent = formatCurrency(totalIncome);
    document.getElementById('kpiIncomeCount').textContent = `${incomes.length} entrada(s)`;

    document.getElementById('kpiExpense').textContent = formatCurrency(totalExpense);
    document.getElementById('kpiExpenseCount').textContent = `${expenses.length} saída(s)`;

    const percent =
        totalIncome > 0
            ? Math.min(Math.round((totalExpense / totalIncome) * 100), 100)
            : (totalExpense > 0 ? 100 : 0);

    document.getElementById('kpiPercent').textContent = `${percent}%`;

    const bar = document.getElementById('kpiProgressBar');
    bar.style.width = `${percent}%`;
    bar.classList.remove('progress-fill--ok', 'progress-fill--warn', 'progress-fill--danger');

    if (percent > 90) {
        bar.classList.add('progress-fill--danger');
    } else if (percent > 70) {
        bar.classList.add('progress-fill--warn');
    } else {
        bar.classList.add('progress-fill--ok');
    }
}

// ==========================================
// TABELA DESKTOP + EXTRATO MOBILE
// ==========================================
function buildStatusBadge(tx) {
    const isIncome = tx.type === 'income';
    const isPaid = tx.status === 'paid';
    const safeId = escapeHtml(tx.id);
    const statusClass = isPaid ? 'status-badge--paid' : 'status-badge--pending';
    const statusText = isPaid ? (isIncome ? 'Recebido' : 'Pago') : 'Pendente';

    return `
        <button type="button" data-action="toggle-status" data-id="${safeId}" title="Toque para alternar status" class="status-badge ${statusClass}">
            <span class="dot dot--sm"></span>
            ${statusText}
        </button>
    `;
}

export function renderTransactions(transactions) {
    const tbody = document.getElementById('transactionsTableBody');
    const mobileList = document.getElementById('transactionsMobileList');
    const emptyState = document.getElementById('emptyState');

    if (transactions.length === 0) {
        tbody.innerHTML = '';
        mobileList.innerHTML = '';
        emptyState.classList.remove('is-hidden');
        return;
    }

    emptyState.classList.add('is-hidden');

    tbody.innerHTML = transactions
        .map(tx => {
            const isIncome = tx.type === 'income';
            const catColor = CATEGORY_COLORS[tx.category] || DEFAULT_CATEGORY_COLOR;
            const safeId = escapeHtml(tx.id);
            const safeDesc = escapeHtml(tx.description);
            const safeCat = escapeHtml(tx.category);
            const amountClass = isIncome ? 'tx-amount--income' : 'tx-amount--expense';
            const sign = isIncome ? '+' : '-';

            return `
                <tr>
                    <td class="tx-date">${formatDateBR(tx.date)}</td>
                    <td class="tx-desc">${safeDesc}</td>
                    <td>
                        <span class="category-pill">
                            <span class="dot" style="background-color: ${catColor}"></span>
                            ${safeCat}
                        </span>
                    </td>
                    <td>${buildStatusBadge(tx)}</td>
                    <td class="text-right tx-amount ${amountClass}">
                        ${sign} ${formatCurrency(tx.amount)}
                    </td>
                    <td class="text-center">
                        <div class="row-actions">
                            <button type="button" data-action="edit" data-id="${safeId}" class="action-btn action-btn--edit" title="Editar" aria-label="Editar ${safeDesc}">
                                <i data-icon="pencil" class="icon-sm"></i>
                            </button>
                            <button type="button" data-action="delete" data-id="${safeId}" class="action-btn action-btn--delete" title="Excluir" aria-label="Excluir ${safeDesc}">
                                <i data-icon="trash-2" class="icon-sm"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        })
        .join('');

    mobileList.innerHTML = transactions
        .map(tx => {
            const isIncome = tx.type === 'income';
            const catColor = CATEGORY_COLORS[tx.category] || DEFAULT_CATEGORY_COLOR;
            const safeId = escapeHtml(tx.id);
            const safeDesc = escapeHtml(tx.description);
            const safeCat = escapeHtml(tx.category);
            const amountClass = isIncome ? 'tx-amount--income' : 'tx-amount--expense';
            const sign = isIncome ? '+' : '-';

            return `
                <article class="mobile-tx-item">
                    <div class="mobile-tx-top">
                        <div class="mobile-tx-avatar" aria-hidden="true">
                            <span class="dot" style="background-color: ${catColor}"></span>
                        </div>
                        <div class="mobile-tx-info">
                            <p class="mobile-tx-title">${safeDesc}</p>
                            <div class="mobile-tx-meta">
                                <span>${safeCat}</span>
                                <span aria-hidden="true">•</span>
                                <span class="tx-date">${formatDateBR(tx.date)}</span>
                            </div>
                        </div>
                        <p class="tx-amount mobile-tx-amount ${amountClass}">
                            ${sign} ${formatCurrency(tx.amount)}
                        </p>
                    </div>
                    <div class="mobile-tx-bottom">
                        ${buildStatusBadge(tx)}
                        <div class="row-actions">
                            <button type="button" data-action="edit" data-id="${safeId}" class="mobile-action-btn mobile-action-btn--edit" title="Editar" aria-label="Editar ${safeDesc}">
                                <i data-icon="pencil" class="icon-sm"></i>
                            </button>
                            <button type="button" data-action="delete" data-id="${safeId}" class="mobile-action-btn mobile-action-btn--delete" title="Excluir" aria-label="Excluir ${safeDesc}">
                                <i data-icon="trash-2" class="icon-sm"></i>
                            </button>
                        </div>
                    </div>
                </article>
            `;
        })
        .join('');
}

// ==========================================
// MEDIDOR INTERATIVO DE ORÇAMENTO (CONTEXT METER)
// ==========================================
let budgetMeter = null;

export function initBudgetMeter(ContextMeterClass) {
    const container = document.getElementById('budgetContextMeter');
    if (!container) return;

    budgetMeter = new ContextMeterClass(container, {
        title: 'Orçamento do mês',
        segments: 48,
        defaultOpen: true,
        showRemaining: true,
    });
}

export function renderBudgetMeter(monthTransactions = []) {
    if (!budgetMeter) return;

    const incomes = monthTransactions.filter(tx => tx.type === 'income');
    const expenses = monthTransactions.filter(tx => tx.type === 'expense');

    const totalIncome = incomes.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const totalsByCat = {};

    for (const tx of expenses) {
        totalsByCat[tx.category] = (totalsByCat[tx.category] || 0) + (Number(tx.amount) || 0);
    }

    const items = Object.entries(totalsByCat)
        .sort((a, b) => b[1] - a[1])
        .map(([label, value]) => ({
            label,
            value,
            color: CATEGORY_COLORS[label] || DEFAULT_CATEGORY_COLOR,
        }));

    budgetMeter.update({
        items,
        limit: totalIncome,
        hasIncome: totalIncome > 0,
    });
}

// ==========================================
// MODAL / BOTTOM SHEET
// ==========================================
export function setFormType(type) {
    currentFormType = type;

    const btnExp = document.getElementById('btnTypeExpense');
    const btnInc = document.getElementById('btnTypeIncome');

    btnExp.classList.toggle('is-active-expense', type === 'expense');
    btnInc.classList.toggle('is-active-income', type === 'income');

    btnExp.setAttribute('aria-pressed', String(type === 'expense'));
    btnInc.setAttribute('aria-pressed', String(type === 'income'));

    const catSelect = document.getElementById('txCategory');
    catSelect.innerHTML = CATEGORIES[type]
        .map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)}</option>`)
        .join('');
}

export function openModal(currentDate, tx = null) {
    const modal = document.getElementById('transactionModal');
    modal.classList.remove('is-hidden');
    document.body.classList.add('modal-open');

    if (tx) {
        document.getElementById('modalTitle').textContent = 'Editar Lançamento';
        document.getElementById('txId').value = tx.id;
        setFormType(tx.type);
        document.getElementById('txDescription').value = tx.description;
        document.getElementById('txAmount').value = Number(tx.amount).toFixed(2).replace('.', ',');
        document.getElementById('txDate').value = tx.date;

        const catSelect = document.getElementById('txCategory');
        if (!Array.from(catSelect.options).some(opt => opt.value === tx.category)) {
            const option = document.createElement('option');
            option.value = tx.category;
            option.textContent = tx.category;
            catSelect.appendChild(option);
        }
        catSelect.value = tx.category;
        document.getElementById('txStatus').value = tx.status;
    } else {
        document.getElementById('modalTitle').textContent = 'Novo Lançamento';
        document.getElementById('transactionForm').reset();
        document.getElementById('txId').value = '';
        setFormType('expense');
        document.getElementById('txDate').value = getDefaultDateForMonth(currentDate);
    }

    document.getElementById('txDescription').focus();
}

export function closeModal() {
    const modal = document.getElementById('transactionModal');
    modal.classList.add('is-hidden');
    document.body.classList.remove('modal-open');
}

export function isModalOpen() {
    const modal = document.getElementById('transactionModal');
    return Boolean(modal && !modal.classList.contains('is-hidden'));
}

function parseLocalizedAmount(rawValue) {
    const cleaned = String(rawValue || '').trim().replace(/\s+/g, '');
    if (!cleaned) return NaN;

    // Aceita "1.250,50", "45,50" e "45.50"
    const normalized = cleaned.includes(',')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned;

    return Number(normalized);
}

export function getFormData() {
    const amount = parseLocalizedAmount(document.getElementById('txAmount').value);
    const description = document.getElementById('txDescription').value.trim();

    if (!description || !Number.isFinite(amount) || amount <= 0) {
        return null;
    }

    return {
        id: document.getElementById('txId').value,
        type: currentFormType,
        description,
        amount: Math.round(amount * 100) / 100,
        date: document.getElementById('txDate').value,
        category: document.getElementById('txCategory').value,
        status: document.getElementById('txStatus').value,
    };
}

// ==========================================
// TOAST E ÍCONES
// ==========================================
export function showToast(message) {
    const toast = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = message;
    toast.classList.remove('is-hidden');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('is-hidden');
    }, 2800);
}

export function refreshIcons() {
    renderIcons();
}

export function updateOnlineStatus() {
    const banner = document.getElementById('offlineBanner');
    if (!banner) return;
    if (window.AndroidBridge || window.webkit?.messageHandlers?.iosBridge) {
        banner.classList.add('is-hidden');
        return;
    }
    banner.classList.toggle('is-hidden', navigator.onLine);
}
