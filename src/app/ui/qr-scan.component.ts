import { ChangeDetectionStrategy, Component, OnDestroy, effect, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Html5Qrcode } from 'html5-qrcode';

@Component({
  selector: 'app-qr-scan',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active()) {
      <div class="scan-overlay">
        <div class="scan-card">
          <div class="scan-head">
            <strong>Сканирование QR</strong>
            <p-button icon="pi pi-times" [text]="true" severity="secondary" (onClick)="close()" />
          </div>
          <div [id]="regionId" class="scan-region"></div>
          @if (error()) { <p class="scan-err">{{ error() }}</p> }
          <p class="scan-hint">Наведи камеру на QR-код аккаунта.</p>
        </div>
      </div>
    }
  `,
  styles: [`
    .scan-overlay{position:fixed;inset:0;z-index:1200;background:#000c;display:flex;align-items:center;justify-content:center;padding:16px}
    .scan-card{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px}
    .scan-head{display:flex;justify-content:space-between;align-items:center}
    .scan-region{width:100%;min-height:260px;border-radius:12px;overflow:hidden;background:#000}
    .scan-region video{width:100%!important;height:auto!important}
    .scan-err{color:var(--danger);font-size:13px;text-align:center;margin:0}
    .scan-hint{color:var(--muted);font-size:12px;text-align:center;margin:0}
  `],
})
export class QrScanComponent implements OnDestroy {
  readonly active = input<boolean>(false);
  readonly scanned = output<string>();
  readonly closed = output<void>();
  readonly error = signal('');

  readonly regionId = 'qrscan-' + Math.random().toString(36).slice(2, 9);
  private scanner: Html5Qrcode | null = null;
  private busy = false;

  constructor() {
    effect(() => {
      if (this.active()) {
        this.error.set('');
        setTimeout(() => void this.start(), 150);
      } else {
        void this.stop();
      }
    });
  }

  ngOnDestroy() { void this.stop(); }

  private async start() {
    if (this.scanner) return;
    if (!document.getElementById(this.regionId)) { this.error.set('Контейнер камеры не готов'); return; }
    try {
      this.scanner = new Html5Qrcode(this.regionId);
      const devices = await Html5Qrcode.getCameras();
      if (!devices || !devices.length) { this.error.set('Камера не найдена'); return; }
      const cam = devices.find(d => /back|rear|environment|задн/i.test(d.label)) || devices[devices.length - 1];
      await this.scanner.start(cam.id, { fps: 10, qrbox: { width: 240, height: 240 } },
        (txt) => { if (this.busy) return; this.busy = true; void this.stop(); this.scanned.emit(txt); },
        () => { /* игнорим покадровые ошибки */ });
    } catch (e: any) {
      this.error.set(e?.message || String(e));
    }
  }

  private async stop() {
    if (this.scanner) {
      try { await this.scanner.stop(); this.scanner.clear(); } catch { /* уже остановлен */ }
      this.scanner = null;
    }
    this.busy = false;
  }

  close() { void this.stop(); this.closed.emit(); }
}
