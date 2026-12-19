// ==========================================================================
// SHINY TEXT — Port Vanilla JS (ES Module) do componente React Bits
// ==========================================================================

const EASINGS = {
    linear: t => t,
    smooth: t => 0.5 - Math.cos(Math.PI * t) / 2,
    snappy: t => (t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2),
};

const TRIGGERS = ['loop', 'hover', 'view'];
const FALLOFF = [0, 0.2, 0.4, 0.6, 0.8, 1];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

let paintContext = null;

function parseColor(value) {
    if (typeof document === 'undefined') return null;
    if (!paintContext) {
        paintContext = document.createElement('canvas').getContext('2d');
    }
    if (!paintContext) return null;

    paintContext.fillStyle = '#000000';
    paintContext.fillStyle = value;
    const resolved = String(paintContext.fillStyle);

    if (resolved.startsWith('#')) {
        return [1, 3, 5].map(i => parseInt(resolved.slice(i, i + 2), 16)).concat(1);
    }

    const parts = resolved.match(/[\d.]+/g);
    if (!parts || parts.length < 3) return null;

    return [
        Number(parts[0]),
        Number(parts[1]),
        Number(parts[2]),
        parts.length > 3 ? Number(parts[3]) : 1,
    ];
}

function blend(from, to, amount) {
    const channel = (a, b) =>
        Math.round(
            Math.pow(
                Math.pow(a / 255, 2.2) * (1 - amount) + Math.pow(b / 255, 2.2) * amount,
                1 / 2.2
            ) * 255
        );

    const alpha = from[3] * (1 - amount) + to[3] * amount;
    if (alpha <= 0) return 'rgba(0, 0, 0, 0)';

    const weigh = (a, b) => (a * from[3] * (1 - amount) + b * to[3] * amount) / alpha;
    const r = from[3] === to[3] ? channel(from[0], to[0]) : Math.round(weigh(from[0], to[0]));
    const g = from[3] === to[3] ? channel(from[1], to[1]) : Math.round(weigh(from[1], to[1]));
    const b = from[3] === to[3] ? channel(from[2], to[2]) : Math.round(weigh(from[2], to[2]));

    return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
}

export class ShinyText {
    constructor(element, options = {}) {
        this.root = element;
        this.textContent = options.text ?? element.textContent ?? '';
        this.glowEl = null;
        this.raf = 0;
        this.timer = 0;
        this.last = 0;
        this.alive = true;
        this.base = null;
        this.shine = null;
        this.clear = null;

        this.reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

        this.state = {
            pos: null,
            vel: 0,
            phase: 'idle',
            from: 0,
            to: 0,
            start: 0,
            duration: 1,
            resume: 0,
            flip: false,
            inside: false,
            target: 0,
            visible: true,
            seen: false,
            colors: '',
        };

        this.rawOptions = { ...options };
        this.settings = this.normalizeOptions(this.rawOptions);
        this.setupDOM();
        this.bindEvents();
        this.draw();
        this.wake();
    }

    normalizeOptions(options) {
        return {
            color: options.color ?? '#b5b5b5',
            shineColor: options.shineColor ?? '#ffffff',
            speed: Math.max(0.1, options.speed ?? 2),
            delay: Math.max(0, options.delay ?? 0),
            angle: options.angle ?? 120,
            shineWidth: clamp(options.shineWidth ?? 40, 2, 200),
            softness: clamp(options.softness ?? 0.8, 0, 1),
            bands: clamp(Math.round(options.bands ?? 1), 1, 3),
            glow: clamp(options.glow ?? 0, 0, 1),
            sign: (options.direction ?? 'left') === 'right' ? 1 : -1,
            ease: EASINGS[options.easing ?? 'smooth'] ?? EASINGS.smooth,
            trigger: TRIGGERS.includes(options.trigger) ? options.trigger : 'loop',
            yoyo: Boolean(options.yoyo),
            followPointer: Boolean(options.followPointer),
            pauseOnHover: Boolean(options.pauseOnHover),
            disabled: Boolean(options.disabled),
        };
    }

