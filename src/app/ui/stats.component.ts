import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CardModule } from 'primeng/card';
import { Store } from '../services/store.service';
import { dayKey, shiftDays } from '../utils/date.util';

@Component({
  selector: 'app-stats',
  standalone: true,
  imports: [CardModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-card class="block">
      <div class="between">
        <span class="p-card-title"><span class="pi pi-chart-line"></span> Статистика</span>
        <span class="muted week-avg">ср. за 7 дн: <b>{{ weekAvg() }}</b> ккал</span>
      </div>

      <div class="compare">
        <div class="delta {{ deltaClass() }}">
          <span class="pi {{ deltaIcon() }}"></span>
          <span class="delta-num">{{ deltaText() }}</span>
        </div>
        <div class="delta-sub">по сравнению со вчера</div>
        <div class="compare-vals">
          <div class="cv"><span class="cv-l">Вчера</span><b class="cv-v">{{ yesterday() }}</b></div>
          <div class="cv"><span class="cv-l">Сегодня</span><b class="cv-v">{{ today() }}</b></div>
        </div>
      </div>

      <div class="chart" [class.has-data]="hasData()">
        @for (d of last7(); track d.key) {
          <div class="col" [class.today]="d.isToday" [class.sel]="showVal(d)"
            (mouseenter)="hoverKey.set(d.key)" (mouseleave)="hoverKey.set(null)" (click)="togglePin(d)">
            <div class="bar-area">
              @if (showVal(d)) { <span class="bar-val" [style.bottom]="'calc(' + barPct(d.kcal) + '% + 4px)'">{{ d.kcal }}</span> }
              <div class="bar" [style.height.%]="barPct(d.kcal)" [class.over]="d.kcal > goal()"></div>
            </div>
            <span class="col-label">{{ d.label }}</span>
          </div>
        }
      </div>
      @if (!hasData()) { <p class="muted no-data">Пока нет данных — добавь первую заметку.</p> }
    </p-card>
  `,
  styles: [`
    .week-avg{font-size:12px}
    .week-avg b{color:var(--txt)}
    .compare{margin:14px 0 6px;text-align:center}
    .delta{display:inline-flex;align-items:center;gap:8px;font-size:26px;font-weight:800;line-height:1}
    .delta .pi{font-size:20px}
    .delta.up{color:var(--warn)}
    .delta.down{color:var(--accent)}
    .delta.same{color:var(--muted)}
    .delta-sub{color:var(--muted);font-size:12px;margin-top:6px}
    .compare-vals{display:flex;justify-content:center;gap:26px;margin-top:14px}
    .cv{display:flex;flex-direction:column;gap:2px}
    .cv-l{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.4px}
    .cv-v{font-size:18px}
    .chart{display:flex;align-items:flex-end;justify-content:space-between;gap:6px;height:120px;margin-top:18px;padding-top:20px}
    .col{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;min-width:0;cursor:pointer}
    .bar-area{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center;position:relative}
    .bar{width:70%;max-width:34px;min-height:3px;border-radius:6px 6px 3px 3px;background:var(--accent);transition:height .5s cubic-bezier(.4,0,.2,1)}
    .bar.over{background:var(--warn)}
    .col.today .bar{outline:2px solid var(--accent2);outline-offset:1px}
    .col.sel .bar{filter:brightness(1.12)}
    .bar-val{
      position:absolute;left:50%;transform:translateX(-50%);
      font-size:10px;font-weight:700;color:var(--txt);
      background:var(--card2);border:1px solid var(--line);border-radius:6px;
      padding:1px 6px;white-space:nowrap;pointer-events:none;z-index:2;
      animation:cnFadeIn .15s ease both;
    }
    .col-label{font-size:10.5px;color:var(--muted);text-transform:lowercase}
    .col.today .col-label{color:var(--accent);font-weight:700}
    .col.sel .col-label{color:var(--txt)}
    .no-data{text-align:center;font-size:12.5px;margin:10px 0 0}
  `],
})
export class Stats {
  private store = inject(Store);

  readonly hoverKey = signal<string | null>(null);
  readonly pinnedKey = signal<string | null>(null);

  showVal(d: { key: string }): boolean { return this.hoverKey() === d.key || this.pinnedKey() === d.key; }
  togglePin(d: { key: string }) { this.pinnedKey.update(k => (k === d.key ? null : d.key)); }

  readonly goal = computed(() => this.store.settings().goal || 2000);

  private sums = computed(() => {
    const m = new Map<string, number>();
    for (const e of this.store.entries()) {
      if (e.source === 'manual') continue;
      const k = dayKey(e.ts);
      m.set(k, (m.get(k) || 0) + e.kcal);
    }
    return m;
  });

  readonly today = computed(() => this.sums().get(dayKey(Date.now())) || 0);
  readonly yesterday = computed(() => this.sums().get(dayKey(shiftDays(new Date(), -1))) || 0);
  readonly diff = computed(() => this.today() - this.yesterday());

  readonly last7 = computed(() => {
    const out: { key: string; kcal: number; label: string; isToday: boolean }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = shiftDays(new Date(), -i);
      const k = dayKey(d);
      out.push({ key: k, kcal: this.sums().get(k) || 0, label: d.toLocaleDateString('ru', { weekday: 'short' }), isToday: i === 0 });
    }
    return out;
  });

  readonly hasData = computed(() => this.last7().some(d => d.kcal > 0));
  readonly maxBar = computed(() => Math.max(this.goal(), ...this.last7().map(d => d.kcal), 1));
  readonly weekAvg = computed(() => Math.round(this.last7().reduce((a, d) => a + d.kcal, 0) / 7));

  barPct(kcal: number): number { return Math.max(3, Math.round((kcal / this.maxBar()) * 100)); }
  deltaText(): string {
    const d = this.diff();
    if (d === 0) return 'на уровне вчера';
    return (d > 0 ? '+' : '−') + Math.abs(d) + ' ккал';
  }
  deltaClass(): string { const d = this.diff(); return d > 0 ? 'up' : d < 0 ? 'down' : 'same'; }
  deltaIcon(): string { const d = this.diff(); return d > 0 ? 'pi-arrow-up' : d < 0 ? 'pi-arrow-down' : 'pi-minus'; }
}
