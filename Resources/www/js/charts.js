// ==========================================================================
// GRÁFICOS — Gráfico de Rosca em Canvas 2D Nativo (100% Offline, Zero CDN)
// ==========================================================================

import { CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR } from './config.js';
import { escapeHtml, formatCurrency } from './utils.js';

let chartSlices = [];
let pointerBound = false;

function handleCanvasPointer(event) {
    const canvas = event.currentTarget;
    const tooltip = document.getElementById('chartTooltip');
    if (!tooltip || chartSlices.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const hit = chartSlices.find(slice => {
        const dist = Math.hypot(x - slice.cx, y - slice.cy);
        if (dist < slice.innerR || dist > slice.outerR) return false;
        let angle = Math.atan2(y - slice.cy, x - slice.cx);
        if (angle < -Math.PI / 2) angle += Math.PI * 2;
        return angle >= slice.startAngle && angle <= slice.endAngle;
    });

    tooltip.textContent = hit ? `${hit.label}: ${formatCurrency(hit.value)}` : '';
    canvas.style.cursor = hit ? 'pointer' : 'default';
}

export function renderCategoryChart(monthTransactions = []) {
    const canvas = document.getElementById('categoryChart');
    const legend = document.getElementById('chartLegend');
    const emptyState = document.getElementById('chartEmptyState');
    const tooltip = document.getElementById('chartTooltip');
    if (!canvas || !emptyState) return;

    if (tooltip) tooltip.textContent = '';

    if (!pointerBound) {
        canvas.addEventListener('pointerdown', handleCanvasPointer);
        canvas.addEventListener('pointermove', event => {
            if (event.pointerType === 'mouse') handleCanvasPointer(event);
        });
        canvas.addEventListener('pointerleave', () => {
            if (tooltip) tooltip.textContent = '';
        });
        pointerBound = true;
    }

    const expenses = monthTransactions.filter(tx => tx.type === 'expense');

    if (expenses.length === 0) {
        chartSlices = [];
        canvas.classList.add('is-hidden');
        if (legend) legend.classList.add('is-hidden');
        emptyState.classList.remove('is-hidden');
        return;
    }

    canvas.classList.remove('is-hidden');
    if (legend) legend.classList.remove('is-hidden');
    emptyState.classList.add('is-hidden');

    const totalsByCategory = {};
    for (const tx of expenses) {
        totalsByCategory[tx.category] = (totalsByCategory[tx.category] || 0) + (Number(tx.amount) || 0);
    }

    const entries = Object.entries(totalsByCategory).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, val]) => sum + val, 0);
    if (total <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 216;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const styles = getComputedStyle(document.documentElement);
    const surfaceBg = styles.getPropertyValue('--bg-surface').trim() || '#0f172a';
    const textPrimary = styles.getPropertyValue('--text-primary').trim() || '#f1f5f9';
    const textMuted = styles.getPropertyValue('--text-muted').trim() || '#94a3b8';

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.45;
    const innerR = outerR * 0.66;

    let startAngle = -Math.PI / 2;
    chartSlices = [];

    for (const [label, value] of entries) {
        const endAngle = startAngle + (value / total) * Math.PI * 2;
        const color = CATEGORY_COLORS[label] || DEFAULT_CATEGORY_COLOR;

        ctx.beginPath();
        ctx.arc(cx, cy, outerR, startAngle, endAngle);
        ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = surfaceBg;
        ctx.stroke();

        chartSlices.push({ label, value, startAngle, endAngle, outerR, innerR, cx, cy });
        startAngle = endAngle;
    }

    // Texto central
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textMuted;
    ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Total Gastos', cx, cy - 10);

    ctx.fillStyle = textPrimary;
    ctx.font = '700 14px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(formatCurrency(total), cx, cy + 10);

    if (legend) {
        legend.innerHTML = entries
            .map(([label]) => {
                const color = CATEGORY_COLORS[label] || DEFAULT_CATEGORY_COLOR;
                return `
                    <span class="chart-legend-item">
                        <span class="chart-legend-dot" style="background-color: ${color}"></span>
                        ${escapeHtml(label)}
                    </span>
                `;
            })
            .join('');
    }
}