    setupDOM() {
        this.root.classList.add('shiny-text');
        this.root.textContent = this.textContent;
        this.root.style.backgroundImage = `linear-gradient(${this.settings.color}, ${this.settings.color})`;

        if (this.settings.glow > 0) {
            this.glowEl = document.createElement('span');
            this.glowEl.className = 'shiny-text__glow';
            this.glowEl.setAttribute('aria-hidden', 'true');
            this.glowEl.textContent = this.textContent;
            this.root.appendChild(this.glowEl);
        }
    }

    extent() {
        const s = this.settings;
        return s.shineWidth / 2 + (s.bands - 1) * s.shineWidth * 1.3 + 2;
    }

    entry() {
        return this.settings.sign > 0 ? -this.extent() : 100 + this.extent();
    }

    exit() {
        return this.settings.sign > 0 ? 100 + this.extent() : -this.extent();
    }

    nearest() {
        return this.state.target < 50 ? -this.extent() : 100 + this.extent();
    }

    gradient(pos, fill) {
        const s = this.settings;
        const half = s.shineWidth / 2;
        const core = half * (1 - s.softness);
        const fade = half - core;
        const stops = [];

        for (let band = 0; band < s.bands; band++) {
            const center = pos - s.sign * band * s.shineWidth * 1.3;
            const strength = 1 - band * 0.28;
            for (const side of [-1, 1]) {
                for (const f of FALLOFF) {
                    const at = center + side * (core + fade * (1 - f));
                    const amount = f * f * (3 - 2 * f) * strength;
                    stops.push([at, amount]);
                }
            }
        }

        stops.sort((a, b) => a[0] - b[0]);
        const list = stops.map(([at, amount]) => `${blend(fill, this.shine, amount)} ${at.toFixed(2)}%`);
        return `linear-gradient(${s.angle}deg, ${blend(fill, this.shine, 0)} 0%, ${list.join(', ')}, ${blend(fill, this.shine, 0)} 100%)`;
    }

    draw() {
        const s = this.settings;
        const key = `${s.color}|${s.shineColor}`;
        if (key !== this.state.colors) {
            this.state.colors = key;
            this.base = parseColor(s.color);
            this.shine = parseColor(s.shineColor);
            this.clear = this.shine ? [this.shine[0], this.shine[1], this.shine[2], 0] : null;
        }

        if (!this.base || !this.shine) {
            this.root.style.backgroundImage = `linear-gradient(${s.color}, ${s.color})`;
            return;
        }

        if (this.state.pos === null || s.disabled) {
            this.root.style.backgroundImage = `linear-gradient(${s.color}, ${s.color})`;
            if (this.glowEl) this.glowEl.style.backgroundImage = 'none';
            return;
        }

        this.root.style.backgroundImage = this.gradient(this.state.pos, this.base);
        if (this.glowEl && this.clear) {
            this.glowEl.style.backgroundImage = this.gradient(this.state.pos, this.clear);
            this.glowEl.style.opacity = String(s.glow);
        }
    }

    sweep(from, to, now) {
        const s = this.settings;
        const span = Math.abs(this.exit() - this.entry()) || 1;
        this.state.phase = 'sweep';
        this.state.from = from;
        this.state.to = to;
        this.state.start = now;
        this.state.duration = s.speed * 1000 * Math.max(0.15, Math.abs(to - from) / span);
    }

    wake() {
        if (this.raf || !this.alive) return;
        window.clearTimeout(this.timer);
        this.timer = 0;
        this.last = performance.now();
        this.raf = requestAnimationFrame(this.tick);
    }

