import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { MessageService } from 'primeng/api';
import { Html5Qrcode } from 'html5-qrcode';
import { Store } from '../services/store.service';
import { CloudSync } from '../services/cloud-sync.service';
import { QrService } from '../services/qr.service';
import { Entry, Settings as AppSettings } from '../models';
import { APP_VERSION } from '../version';
import { dayKey } from '../utils/date.util';

const MODELS = [
  { label: 'Qwen4 35B A3B (быстро, дешёво)', value: 'qwen4-35b-a3b' },
  { label: 'Qwen3.8 Flash (предыдущая)', value: 'qwen3.8-flash' },
  { label: 'Qwen4 Max (качественнее, дороже)', value: 'qwen4-max' },
];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule, DialogModule, ButtonModule, InputTextModule, InputNumberModule, PasswordModule, SelectModule, ToggleSwitchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-dialog header="Настройки" [visible]="open()" [modal]="true" [style]="{ width: 'min(560px, 94vw)' }"
      [draggable]="false" [resizable]="false" (onHide)="open.set(false)">
      <div class="stack">
        <h4 class="sect">Внешний вид</h4>
        <div class="row-switch">
          <p-toggleswitch [ngModel]="isLight()" (ngModelChange)="toggleTheme($event)" inputId="themeSwitch" />
          <span>Светлая тема</span>
        </div>

        <h4 class="sect">ИИ</h4>
        <p class="sub" style="margin:0">OpenAI-совместимый endpoint. Без ключа работает встроенный офлайн-словарь продуктов.</p>
        <div><label class="field-label">Base URL</label><input pInputText style="width:100%" [(ngModel)]="form.baseUrl" placeholder="https://api.aitunnel.ru/v1" /></div>
        <div class="grid-2">
          <div>
            <label class="field-label">Модель</label>
            <p-select [options]="models" [(ngModel)]="form.model" optionLabel="label" optionValue="value" placeholder="— своя —" [showClear]="true" [style]="{width:'100%'}" />
            @if (!isKnownModel()) { <input pInputText style="width:100%;margin-top:6px" [(ngModel)]="form.model" placeholder="введите id модели вручную" /> }
          </div>
          <div><label class="field-label">Таймаут, сек</label><p-inputnumber style="width:100%" [(ngModel)]="form.aiTimeout" [showButtons]="false" [min]="5" [max]="180" /></div>
        </div>
        <div><label class="field-label">API-ключ (хранится только локально в браузере)</label>
          <p-password [(ngModel)]="form.apiKey" [feedback]="false" [toggleMask]="true" style="width:100%" [inputStyle]="{width:'100%'}" /></div>
        <div><label class="field-label">Дневная норма, ккал</label><p-inputnumber style="width:100%" [(ngModel)]="form.goal" [showButtons]="false" [min]="500" [max]="8000" [useGrouping]="false" /></div>

        <h4 class="sect">Облако (Supabase)</h4>
        <p class="sub" style="margin:0">Синхронизация заметок между устройствами без лимита 100 КБ. Старые заметки из JSON-bin перенесутся автоматически при первом запуске.</p>
        <div class="row-switch">
          <p-toggleswitch [(ngModel)]="form.cloudEnabled" />
          <span>Включить автосохранение в облако</span>
        </div>
        <div><label class="field-label">Project URL</label>
          <input pInputText style="width:100%" [(ngModel)]="form.supabaseUrl" placeholder="https://xxxx.supabase.co" /></div>
        <div><label class="field-label">Anon / publishable ключ</label>
          <p-password [(ngModel)]="form.supabaseKey" [feedback]="false" [toggleMask]="true" style="width:100%" [inputStyle]="{width:'100%'}" /></div>
        <div class="wrap">
          <p-button label="Отправить текущие в облако" icon="pi pi-cloud-upload" size="small" [loading]="cloud.syncing()" (onClick)="push()" />
          <p-button label="Загрузить из облака" icon="pi pi-cloud-download" severity="secondary" size="small" [loading]="cloud.syncing()" (onClick)="pull()" />
        </div>
        @if (cloudMsg()) { <p class="sub" [class.ok]="cloudOk()" [class.bad]="!cloudOk()">{{ cloudMsg() }}</p> }
        @if (cloud.error()) {
          <p class="sub bad"><span class="pi pi-exclamation-triangle"></span> Ошибка синхронизации: {{ cloud.error() }}</p>
        } @else if (cloud.lastSync()) {
          <p class="sub ok"><span class="pi pi-check-circle"></span> Синхронизировано: {{ syncTime() }}</p>
        }

        <h4 class="sect">Аккаунт по QR</h4>
        <p class="sub" style="margin:0">QR кодирует твоё имя и настройки (вместе с API-ключом и облаком). Отсканируй его на другом устройстве, чтобы войти в этот аккаунт и подтянуть заметки из облака.</p>
        <div class="wrap">
          <p-button label="Показать свой QR" icon="pi pi-qrcode" size="small" severity="secondary" [loading]="qrBusy()" (onClick)="showQr()" />
          <p-button label="Войти по QR" icon="pi pi-camera" size="small" (onClick)="startScan()" />
        </div>
        @if (qrDataUrl()) {
          <div class="qr-box"><img [src]="qrDataUrl()" alt="QR-код аккаунта" /></div>
        }

        <h4 class="sect">Заметки</h4>
        <p class="sub" style="margin:0">Резервная копия и очистка записей.</p>
        <div class="wrap">
          <p-button label="Экспорт в файл" icon="pi pi-download" size="small" severity="secondary" (onClick)="exportNotes()" />
          <p-button label="Импорт из файла" icon="pi pi-upload" size="small" severity="secondary" (onClick)="fileInput.click()" />
          <input #fileInput type="file" accept="application/json" hidden (change)="onImportFile($event)" />
          <p-button label="Очистить все" icon="pi pi-trash" size="small" severity="danger" (onClick)="clearEntries()" />
        </div>

        <h4 class="sect">Аккаунт</h4>
        <div class="between account-row">
          <div>
            <div class="account-user"><span class="pi pi-user"></span> {{ currentUser() || 'гость' }}</div>
            <p class="sub">Версия приложения {{ appVersion }}</p>
          </div>
          <p-button label="Выйти" icon="pi pi-sign-out" severity="danger" [text]="true" size="small" (onClick)="logout()" />
        </div>
      </div>
      <ng-template pTemplate="footer">
        <p-button label="Отмена" severity="secondary" text (onClick)="open.set(false)" />
        <p-button label="Сохранить" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <!-- Оверлей сканирования -->
    @if (scanOpen()) {
      <div class="scan-overlay">
        <div class="scan-card">
          <div class="between">
            <strong>Сканирование QR</strong>
            <p-button icon="pi pi-times" [text]="true" severity="secondary" (onClick)="closeScan()" />
          </div>
          <div id="qr-scan-region" class="scan-region"></div>
          @if (scanError()) { <p class="scan-err">{{ scanError() }}</p> }
          <p class="sub" style="text-align:center">Наведи камеру на QR-код с настройками.</p>
        </div>
      </div>
    }
  `,
  styles: [`
    .field-label{display:block;font-size:12px;color:var(--muted);margin:0 0 6px}
    .sect{margin:8px 0 2px;font-size:13px;text-transform:uppercase;letter-spacing:.4px;color:var(--accent)}
    .row-switch{display:flex;align-items:center;gap:10px;font-size:13px}
    .wrap{display:flex;gap:8px;flex-wrap:wrap}
    .sub{color:var(--muted);font-size:12px;margin:2px 0 0}
    .sub.ok{color:var(--accent)} .sub.bad{color:var(--danger)}
    .account-row{margin-top:4px}
    .account-user{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px}
    .account-user .pi{color:var(--accent)}
    .qr-box{display:flex;justify-content:center;padding:8px}
    .qr-box img{width:220px;height:220px;border-radius:10px;background:#fff;padding:6px}
    .scan-overlay{position:fixed;inset:0;z-index:1200;background:#000c;display:flex;align-items:center;justify-content:center;padding:16px}
    .scan-card{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px}
    .scan-region{width:100%;min-height:260px;border-radius:12px;overflow:hidden;background:#000}
    .scan-region video{width:100%!important;height:auto!important}
    .scan-err{color:var(--danger);font-size:13px;text-align:center}
  `],
})
export class Settings implements OnDestroy {
  private store = inject(Store);
  private msg = inject(MessageService);
  private cloud = inject(CloudSync);
  private qr = inject(QrService);
  private scanner: Html5Qrcode | null = null;

  open = signal(false);
  models = MODELS;
  form = { ...this.store.settings() };
  cloudMsg = signal('');
  cloudOk = signal(true);

  qrDataUrl = signal<string | null>(null);
  qrBusy = signal(false);
  scanOpen = signal(false);
  scanError = signal('');

  readonly appVersion = APP_VERSION;
  readonly currentUser = this.store.userName;

  logout() {
    this.open.set(false);
    this.store.setUserName(null);
  }

  isKnownModel() { return this.models.some(m => m.value === this.form.model); }

  isLight() { return this.store.theme() === 'light'; }
  toggleTheme(on: boolean) { this.store.setTheme(on ? 'light' : 'dark'); }
  syncTime(): string { const t = this.cloud.lastSync(); return t ? new Date(t).toLocaleString('ru') : '—'; }

  toggle() { if (!this.open()) this.form = { ...this.store.settings() }; this.open.update(v => !v); }

  save() {
    this.store.saveSettings({
      baseUrl: (this.form.baseUrl || '').trim(),
      model: (this.form.model || '').trim(),
      apiKey: (this.form.apiKey || '').trim(),
      goal: parseInt(this.form.goal as any) || 2000,
      aiTimeout: parseInt(this.form.aiTimeout as any) || 90,
      cloudEnabled: !!this.form.cloudEnabled,
      cloudBinId: (this.form.cloudBinId || '').trim(),
      cloudKey: (this.form.cloudKey || '').trim(),
      supabaseUrl: (this.form.supabaseUrl || '').trim(),
      supabaseKey: (this.form.supabaseKey || '').trim(),
    });
    this.open.set(false);
    this.msg.add({ severity: 'success', summary: 'Настройки сохранены', detail: this.form.apiKey ? 'ИИ подключён' : 'Работаем на офлайн-словаре', life: 2500 });
  }

  async push() {
    this.saveCloudFields();
    const r = await this.cloud.pushCurrent();
    this.cloudOk.set(r.ok);
    this.cloudMsg.set(r.ok ? `Готово! ${r.message}` : 'Ошибка: ' + r.message);
  }

  async pull() {
    this.saveCloudFields();
    const r = await this.cloud.pull();
    this.cloudOk.set(r.ok);
    this.cloudMsg.set(r.ok ? r.message : 'Ошибка: ' + r.message);
  }

  private saveCloudFields() {
    this.store.saveSettings({
      ...this.store.settings(),
      cloudEnabled: !!this.form.cloudEnabled,
      cloudBinId: (this.form.cloudBinId || '').trim(),
      cloudKey: (this.form.cloudKey || '').trim(),
      supabaseUrl: (this.form.supabaseUrl || '').trim(),
      supabaseKey: (this.form.supabaseKey || '').trim(),
    });
  }

  // ---- QR: вход в аккаунт ----
  async showQr() {
    this.qrBusy.set(true);
    try {
      this.qrDataUrl.set(await this.qr.generateAccountDataUrl(this.store.userName(), this.store.settings()));
    } catch (e: any) {
      this.msg.add({ severity: 'error', summary: 'QR', detail: e?.message || String(e), life: 3000 });
    } finally { this.qrBusy.set(false); }
  }

  async startScan() {
    this.scanError.set('');
    this.scanOpen.set(true);
    setTimeout(() => this.initCamera(), 200);
  }

  private async initCamera() {
    if (!document.getElementById('qr-scan-region')) { this.scanError.set('Контейнер камеры не готов'); return; }
    try {
      this.scanner = new Html5Qrcode('qr-scan-region');
      const devices = await Html5Qrcode.getCameras();
      if (!devices || !devices.length) { this.scanError.set('Камера не найдена'); return; }
      const cam = devices.find(d => /back|rear|environment|назнач|задн/i.test(d.label)) || devices[devices.length - 1];
      await this.scanner.start(cam.id, { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => this.handleScan(decoded), () => { /* игнорим покадровые ошибки */ });
    } catch (e: any) {
      this.scanError.set(e?.message || String(e));
    }
  }

  private async handleScan(text: string) {
    const acc = this.qr.parseAccount(text);
    if (!acc) { this.scanError.set('Это не QR-код аккаунта приложения'); return; }
    void this.closeScan();
    this.applyConfig(acc.settings);
    if (acc.userName) this.store.setUserName(acc.userName);
    this.open.set(false);
    const s = this.store.settings();
    const who = acc.userName ? '«' + acc.userName + '»' : 'текущий';
    try {
      if (s.cloudEnabled && s.supabaseUrl && s.supabaseKey) {
        const r = await this.cloud.pull();
        this.msg.add({
          severity: r.ok ? 'success' : 'warn',
          summary: 'Вход в аккаунт ' + who,
          detail: r.ok ? r.message : 'Настройки применены, но облако не подтянулось: ' + r.message,
          life: 5000,
        });
      } else {
        this.msg.add({
          severity: 'success', summary: 'Вход в аккаунт ' + who,
          detail: 'Настройки применены. Заметки подтянутся, если в аккаунте было включено облако.',
          life: 5000,
        });
      }
    } catch (e: any) {
      this.msg.add({ severity: 'warn', summary: 'Вход выполнен', detail: e?.message || String(e), life: 5000 });
    }
  }

  private applyConfig(s: Partial<AppSettings>) {
    const cur = this.store.settings();
    const merged: AppSettings = {
      baseUrl: s.baseUrl ?? cur.baseUrl,
      model: s.model ?? cur.model,
      apiKey: s.apiKey ?? cur.apiKey,
      goal: s.goal ?? cur.goal,
      aiTimeout: s.aiTimeout ?? cur.aiTimeout,
      cloudEnabled: s.cloudEnabled ?? cur.cloudEnabled,
      cloudBinId: s.cloudBinId ?? cur.cloudBinId,
      cloudKey: s.cloudKey ?? cur.cloudKey,
      supabaseUrl: s.supabaseUrl ?? cur.supabaseUrl,
      supabaseKey: s.supabaseKey ?? cur.supabaseKey,
    };
    this.store.saveSettings(merged);
    this.form = { ...merged };
  }

  async closeScan() {
    this.scanOpen.set(false);
    if (this.scanner) {
      try { await this.scanner.stop(); this.scanner.clear(); } catch { /* уже остановлен */ }
      this.scanner = null;
    }
  }

  // ---- Заметки: экспорт / импорт / очистка ----
  exportNotes() {
    const blob = new Blob([JSON.stringify({ entries: this.store.entries(), exported: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calorie-notes-${dayKey(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.msg.add({ severity: 'success', summary: 'Экспорт', detail: `Сохранено ${this.store.entries().length} записей.`, life: 3000 });
  }

  onImportFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const list: Entry[] = Array.isArray(data) ? data : (data.entries || []);
        if (!Array.isArray(list)) throw new Error('нет массива');
        const map = new Map<number, Entry>();
        for (const e of this.store.entries()) map.set(e.id, e);
        for (const e of list) if (e && typeof e.id === 'number') map.set(e.id, e);
        this.store.replaceAll([...map.values()].sort((a, b) => b.ts - a.ts));
        this.msg.add({ severity: 'success', summary: 'Импорт', detail: `Загружено ${list.length} записей.`, life: 3000 });
      } catch {
        this.msg.add({ severity: 'error', summary: 'Импорт', detail: 'Не удалось прочитать файл.', life: 3000 });
      }
    };
    reader.readAsText(file);
  }

  clearEntries() {
    if (confirm('Удалить все заметки?')) {
      this.store.clear();
      this.msg.add({ severity: 'success', summary: 'Очищено', detail: 'Все заметки удалены.', life: 2500 });
    }
  }

  ngOnDestroy() { void this.closeScan(); }
}
