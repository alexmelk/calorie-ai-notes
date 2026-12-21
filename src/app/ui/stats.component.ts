import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CardModule } from 'primeng/card';
import { Store } from '../services/store.service';

const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);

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
          <div class="cv"><span class="cv-l">Сегодня</span><b class="cv-v">{{ today() }}</b></div>
          <div class="cv"><span class="cv-l">Вчера</span><b class="cv-v">{{ yesterday() }}</b></div>
        </div>
      </div>

      <div class="chart" [class.has-data]="hasData()">
        @for (d of last7(); track d.key) {
          <div class="col" [class.today]="d.isToday" [title]="d.kcal + ' ккал'">
            <div class="bar-area">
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
    .chart{display:flex;align-items:flex-end;justify-content:space-between;gap:6px;height:110px;margin-top:18px;padding-top:6px}
    .col{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;min-width:0}
    .bar-area{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center}
    .bar{width:70%;max-width:34px;min-height:3px;border-radius:6px 6px 3px 3px;background:var(--accent);transition:height .5s cubic-bezier(.4,0,.2,1)}
    .bar.over{background:var(--warn)}
    .col.today .bar{outline:2px solid var(--accent2);outline-offset:1px}
    .col-label{font-size:10.5px;color:var(--muted);text-transform:lowercase}
    .col.today .col-label{color:var(--accent);font-weight:700}
    .no-data{text-align:center;font-size:12.5px;margin:10px 0 0}
  `],
})
export class Stats {
  private store = inject(Store);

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
  readonly yesterday = computed(() => this.sums().get(dayKey(Date.now() - 86400000)) || 0);
  readonly diff = computed(() => this.today() - this.yesterday());

  readonly last7 = computed(() => {
    const out: { key: string; kcal: number; label: string; isToday: boolean }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const k = dayKey(d.getTime());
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
