// ==========================================================================
// UTILITÁRIOS PUROS — Formatação, Datas, IDs e Sanitização (Anti-XSS)
// ==========================================================================

export function formatCurrency(value) {
    return Number(value || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}

export function formatDateBR(dateStr) {
    const [, month, day] = String(dateStr).split('-');
    return `${day}/${month}`;
}

export function formatMonthLabel(date) {
    const formatted = date.toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getMonthKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
}

/**
 * Retorna uma data válida dentro do mês exibido (evita datas inválidas como 31/02).
 */
export function getDefaultDateForMonth(monthDate) {
    const today = new Date();
    const lastDay = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
    const day = String(Math.min(today.getDate(), lastDay)).padStart(2, '0');
    return `${getMonthKey(monthDate)}-${day}`;
}

export function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
