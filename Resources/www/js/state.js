// ==========================================================================
// ESTADO DA APLICAÇÃO — Dados em Memória e Regras de Negócio (CRUD)
// ==========================================================================

import { createDemoTransactions, loadTransactions, saveTransactions } from './storage.js';
import { generateId, getMonthKey } from './utils.js';

const today = new Date();

const state = {
    currentDate: new Date(today.getFullYear(), today.getMonth(), 1),
    transactions: [],
    quickFilter: 'all', // 'all' | 'expense' | 'income' | 'pending'
};

export function initState() {
    state.transactions = loadTransactions(state.currentDate);
}

export function getCurrentDate() {
    return state.currentDate;
}

export function shiftMonth(delta) {
    state.currentDate = new Date(
        state.currentDate.getFullYear(),
        state.currentDate.getMonth() + delta,
        1
    );
}

export function setQuickFilter(filter) {
    state.quickFilter = filter;
}

export function getMonthTransactions() {
    const key = getMonthKey(state.currentDate);
    return state.transactions.filter(tx => tx.date.startsWith(key));
}

export function getFilteredTransactions({ search = '', category = 'all' } = {}) {
    const term = search.trim().toLowerCase();
    const quick = state.quickFilter;

    return getMonthTransactions()
        .filter(tx => {
            const matchSearch =
                !term ||
                tx.description.toLowerCase().includes(term) ||
                tx.category.toLowerCase().includes(term);

            const matchQuick =
                quick === 'all' ||
                (quick === 'pending' ? tx.status === 'pending' : tx.type === quick);

            const matchCategory = category === 'all' || tx.category === category;
            return matchSearch && matchQuick && matchCategory;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
}

export function getTransactionById(id) {
    return state.transactions.find(tx => tx.id === id) || null;
}

export function upsertTransaction(data) {
    const isUpdate = Boolean(data.id);
    const tx = {
        id: data.id || generateId(),
        type: data.type,
        description: data.description.trim(),
        amount: Number(data.amount),
        date: data.date,
        category: data.category,
        status: data.status,
    };

    if (isUpdate) {
        const index = state.transactions.findIndex(item => item.id === tx.id);
        if (index !== -1) {
            state.transactions[index] = tx;
        }
    } else {
        state.transactions.push(tx);
    }

    saveTransactions(state.transactions);
    return { tx, isUpdate };
}

export function removeTransaction(id) {
    state.transactions = state.transactions.filter(tx => tx.id !== id);
    saveTransactions(state.transactions);
}

export function toggleTransactionStatus(id) {
    const tx = getTransactionById(id);
    if (!tx) return null;

    tx.status = tx.status === 'paid' ? 'pending' : 'paid';
    saveTransactions(state.transactions);
    return tx;
}

export function resetToDemo() {
    state.transactions = createDemoTransactions(state.currentDate);
    saveTransactions(state.transactions);
}
