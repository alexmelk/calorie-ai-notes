import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { Entry } from '../models';
import { Store } from '../services/store.service';
import { EntryItem } from './entry-item.component';

type ViewMode = 'month' | 'week' | 'day';

const key = (d: Date) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x.toISOString().slice(0, 10); };
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const startOfWeek = (d: Date) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pad = (n: number) => String(n).padStart(2, '0');

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [ButtonModule, TagModule, EntryItem],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cal">
      <div class="cal-toolbar">
        <div class="seg">
          @for (m of modes; track m.value) {
            <button class="seg-btn" [class.on]="mode() === m.value" (click)="setMode(m.value)">{{ m.label }}</button>
          }
        </div>
        <div class="grow"></div>
        <p-button icon="pi pi-chevron-left" [text]="true" severity="secondary" size="small" (onClick)="shift(-1)" />
        <p-button label="Сегодня" [text]="true" severity="secondary" size="small" (onClick)="goToday()" />
        <p-button icon="pi pi-chevron-right" [text]="true" severity="secondary" size="small" (onClick)="shift(1)" />
      </div>

      <div class="cal-title">{{ periodLabel() }}</div>

      @if (mode() !== 'day') {
        <div class="weekdays">
          @for (w of weekHeads; track $index) { <span>{{ w }}</span> }
        </div>
      }

      @if (mode() === 'month') {
        <div class="grid month">
          @for (d of monthCells(); track d.getTime()) {
            <button class="cell"
              [class.other]="!isCurrentMonth(d)"
              [class.today]="isToday(d)"
              [class.sel]="isSelected(d)"
              [class.has]="sumFor(d) > 0"
              [style.background]="cellBg(d)"
              (click)="pick(d)">
              <span class="dnum">{{ d.getDate() }}</span>
              @if (sumFor(d)) { <span class="kkcal">{{ sumFor(d) }}</span> }
            </button>
          }
        </div>
      } @else if (mode() === 'week') {
        <div class="grid week">
          @for (d of weekCells(); track d.getTime()) {
            <button class="cell wide"
              [class.today]="isToday(d)"
              [class.sel]="isSelected(d)"
              [class.has]="sumFor(d) > 0"
              [style.background]="cellBg(d)"
              (click)="pick(d)">
              <span class="wlabel">{{ d.toLocaleDateString('ru',{weekday:'short'}) }}</span>
              <span class="dnum">{{ d.getDate() }}</span>
              @if (sumFor(d)) { <span class="kkcal big">{{ sumFor(d) }}</span> }
            </button>
          }
        </div>
      } @else {
        <div class="day-head">
          <div>
            <div class="day-title">{{ selectedLabel() }}</div>
            <div class="sub">{{ count() }} записей</div>
          </div>
          <p-tag severity="success" [rounded]="true"><span class="pi pi-bolt"></span>&nbsp;{{ selectedDaySum() }} ккал</p-tag>
        </div>
      }

      <div class="between period-sum">
        <span class="muted">Σ за {{ periodSumLabel() }}</span>
        <div class="wrap">
          <p-tag severity="success" [rounded]="true">{{ periodTotals().k }} ккал</p-tag>
          <p-tag severity="secondary" [rounded]="true">Б {{ periodTotals().p }}</p-tag>
          <p-tag severity="secondary" [rounded]="true">Ж {{ periodTotals().f }}</p-tag>
          <p-tag severity="secondary" [rounded]="true">У {{ periodTotals().c }}</p-tag>
        </div>
      </div>

      <div class="day-entries">
        @if (mode() !== 'day') {
          <div class="between sel-head">
            <strong>Выбрано: {{ selectedShort() }}</strong>
            <span class="muted">{{ dayEntries().length }} записей · {{ selectedDaySum() }} ккал</span>
          </div>
        }
        @for (e of dayEntries(); track e.id) {
          <app-entry-item [entry]="e" [busy]="busyId() === e.id" (edit)="edit.emit($event)" (del)="del.emit($event)" (recalc)="recalc.emit($event)" />
        } @empty {
          <p class="empty">В этот день пусто.</p>
        }
      </div>
    </div>
  `,
  styles: [`
    .cal{--gap:6px}
    .cal-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px}
    .seg{display:inline-flex;background:var(--card2);border:1px solid var(--line);border-radius:10px;padding:3px;gap:3px}
    .seg-btn{background:transparent;border:0;color:var(--muted);padding:6px 12px;font:inherit;font-size:13px;border-radius:8px;cursor:pointer;font-weight:600}
    .seg-btn.on{background:var(--accent);color:#04130a}
    .grow{flex:1}
    .cal-title{font-weight:700;font-size:16px;margin-bottom:8px;text-transform:capitalize}
    .weekdays{display:grid;grid-template-columns:repeat(7,1fr);gap:var(--gap);font-size:11px;color:var(--muted);text-transform:uppercase;text-align:center;margin-bottom:4px}
    .grid{display:grid;gap:var(--gap)}
    .grid.month,.grid.week{grid-template-columns:repeat(7,1fr)}
    .cell{position:relative;aspect-ratio:1/1;background:var(--card);border:1px solid var(--line);border-radius:10px;color:var(--txt);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;font:inherit;min-height:44px}
    .cell.wide{aspect-ratio:auto;height:88px}
    .cell:hover{border-color:var(--accent)}
    .cell .dnum{font-size:14px;font-weight:600}
    .cell .wlabel{font-size:11px;color:var(--muted);text-transform:capitalize}
    .cell .kkcal{font-size:10.5px;color:var(--muted);line-height:1;margin-top:2px}
    .cell .kkcal.big{font-size:12px;color:var(--soft);font-weight:600}
    .cell.today{border-color:var(--accent2)}
    .cell.sel{outline:2px solid var(--accent);outline-offset:-2px}
    .cell.other{opacity:.45}
    .day-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px}
    .day-title{font-size:16px;font-weight:700;text-transform:capitalize}
    .period-sum{margin:14px 0 8px;padding-top:10px;border-top:1px dashed var(--line)}
    .sel-head{margin:12px 0 8px}
    .empty{text-align:center;color:var(--muted);padding:16px 0}
    .sub{color:var(--muted);font-size:12px;margin:2px 0 0}
    .muted{color:var(--muted)}
    .wrap{display:flex;gap:6px;flex-wrap:wrap}
    .between{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
    @media (max-width:520px){
      .cal{--gap:4px}
      .cal-toolbar{gap:4px}
      .seg{flex:1 1 100%;justify-content:space-between}
      .seg-btn{flex:1;padding:8px 6px}
      .cell{min-height:44px;border-radius:8px}
      .cell .dnum{font-size:13px}
      .cell .kkcal{font-size:9px}
      .cell.wide{height:76px}
      .weekdays{font-size:10px}
      .cal-title{font-size:15px}
    }
    @media (max-width:380px){
      .cell .kkcal{display:none}
      .cell{min-height:40px}
    }
  `],
})
export class Calendar {
  private store = inject(Store);

  readonly busyId = input<number | null>(null);
  readonly edit = output<Entry>();
  readonly del = output<number>();
  readonly recalc = output<Entry>();

  mode = signal<ViewMode>('month');
  anchor = signal<Date>(startOfDay(new Date()));
  selected = signal<Date>(startOfDay(new Date()));

  modes: { label: string; value: ViewMode }[] = [
    { label: 'Месяц', value: 'month' },
    { label: 'Неделя', value: 'week' },
    { label: 'День', value: 'day' },
  ];
  weekHeads = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  private totalsMap = computed<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    for (const e of this.store.entries()) {
      if (e.source === 'manual') continue;
      const k = key(new Date(e.ts));
      m[k] = (m[k] || 0) + e.kcal;
    }
    return m;
  });

  monthCells = computed(() => {
    const a = this.anchor();
    const first = new Date(a.getFullYear(), a.getMonth(), 1);
    const from = startOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => addDays(from, i));
  });
  weekCells = computed(() => {
    const from = startOfWeek(this.anchor());
    return Array.from({ length: 7 }, (_, i) => addDays(from, i));
  });

  dayEntries = computed<Entry[]>(() => {
    const k = key(this.selected());
    return this.store.entries().filter(e => key(new Date(e.ts)) === k);
  });
  selectedDaySum = computed(() => this.totalsMap()[key(this.selected())] || 0);
  count = computed(() => this.dayEntries().length);

  periodTotals = computed(() => {
    const [from, to] = this.range();
    const f = from.getTime(), t = to.getTime();
    return this.store.entries().filter(e => e.ts >= f && e.ts < t)
      .reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p, f: a.f + e.f, c: a.c + e.c }), { k: 0, p: 0, f: 0, c: 0 });
  });
  periodLabel = computed(() => {
    const a = this.anchor();
    if (this.mode() === 'month') return a.toLocaleDateString('ru', { month: 'long', year: 'numeric' });
    if (this.mode() === 'week') {
      const s = startOfWeek(a), e = addDays(s, 6);
      return `${pad(s.getDate())}.${pad(s.getMonth() + 1)} — ${pad(e.getDate())}.${pad(e.getMonth() + 1)}.${e.getFullYear()}`;
    }
    return a.toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  });
  periodSumLabel = computed(() => this.mode() === 'month' ? 'месяц' : this.mode() === 'week' ? 'неделю' : 'день');
  selectedLabel = computed(() => this.selected().toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  selectedShort = computed(() => this.selected().toLocaleDateString('ru', { day: 'numeric', month: 'long' }));

  private range(): [Date, Date] {
    const a = this.anchor();
    if (this.mode() === 'month') return [new Date(a.getFullYear(), a.getMonth(), 1), new Date(a.getFullYear(), a.getMonth() + 1, 1)];
    if (this.mode() === 'week') { const s = startOfWeek(a); return [s, addDays(s, 7)]; }
    const d = startOfDay(this.selected());
    return [d, addDays(d, 1)];
  }

  sumFor(d: Date): number { return this.totalsMap()[key(d)] || 0; }
  isCurrentMonth(d: Date): boolean { const a = this.anchor(); return d.getMonth() === a.getMonth() && d.getFullYear() === a.getFullYear(); }
  isToday(d: Date): boolean { return key(d) === key(new Date()); }
  isSelected(d: Date): boolean { return key(d) === key(this.selected()); }
  cellBg(d: Date): string {
    const sum = this.sumFor(d);
    if (!sum) return '';
    const goal = this.store.settings().goal || 2000;
    const r = Math.min(1.3, sum / goal);
    const a = Math.round((0.10 + 0.55 * r) * 100) / 100;
    return `rgba(16, 185, 129, ${a})`;
  }

  setMode(m: ViewMode) { this.mode.set(m); this.selected.set(startOfDay(this.anchor())); }
  pick(d: Date) { this.anchor.set(startOfDay(d)); this.selected.set(startOfDay(d)); }
  goToday() { const t = startOfDay(new Date()); this.anchor.set(t); this.selected.set(t); }
  shift(dir: -1 | 1) {
    const m = this.mode();
    this.anchor.update(d => {
      if (m === 'month') { const x = new Date(d); x.setMonth(x.getMonth() + dir); return x; }
      if (m === 'week') return addDays(d, 7 * dir);
      return addDays(d, dir);
    });
    this.selected.set(startOfDay(this.anchor()));
  }
}
