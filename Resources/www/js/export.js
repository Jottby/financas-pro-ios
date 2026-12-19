// ==========================================================================
// EXPORTAÇÃO — Planilha CSV compatível com Excel (UTF-8 BOM)
// ==========================================================================

import { getMonthKey } from './utils.js';

export function exportTransactionsCSV(monthTransactions, currentDate) {
    if (!monthTransactions || monthTransactions.length === 0) {
        return false;
    }

    const monthKey = getMonthKey(currentDate);
    const header = 'Data;Tipo;Descrição;Categoria;Status;Valor';

    const rows = monthTransactions.map(tx => {
        const typeLabel = tx.type === 'income' ? 'Receita' : 'Despesa';
        const statusLabel = tx.status === 'paid' ? 'Pago/Recebido' : 'Pendente';
        const amountLabel = Number(tx.amount).toFixed(2).replace('.', ',');
        const safeDescription = String(tx.description).replace(/"/g, '""');
        const safeCategory = String(tx.category).replace(/"/g, '""');

        return `${tx.date};${typeLabel};"${safeDescription}";"${safeCategory}";${statusLabel};${amountLabel}`;
    });

    const csvContent = [header, ...rows].join('\n');
    const filename = `financas_${monthKey}.csv`;

    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.exportCsv === 'function') {
        return Boolean(window.AndroidBridge.exportCsv(filename, csvContent));
    }

    if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.iosBridge) {
        window.webkit.messageHandlers.iosBridge.postMessage({
            action: 'exportCsv',
            filename,
            content: csvContent,
        });
        return true;
    }

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
    return true;
}
