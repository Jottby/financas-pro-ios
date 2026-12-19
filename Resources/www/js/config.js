// ==========================================================================
// CONFIGURAÇÕES E CONSTANTES DA APLICAÇÃO
// ==========================================================================

export const STORAGE_KEYS = {
    DATA: 'financasPro_data',
    THEME: 'financasPro_theme',
};

export const DEFAULT_CATEGORY_COLOR = '#64748b';

export const CATEGORIES = {
    expense: [
        { id: 'Moradia', color: '#6366f1' },
        { id: 'Alimentação', color: '#f43f5e' },
        { id: 'Transporte', color: '#f59e0b' },
        { id: 'Saúde', color: '#10b981' },
        { id: 'Lazer', color: '#8b5cf6' },
        { id: 'Educação', color: '#06b6d4' },
        { id: 'Assinaturas', color: '#ec4899' },
        { id: 'Outros', color: '#64748b' },
    ],
    income: [
        { id: 'Salário', color: '#10b981' },
        { id: 'Freelance', color: '#3b82f6' },
        { id: 'Investimentos', color: '#8b5cf6' },
        { id: 'Outros', color: '#64748b' },
    ],
};

export const CATEGORY_COLORS = Object.fromEntries(
    [...CATEGORIES.expense, ...CATEGORIES.income].map(({ id, color }) => [id, color])
);

export const ALL_CATEGORY_NAMES = [
    ...new Set([
        ...CATEGORIES.expense.map(c => c.id),
        ...CATEGORIES.income.map(c => c.id),
    ]),
];
