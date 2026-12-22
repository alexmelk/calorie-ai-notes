import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MenuModule } from 'primeng/menu';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { MenuItem } from 'primeng/api';
import { Entry } from '../models';
import { Store } from '../services/store.service';
import { CloudSync } from '../services/cloud-sync.service';

type SyncState = 'off' | 'syncing' | 'pending' | 'synced' | 'error';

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

        <div class="entry-foot">
          <span class="sub entry-time"><span class="pi pi-clock"></span> {{ time() }}</span>
          <span class="sync {{ syncState() }}" [title]="syncTitle()">
            <span class="pi {{ syncIcon() }}" [class.spin-icon]="syncState() === 'syncing'"></span>{{ syncText() }}
          </span>
        </div>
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
    .entry-text{margin:10px 0 6px;white-space:pre-wrap;color:var(--soft);font-size:14px}
    .entry-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap}
    .entry-time{display:inline-flex;align-items:center;gap:6px}
    .sync{display:inline-flex;align-items:center;gap:5px;font-size:11px;white-space:nowrap}
    .sync.synced{color:var(--accent)}
    .sync.pending{color:var(--warn)}
    .sync.syncing{color:var(--accent2)}
    .sync.error{color:var(--danger)}
    .sync.off{color:var(--muted)}
    .spin-icon{animation:spinIcon 1s linear infinite}
    @keyframes spinIcon{to{transform:rotate(360deg)}}
  `],
})
export class EntryItem {
  private store = inject(Store);
  private cloud = inject(CloudSync);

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

  readonly syncState = computed<SyncState>(() => {
    const s = this.store.settings();
    if (!s.cloudEnabled || !s.cloudBinId || !s.cloudKey) return 'off';
    if (this.cloud.error()) return 'error';
    if (this.cloud.syncing()) return 'syncing';
    if (this.store.isPending(this.entry().id)) return 'pending';
    return 'synced';
  });

  syncIcon(): string {
    switch (this.syncState()) {
      case 'synced': return 'pi-check-circle';
      case 'pending': return 'pi-hourglass';
      case 'syncing': return 'pi-spinner';
      case 'error': return 'pi-exclamation-triangle';
      default: return 'pi-cloud';
    }
  }
  syncText(): string {
    switch (this.syncState()) {
      case 'synced': return 'синхронизировано';
      case 'pending': return 'не синхронизировано';
      case 'syncing': return 'синхронизация…';
      case 'error': return 'ошибка синхронизации';
      default: return 'локально';
    }
  }
  syncTitle(): string {
    switch (this.syncState()) {
      case 'error': return 'Ошибка синхронизации: ' + this.cloud.error();
      case 'off': return 'Облако выключено — запись сохраняется только на этом устройстве';
      case 'synced': { const t = this.cloud.lastSync(); return t ? 'Синхронизировано в ' + new Date(t).toLocaleTimeString('ru') : 'Синхронизировано'; }
      case 'pending': return 'Ещё не отправлено в облако';
      default: return 'Идёт синхронизация…';
    }
  }

  time(): string { return new Date(this.entry().ts).toLocaleString('ru', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
}
