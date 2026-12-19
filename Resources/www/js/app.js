// ==========================================================================
// PONTO DE ENTRADA — Orquestração, PWA Offline e Eventos
// ==========================================================================

import { renderCategoryChart } from './charts.js';
import { ContextMeter } from './context-meter.js';
import { exportTransactionsCSV } from './export.js';
import { ShinyText } from './shiny-text.js';
import {
    getCurrentDate,
    getFilteredTransactions,
    getMonthTransactions,
    getTransactionById,
    initState,
    removeTransaction,
    resetToDemo,
    setQuickFilter,
    shiftMonth,
    toggleTransactionStatus,
    upsertTransaction,
} from './state.js';
import { loadTheme, saveTheme } from './storage.js';
import {
    applyTheme,
    closeModal,
    getFilterValues,
    getFormData,
    initBrandShinyText,
    initBudgetMeter,
    isDarkTheme,
    isModalOpen,
    openModal,
    populateCategoryFilter,
    refreshIcons,
    renderBudgetMeter,
    renderKPIs,
    renderMonthLabel,
    renderTransactions,
    setFormType,
    setMobileTab,
    showToast,
    updateOnlineStatus,
    updateQuickFilterChips,
} from './ui.js';

function renderApp() {
    const currentDate = getCurrentDate();
    renderMonthLabel(currentDate);

    const monthTransactions = getMonthTransactions();
    const filteredTransactions = getFilteredTransactions(getFilterValues());

    renderKPIs(monthTransactions);
    renderTransactions(filteredTransactions);
    renderBudgetMeter(monthTransactions);
    renderCategoryChart(monthTransactions);
    refreshIcons();
}

function handleToggleTheme() {
    const nextTheme = isDarkTheme() ? 'light' : 'dark';
    applyTheme(nextTheme);
    saveTheme(nextTheme);
    renderCategoryChart(getMonthTransactions());
}

function handleExportCSV() {
    const exported = exportTransactionsCSV(getMonthTransactions(), getCurrentDate());
    showToast(exported ? 'Planilha CSV exportada!' : 'Sem dados para exportar neste mês.');
}

function handleSaveTransaction(event) {
    event.preventDefault();
    const data = getFormData();
    if (!data) {
        showToast('Preencha uma descrição e um valor válido.');
        return;
    }

    const { isUpdate } = upsertTransaction(data);
    closeModal();
    renderApp();
    showToast(isUpdate ? 'Lançamento atualizado!' : 'Lançamento adicionado!');
}

function handleResetDemo() {
    const confirmed = window.confirm('Deseja substituir os lançamentos atuais pelos dados de exemplo?');
    if (!confirmed) return;

    resetToDemo();
    renderApp();
    showToast('Dados de exemplo restaurados!');
}

function handleTransactionAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;

    const { action, id } = button.dataset;

    if (action === 'toggle-status') {
        toggleTransactionStatus(id);
        renderApp();
    } else if (action === 'edit') {
        const tx = getTransactionById(id);
        if (tx) openModal(getCurrentDate(), tx);
    } else if (action === 'delete') {
        removeTransaction(id);
        renderApp();
        showToast('Lançamento removido!');
    }
}

function handleQuickFilterClick(event) {
    const chip = event.target.closest('button[data-quick-filter]');
    if (!chip) return;

    const nextFilter = chip.dataset.quickFilter;
    setQuickFilter(nextFilter);
    updateQuickFilterChips(nextFilter);
    renderApp();
}

function handleMobileTabChange(tab) {
    setMobileTab(tab);
    if (tab === 'analytics') {
        requestAnimationFrame(() => renderCategoryChart(getMonthTransactions()));
    }
}

function handleKeyDown(event) {
    if (event.key === 'Escape' && isModalOpen()) {
        closeModal();
        return;
    }

    const targetTag = event.target.tagName;
    const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';
    if (!isTyping && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'n') {
        if (!isModalOpen()) {
            event.preventDefault();
            openModal(getCurrentDate());
        }
    }
}

function registerServiceWorker() {
    if (window.AndroidBridge || window.webkit?.messageHandlers?.iosBridge || !('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
            // Ignora falha em contextos sem HTTPS/localhost
        });
    });
}

// Botão Voltar nativo do Android: fecha modal ou volta para a aba Extrato
window.__handleAndroidBack = () => {
    if (isModalOpen()) {
        closeModal();
        return true;
    }
    const main = document.getElementById('appMain');
    if (main && main.getAttribute('data-mobile-tab') === 'analytics') {
        handleMobileTabChange('home');
        return true;
    }
    return false;
};

function bindEvents() {
    document.getElementById('btnExportCsv').addEventListener('click', handleExportCSV);
    document.getElementById('btnToggleTheme').addEventListener('click', handleToggleTheme);
    document.getElementById('btnNewTransaction').addEventListener('click', () => openModal(getCurrentDate()));
    document.getElementById('btnFabNewTransaction').addEventListener('click', () => openModal(getCurrentDate()));
    document.getElementById('btnPrevMonth').addEventListener('click', () => {
        shiftMonth(-1);
        renderApp();
    });
    document.getElementById('btnNextMonth').addEventListener('click', () => {
        shiftMonth(1);
        renderApp();
    });

    document.getElementById('btnResetDemo').addEventListener('click', handleResetDemo);
    document.getElementById('btnResetDemoMobile').addEventListener('click', handleResetDemo);

    // Abas da barra inferior (mobile)
    document.getElementById('tabHome').addEventListener('click', () => handleMobileTabChange('home'));
    document.getElementById('tabAnalytics').addEventListener('click', () => handleMobileTabChange('analytics'));

    // Filtros
    document.getElementById('quickFilterChips').addEventListener('click', handleQuickFilterClick);
    document.getElementById('searchInput').addEventListener('input', renderApp);
    document.getElementById('filterCategory').addEventListener('change', renderApp);

    // Modal / Bottom Sheet
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('btnCancelModal').addEventListener('click', closeModal);
    document.getElementById('btnTypeExpense').addEventListener('click', () => setFormType('expense'));
    document.getElementById('btnTypeIncome').addEventListener('click', () => setFormType('income'));
    document.getElementById('transactionForm').addEventListener('submit', handleSaveTransaction);

    document.getElementById('transactionModal').addEventListener('click', event => {
        if (event.target.id === 'transactionModal') {
            closeModal();
        }
    });

    // Delegação de eventos para lista desktop e mobile
    document.getElementById('transactionsTableBody').addEventListener('click', handleTransactionAction);
    document.getElementById('transactionsMobileList').addEventListener('click', handleTransactionAction);

    // Status de conectividade + atalhos
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    document.addEventListener('keydown', handleKeyDown);
}

document.addEventListener('DOMContentLoaded', () => {
    applyTheme(loadTheme());
    initState();
    initBrandShinyText(ShinyText);
    initBudgetMeter(ContextMeter);
    populateCategoryFilter();
    bindEvents();
    updateOnlineStatus();
    renderApp();
});

registerServiceWorker();