    tick = now => {
        this.raf = 0;
        if (!this.alive) return;

        const s = this.settings;
        const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
        this.last = now;

        if (s.disabled) {
            this.state.pos = null;
            this.state.phase = 'idle';
            this.draw();
            return;
        }

        const following = s.followPointer && this.state.inside;
        if (following) {
            if (this.state.pos === null) this.state.pos = this.nearest();
            const stiffness = 220;
            this.state.vel +=
                ((this.state.target - this.state.pos) * stiffness - this.state.vel * 2 * Math.sqrt(stiffness)) * dt;
            this.state.pos += this.state.vel * dt;
            this.state.phase = 'follow';
            this.draw();
            this.raf = requestAnimationFrame(this.tick);
            return;
        }

        if (this.state.phase === 'follow') {
            this.state.vel = 0;
            this.sweep(this.state.pos ?? this.nearest(), this.nearest(), now);
        }

        if (this.state.phase === 'sweep') {
            if (s.pauseOnHover && this.state.inside) {
                this.state.start += dt * 1000;
                this.raf = requestAnimationFrame(this.tick);
                return;
            }
            const t = clamp((now - this.state.start) / this.state.duration, 0, 1);
            this.state.pos = this.state.from + (this.state.to - this.state.from) * s.ease(t);
            this.draw();
            if (t < 1) {
                this.raf = requestAnimationFrame(this.tick);
                return;
            }
            if (s.trigger !== 'loop' || this.reduce) {
                this.state.phase = 'idle';
                this.state.pos = null;
                this.draw();
                return;
            }
            this.state.phase = 'wait';
            this.state.resume = now + s.delay * 1000;
        }

        if (this.state.phase === 'wait') {
            if (!this.state.visible) return;
            if (now < this.state.resume) {
                window.clearTimeout(this.timer);
                this.timer = window.setTimeout(() => this.wake(), this.state.resume - now);
                return;
            }
            if (s.yoyo) {
                this.state.flip = !this.state.flip;
                this.sweep(
                    this.state.flip ? this.exit() : this.entry(),
                    this.state.flip ? this.entry() : this.exit(),
                    now
                );
            } else {
                this.sweep(this.entry(), this.exit(), now);
            }
            this.raf = requestAnimationFrame(this.tick);
            return;
        }

        if (this.state.phase === 'idle' && s.trigger === 'loop' && !this.reduce && this.state.visible) {
            this.state.flip = false;
            this.sweep(this.entry(), this.exit(), now);
            this.raf = requestAnimationFrame(this.tick);
        }
    };

    locate(event) {
        const s = this.settings;
        const rect = this.root.getBoundingClientRect();
        const radians = (s.angle * Math.PI) / 180;
        const dx = Math.sin(radians);
        const dy = -Math.cos(radians);
        const length = Math.abs(rect.width * dx) + Math.abs(rect.height * dy) || 1;
        const along =
            (event.clientX - rect.left - rect.width / 2) * dx +
            (event.clientY - rect.top - rect.height / 2) * dy;
        return 50 + (along / length) * 100;
    }

    bindEvents() {
        this.onEnter = event => {
            const s = this.settings;
            this.state.inside = true;
            this.state.target = this.locate(event);
            if (s.disabled) return;
            if (s.followPointer) {
                if (this.state.pos === null) this.state.pos = this.nearest();
            } else if (s.trigger === 'hover' && this.state.phase === 'idle' && !this.reduce) {
                this.sweep(this.entry(), this.exit(), performance.now());
            }
            this.wake();
        };

        this.onMove = event => {
            this.state.target = this.locate(event);
            if (this.settings.followPointer) this.wake();
        };

        this.onLeave = () => {
            this.state.inside = false;
            this.wake();
        };

        this.observer = new IntersectionObserver(entries => {
            const visible = entries.some(item => item.isIntersecting);
            this.state.visible = visible;
            const s = this.settings;
            if (!visible) return;
            if (s.trigger === 'view' && !this.state.seen && !this.reduce && !s.disabled) {
                this.state.seen = true;
                this.sweep(this.entry(), this.exit(), performance.now());
            }
            this.wake();
        });

        this.observer.observe(this.root);
        this.root.addEventListener('pointerenter', this.onEnter);
        this.root.addEventListener('pointermove', this.onMove);
        this.root.addEventListener('pointerleave', this.onLeave);
    }

    updateOptions(partial = {}) {
        this.rawOptions = { ...this.rawOptions, ...partial };
        this.settings = this.normalizeOptions(this.rawOptions);
        if (this.settings.disabled) {
            this.state.pos = null;
            this.state.phase = 'idle';
        }
        this.draw();
        this.wake();
    }

    destroy() {
        this.alive = false;
        cancelAnimationFrame(this.raf);
        window.clearTimeout(this.timer);
        this.observer?.disconnect();
        this.root.removeEventListener('pointerenter', this.onEnter);
        this.root.removeEventListener('pointermove', this.onMove);
        this.root.removeEventListener('pointerleave', this.onLeave);
    }
}
