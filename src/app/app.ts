import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { ProgressBarModule } from 'primeng/progressbar';
import { TagModule } from 'primeng/tag';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { Entry } from './models';
import { Estimate, EstimateResult } from './services/estimate.service';
import { Store } from './services/store.service';
import { CloudSync } from './services/cloud-sync.service';
import { compressImage } from './utils/image.util';
import { EntryItem } from './ui/entry-item.component';
import { Calendar } from './ui/calendar.component';
import { Settings } from './ui/settings.component';
import { EditModal } from './ui/edit-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, CardModule, ButtonModule, TextareaModule, ProgressBarModule, TagModule, SelectModule, ToastModule, Settings, EntryItem, EditModal, Calendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnDestroy {
  private store = inject(Store);
  private estimate = inject(Estimate);
  private cloud = inject(CloudSync);
  private msg = inject(MessageService);
  private settingsCmp = viewChild(Settings);
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private pulledOnce = false;

  constructor() {
    // Первый запуск: подтянуть из облака / залить текущие заметки, если облако пустое.
    effect(() => {
      const s = this.store.settings();
      if (!this.pulledOnce && s.cloudEnabled && s.cloudBinId && s.cloudKey) {
        this.pulledOnce = true;
        this.cloud.initialSync().then(r => { if (r.ok && r.message !== 'off') this.toast('success', 'Облако', r.message); });
      }
    });
    // Автосохранение в облако при изменениях (с дебаунсом).
    effect(() => {
      const s = this.store.settings();
      this.store.entries(); // триггер
      if (!s.cloudEnabled || !s.cloudBinId || !s.cloudKey) return;
      if (this.pushTimer) clearTimeout(this.pushTimer);
      this.pushTimer = setTimeout(() => this.cloud.save(this.store.entries()), 2000);
    });
  }

  ngOnDestroy() { if (this.pushTimer) clearTimeout(this.pushTimer); }

  readonly inputText = signal('');
  readonly busy = signal(false);
  readonly busyId = signal<number | null>(null);
  readonly elapsed = signal(0);
  readonly error = signal('');
  readonly filter = signal<'today' | 'all'>('today');
  readonly historyView = signal<'list' | 'calendar'>('list');
  readonly filterOptions = [
    { label: 'Сегодня', value: 'today' },
    { label: 'Все', value: 'all' },
  ];
  readonly editing = signal<Entry | null>(null);
  readonly preview = signal<{ text: string; est: EstimateResult; note?: string; image?: string } | null>(null);
  readonly photoBusy = signal(false);
  readonly photoInput = viewChild<HTMLInputElement>('photoInput');

  readonly settings = this.store.settings;
  readonly entries = this.store.entries;
  readonly userName = this.store.userName;
  readonly loginName = signal('');

  login() {
    const n = this.loginName().trim();
    if (n) this.store.setUserName(n);
  }
  logout() {
    this.store.setUserName(null);
    this.loginName.set('');
  }

  readonly shown = computed(() => {
    const day = new Date().toISOString().slice(0, 10);
    const dk = (ts: number) => new Date(ts).toISOString().slice(0, 10);
    return this.filter() === 'all' ? this.entries() : this.entries().filter(e => dk(e.ts) === day);
  });

  readonly totals = this.store.dayTotals;
  readonly goalPct = computed(() => Math.min(100, Math.round((this.totals().k / (this.settings().goal || 2000)) * 100)));
  readonly goalColor = computed(() => {
    const p = this.goalPct();
    return p >= 100 ? 'var(--danger)' : p >= 85 ? 'var(--warn)' : 'var(--accent)';
  });
  readonly goalText = computed(() => {
    const g = this.settings().goal || 2000, k = Math.round(this.totals().k);
    return `Цель ${g} ккал · съедено ${k} (${Math.round(k / g * 100)}%). Осталось ${Math.max(0, g - k)} ккал.`;
  });
  readonly dayLabel = new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long' });

  toggleSettings() { this.settingsCmp()?.toggle(); }

  onKey(ev: KeyboardEvent) { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') this.analyze(); }

  onInput(v: string) { this.inputText.set(v); if (this.preview()) this.preview.set(null); }

  async analyze() {
    const text = this.inputText().trim();
    this.error.set('');
    if (!text) { this.error.set('Сначала опиши, что съел.'); return; }
    this.busy.set(true); this.elapsed.set(0); this.preview.set(null);
    let est = null as ReturnType<Estimate['local']> | null;
    let aiErr: string | undefined;
    if (this.settings().apiKey) {
      try { est = await this.estimate.ai(text, s => this.elapsed.set(s)); }
      catch (e: any) { aiErr = e?.message || String(e); }
    }
    if (!est) est = this.estimate.local(text);
    this.busy.set(false);
    if (!est) { this.error.set(aiErr || 'Не удалось распознать продукты. Опиши подробнее (блюда + граммы).'); return; }
    const note = aiErr ? 'ИИ недоступен: ' + aiErr : (this.settings().apiKey && est.source === 'local' ? 'оценка на глаз' : undefined);
    this.preview.set({ text, est, note });
  }

  addNote() {
    const p = this.preview();
    if (!p) return;
    this.store.add(this.estimate.newEntry(p.text, p.est, p.note, p.image));
    this.preview.set(null);
    this.inputText.set('');
  }

  dismissPreview() { this.preview.set(null); }

  pickPhoto() {
    const el = this.photoInput() ?? (document.getElementById('photoFileInput') as HTMLInputElement | null);
    el?.click();
  }

  async onPhotoFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.error.set('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.error.set('Выбери изображение.'); return; }
    if (!this.settings().apiKey) { this.error.set('Для анализа фото нужен API-ключ ИИ в настройках.'); return; }
    this.photoBusy.set(true); this.preview.set(null);
    try {
      const aiImg = await compressImage(file, 1024, 0.85);
      const thumb = await compressImage(file, 420, 0.7);
      const est = await this.estimate.aiFromImage(aiImg, s => this.elapsed.set(s));
      const names = est.items.map(i => i.name).filter(Boolean).slice(0, 4).join(', ');
      this.preview.set({ text: names ? 'Фото: ' + names : 'Фото еды', est, image: thumb });
    } catch (e: any) {
      this.error.set(e?.message || String(e));
    } finally {
      this.photoBusy.set(false);
      this.elapsed.set(0);
    }
  }

  addManual() {
    const text = this.inputText().trim();
    if (!text) return;
    this.store.add({ id: Date.now(), ts: Date.now(), text, kcal: 0, p: 0, f: 0, c: 0, items: [], source: 'manual', note: 'вручную (не учтено в итогах)' });
    this.inputText.set('');
  }

  remove(id: number) { this.store.remove(id); }
  edit(e: Entry) { this.editing.set(e); }

  async recalc(e: Entry) {
    if (this.busyId() != null) return;
    this.busyId.set(e.id); this.error.set('');
    let est = null as ReturnType<Estimate['local']> | null;
    let aiErr: string | undefined;
    try {
      if (this.settings().apiKey) {
        try { est = await this.estimate.ai(e.text); }
        catch (err: any) { aiErr = err?.message || String(err); }
      }
      if (!est) est = this.estimate.local(e.text);
    } finally {
      this.busyId.set(null);
    }
    if (!est) { this.error.set(aiErr || 'Пересчитать не удалось: ' + (e.text ? 'оцени текст вручную' : 'пустая заметка')); return; }
    const note = aiErr ? 'ИИ недоступен: ' + aiErr : (this.settings().apiKey && est.source === 'local' ? 'оценка на глаз' : undefined);
    const updated: Entry = { ...e, kcal: est.kcal, p: est.p, f: est.f, c: est.c, items: est.items, source: est.source, note };
    this.store.update(updated);
    if (this.editing()?.id === e.id) this.editing.set(updated);
  }

  saveEdit(e: Entry) { this.store.update(e); this.editing.set(null); }
  closeEdit() { this.editing.set(null); }

  private toast(sev: 'success' | 'error', summary: string, detail: string) {
    this.msg.add({ severity: sev, summary, detail, life: 3000 });
  }
}
