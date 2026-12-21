import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  Salad, Settings, Sparkles, Pencil, SquarePen, Bot, BookOpen, Trash2, Flame,
  Clock, Plus, Calculator, Check, X, Eraser, List, Info, RotateCcw, RefreshCw, MoreVertical,
} from 'lucide';

type IconNode = [string, Record<string, string | number>] | [string];

const ICONS: Record<string, IconNode[]> = {
  salad: Salad, settings: Settings, sparkles: Sparkles, pencil: Pencil, 'square-pen': SquarePen,
  bot: Bot, 'book-open': BookOpen, 'trash-2': Trash2, flame: Flame, clock: Clock, plus: Plus,
  calculator: Calculator, check: Check, x: X, eraser: Eraser, list: List, info: Info, 'rotate-ccw': RotateCcw,
  'refresh-cw': RefreshCw, 'more-vertical': MoreVertical,
} as unknown as Record<string, IconNode[]>;

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="icn" [innerHTML]="svg()"></span>`,
  styles: [
    `:host{display:inline-flex;align-items:center;vertical-align:-.15em}
     .icn{display:inline-flex;line-height:0}
     .icn :where(svg){width:1em;height:1em;display:block}`,
  ],
})
export class Icon {
  readonly name = input<string>('');
  readonly size = input<number | string>(20);

  private cache = new Map<string, SafeHtml>();

  constructor(private sanitizer: DomSanitizer) {}

  svg(): SafeHtml {
    const key = `${this.name()}|${this.size()}`;
    let cached = this.cache.get(key);
    if (cached) return cached;
    const nodes = ICONS[this.name()];
    if (!nodes) { cached = this.sanitizer.bypassSecurityTrustHtml(''); this.cache.set(key, cached); return cached; }
    const body = nodes.map(([tag, attrs]) => {
      const a = attrs ? ' ' + Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ') : '';
      return `<${tag}${a}/>`;
    }).join('');
    const s = this.size();
    const html =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${s}" height="${s}" ` +
      `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
      body + `</svg>`;
    cached = this.sanitizer.bypassSecurityTrustHtml(html);
    this.cache.set(key, cached);
    return cached;
  }
}
