// ==========================================================================
// PERSISTÊNCIA — Leitura e Escrita Segura em LocalStorage
// ==========================================================================

import { STORAGE_KEYS } from './config.js';
import { getMonthKey } from './utils.js';

export function createDemoTransactions(referenceDate) {
    const prefix = getMonthKey(referenceDate);
    return [
        { id: '1', type: 'income', description: 'Salário Mensal', amount: 5800.00, date: `${prefix}-05`, category: 'Salário', status: 'paid' },
        { id: '2', type: 'income', description: 'Projeto Freelance UI', amount: 1200.00, date: `${prefix}-12`, category: 'Freelance', status: 'paid' },
        { id: '3', type: 'expense', description: 'Aluguel e Condomínio', amount: 1850.00, date: `${prefix}-08`, category: 'Moradia', status: 'paid' },
        { id: '4', type: 'expense', description: 'Supermercado do Mês', amount: 920.50, date: `${prefix}-10`, category: 'Alimentação', status: 'paid' },
        { id: '5', type: 'expense', description: 'Plano de Saúde', amount: 450.00, date: `${prefix}-15`, category: 'Saúde', status: 'paid' },
        { id: '6', type: 'expense', description: 'Combustível', amount: 280.00, date: `${prefix}-14`, category: 'Transporte', status: 'paid' },
        { id: '7', type: 'expense', description: 'Streaming & Softwares', amount: 119.90, date: `${prefix}-18`, category: 'Assinaturas', status: 'pending' },
        { id: '8', type: 'expense', description: 'Jantar Fim de Semana', amount: 165.00, date: `${prefix}-16`, category: 'Lazer', status: 'paid' },
    ];
}

export function loadTransactions(referenceDate) {
    try {
        if (typeof window !== 'undefined' && Array.isArray(window.__IOS_INITIAL_DATA__)) {
            const nativeData = window.__IOS_INITIAL_DATA__;
            localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(nativeData));
            return nativeData;
        }
        const raw = localStorage.getItem(STORAGE_KEYS.DATA);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch {
        // Se o armazenamento estiver corrompido ou bloqueado, carrega dados iniciais
    }

    const demo = createDemoTransactions(referenceDate);
    saveTransactions(demo);
    return demo;
}

export function saveTransactions(transactions) {
    const serialized = JSON.stringify(transactions);
    try {
        localStorage.setItem(STORAGE_KEYS.DATA, serialized);
    } catch {
        // Ignora erro caso o navegador bloqueie escrita em modo privado/quota cheia
    }
    try {
        if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.iosBridge) {
            window.webkit.messageHandlers.iosBridge.postMessage({
                action: 'saveData',
                payload: serialized,
            });
        }
    } catch {
        // Ignora caso a ponte não esteja disponível
    }
}

export function loadTheme() {
    try {
        if (typeof window !== 'undefined' && typeof window.__IOS_INITIAL_THEME__ === 'string') {
            return window.__IOS_INITIAL_THEME__;
        }
        return localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
    } catch {
        return 'dark';
    }
}

export function saveTheme(theme) {
    try {
        localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
        // Ignora erro de escrita
    }
    try {
        if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.iosBridge) {
            window.webkit.messageHandlers.iosBridge.postMessage({
                action: 'saveTheme',
                theme,
            });
        }
    } catch {
        // Ignora caso a ponte não esteja disponível
    }
}
