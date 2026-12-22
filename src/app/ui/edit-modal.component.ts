import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { TextareaModule } from 'primeng/textarea';
import { Entry, FoodItem } from '../models';

interface Draft { text: string; kcal: number; p: number; f: number; c: number; items: FoodItem[]; }

@Component({
  selector: 'app-edit-modal',
  standalone: true,
  imports: [FormsModule, DialogModule, ButtonModule, InputTextModule, InputNumberModule, TextareaModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-dialog [header]="entry()?.text ? 'Правка записи' : 'Правка'" [visible]="true" [modal]="true"
      [style]="{ width: 'min(600px, 94vw)' }" [draggable]="false" [resizable]="false" (onHide)="close.emit()">

      <div class="edit-wrap">
        <div class="edit-scroll">
          <div class="stack">
            <div>
              <label class="field-label">Описание</label>
              <textarea rows="2" pInputTextarea [autoResize]="true" style="width:100%" [(ngModel)]="draft().text"></textarea>
            </div>

            <div class="grid-4">
              <div><label class="field-label">Ккал</label><p-inputnumber [(ngModel)]="draft().kcal" [showButtons]="false" [useGrouping]="false" inputId="k"/></div>
              <div><label class="field-label">Белки</label><p-inputnumber [(ngModel)]="draft().p" [showButtons]="false" [useGrouping]="false" [minFractionDigits]="0" [maxFractionDigits]="1" inputId="p"/></div>
              <div><label class="field-label">Жиры</label><p-inputnumber [(ngModel)]="draft().f" [showButtons]="false" [useGrouping]="false" [maxFractionDigits]="1" inputId="f"/></div>
              <div><label class="field-label">Углеводы</label><p-inputnumber [(ngModel)]="draft().c" [showButtons]="false" [useGrouping]="false" [maxFractionDigits]="1" inputId="c"/></div>
            </div>

            <div class="between items-title">
              <strong style="font-size:14px">Блюда</strong>
              <div class="wrap">
                <p-button label="Добавить" icon="pi pi-plus" [text]="true" size="small" (onClick)="addItem()" />
                <p-button label="Σ пересчитать" icon="pi pi-calculator" [text]="true" size="small" severity="info" (onClick)="recalc()" />
              </div>
            </div>

            <div class="items-list">
              @for (it of draft().items; track $index) {
                <div class="item-card">
                  <div class="item-top">
                    <input pInputText class="item-name" placeholder="Название блюда" [(ngModel)]="it.name" />
                    <p-button icon="pi pi-times" [text]="true" severity="danger" size="small" (onClick)="removeItem($index)" />
                  </div>
                  <div class="item-nums">
                    <label>г<p-inputnumber size="small" [(ngModel)]="it.grams" [showButtons]="false" [useGrouping]="false" [minFractionDigits]="0" [maxFractionDigits]="0" /></label>
                    <label>ккал<p-inputnumber size="small" [(ngModel)]="it.kcal" [showButtons]="false" [useGrouping]="false" [minFractionDigits]="0" [maxFractionDigits]="0" /></label>
                    <label>Б<p-inputnumber size="small" [(ngModel)]="it.p" [showButtons]="false" [useGrouping]="false" [maxFractionDigits]="1" /></label>
                    <label>Ж<p-inputnumber size="small" [(ngModel)]="it.f" [showButtons]="false" [useGrouping]="false" [maxFractionDigits]="1" /></label>
                    <label>У<p-inputnumber size="small" [(ngModel)]="it.c" [showButtons]="false" [useGrouping]="false" [maxFractionDigits]="1" /></label>
                  </div>
                </div>
              } @empty {
                <p class="sub">Блюд нет — «Добавить» или «Σ пересчитать».</p>
              }
            </div>
          </div>
        </div>

        <div class="edit-actions">
          <p-button label="Отмена" severity="secondary" text (onClick)="close.emit()" />
          <p-button label="Сохранить" icon="pi pi-check" (onClick)="save()" />
        </div>
      </div>
    </p-dialog>
  `,
  styles: [`
    .field-label{display:block;font-size:12px;color:var(--muted);margin:0 0 6px}
    /* ограничиваем высоту и фиксируем панель действий снизу — кнопка «Сохранить» всегда видна */
    .edit-wrap{display:flex;flex-direction:column;max-height:72vh}
    .edit-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden}
    .edit-actions{
      flex:0 0 auto;display:flex;gap:10px;justify-content:flex-end;
      padding-top:12px;margin-top:10px;border-top:1px solid var(--line);
      padding-bottom:env(safe-area-inset-bottom);
    }
    .items-title{margin-top:4px}
    .items-list{display:flex;flex-direction:column;gap:8px}
    .item-card{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--card2)}
    .item-top{display:flex;align-items:center;gap:8px}
    .item-name{flex:1 1 auto;min-width:0}
    .item-nums{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:8px}
    .item-nums label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--muted)}
    .item-nums p-inputnumber{width:100%}
    :host ::ng-deep .p-dialog-content{overflow-x:hidden}
    :host ::ng-deep .p-inputnumber-input{width:100%}
    @media (max-width:520px){
      .item-nums{grid-template-columns:repeat(3,1fr)}
      .edit-actions{flex-direction:column-reverse}
      .edit-actions .p-button{width:100%;justify-content:center}
    }
  `],
})
export class EditModal {
  readonly entry = input.required<Entry>();
  readonly saved = output<Entry>();
  readonly close = output<void>();

  draft = signal<Draft>({ text: '', kcal: 0, p: 0, f: 0, c: 0, items: [] });

  constructor() {
    effect(() => {
      const e = this.entry();
      this.draft.set({ text: e.text, kcal: e.kcal, p: e.p, f: e.f, c: e.c, items: (e.items || []).map(i => ({ ...i })) });
    });
  }

  addItem() { this.draft.update(d => ({ ...d, items: [...d.items, { name: '', grams: null, kcal: 0, p: 0, f: 0, c: 0 }] })); }
  removeItem(i: number) { this.draft.update(d => ({ ...d, items: d.items.filter((_, k) => k !== i) })); }
  recalc() {
    const s = this.draft().items.reduce((a, i) => ({ k: a.k + (+i.kcal || 0), p: a.p + (+i.p || 0), f: a.f + (+i.f || 0), c: a.c + (+i.c || 0) }), { k: 0, p: 0, f: 0, c: 0 });
    this.draft.update(d => ({ ...d, kcal: Math.round(s.k), p: +s.p.toFixed(1), f: +s.f.toFixed(1), c: +s.c.toFixed(1) }));
  }
  save() {
    const d = this.draft(), src = this.entry();
    const items = d.items.filter(i => (i.name && i.name.trim()) || +i.kcal)
      .map(i => ({ name: i.name, grams: i.grams == null ? null : +i.grams, kcal: +i.kcal || 0, p: +i.p || 0, f: +i.f || 0, c: +i.c || 0 }));
    this.saved.emit({
      ...src, text: d.text.trim() || src.text,
      kcal: +d.kcal || 0, p: +d.p || 0, f: +d.f || 0, c: +d.c || 0, items,
      source: src.source === 'manual' ? 'local' : src.source,
      note: ((src.note ? src.note + ' · ' : '') + 'отредактировано').slice(-90),
    });
  }
}
