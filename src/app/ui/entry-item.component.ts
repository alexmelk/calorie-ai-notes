import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MenuModule } from 'primeng/menu';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { MenuItem } from 'primeng/api';
import { Entry } from '../models';

@Component({
  selector: 'app-entry-item',
  standalone: true,
  imports: [CardModule, ButtonModule, TagModule, MenuModule, ProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-card class="entry-card">
      <div class="pos-rel">
        @if (busy()) {
          <div class="overlay-spin">
            <p-progress-spinner [style]="{width:'34px',height:'34px'}" strokeWidth="5" ariaLabel="Пересчёт" />
            <span class="sub">Пересчитываю…</span>
          </div>
        }

        <div class="between entry-head">
          <div class="wrap head-tags">
            <p-tag severity="success" [rounded]="true"><span class="pi pi-bolt"></span>&nbsp;{{ entry().kcal }} ккал</p-tag>
            <p-tag severity="secondary" [rounded]="true">Б {{ entry().p }}</p-tag>
            <p-tag severity="secondary" [rounded]="true">Ж {{ entry().f }}</p-tag>
            <p-tag severity="secondary" [rounded]="true">У {{ entry().c }}</p-tag>
            <p-tag [severity]="srcSev()" [rounded]="true"><span [class]="'pi ' + srcIcon()"></span>&nbsp;{{ srcLabel() }}</p-tag>
          </div>
          <div class="head-act">
            <p-button icon="pi pi-ellipsis-v" [text]="true" severity="secondary" (onClick)="menu.toggle($event)" />
            <p-menu #menu [popup]="true" [model]="menuItems()" appendTo="body" />
          </div>
        </div>

        @if (entry().image) { <img class="entry-photo" [src]="entry().image" alt="Фото еды" /> }
        <div class="entry-text">{{ entry().text }}</div>
        @if (entry().note) { <p class="sub">{{ entry().note }}</p> }
        @for (i of entry().items; track $index) {
          <div class="item-line"><span class="k">{{ i.name }}{{ i.grams ? ' · ' + i.grams + ' г' : '' }}</span><span class="v">{{ i.kcal }} ккал · Б{{ i.p }} Ж{{ i.f }} У{{ i.c }}</span></div>
        }
        <div class="sub entry-time"><span class="pi pi-clock"></span> {{ time() }}</div>
      </div>
    </p-card>
  `,
  styles: [`
    :host{display:block;margin-bottom:12px}
    .entry-card ::ng-deep .p-card-body{padding:14px 16px}
    .entry-head{align-items:flex-start;gap:8px;flex-wrap:nowrap}
    .head-tags{flex:1 1 auto;min-width:0;flex-wrap:wrap}
    .head-act{flex:0 0 auto;display:flex;align-items:flex-start}
    .entry-photo{display:block;width:100%;max-height:200px;object-fit:cover;border-radius:10px;margin:8px 0}
    .entry-text{margin:10px 0 6px;white-space:pre-wrap;color:#cdd6df;font-size:14px}
    .entry-time{margin-top:8px;display:inline-flex;align-items:center;gap:6px}
  `],
})
export class EntryItem {
  readonly entry = input.required<Entry>();
  readonly busy = input<boolean>(false);
  readonly edit = output<Entry>();
  readonly del = output<number>();
  readonly recalc = output<Entry>();

  readonly menuItems = computed<MenuItem[]>(() => [
    { label: 'Пересчитать', icon: 'pi pi-refresh', disabled: this.busy(), command: () => this.recalc.emit(this.entry()) },
    { label: 'Править', icon: 'pi pi-pencil', command: () => this.edit.emit(this.entry()) },
    { separator: true },
    { label: 'Удалить', icon: 'pi pi-trash', command: () => this.del.emit(this.entry().id) },
  ]);

  srcIcon(): string { return { ai: 'pi-bot', local: 'pi-book', manual: 'pi-pencil' }[this.entry().source] || 'pi-info'; }
  srcLabel(): string { return { ai: 'ИИ', local: 'словарь', manual: 'вручную' }[this.entry().source] || ''; }
  srcSev(): any { return { ai: 'info', local: 'warn', manual: 'secondary' }[this.entry().source] || 'secondary'; }
  time(): string { return new Date(this.entry().ts).toLocaleString('ru', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
}
