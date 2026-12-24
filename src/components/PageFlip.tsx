import { Component, createRef, type ReactNode } from 'react';
import { motionOk, PAGE_MS } from '../lib/motion';

/**
 * Turns the page when `id` changes: a still copy of the old card swings away around its left edge like a page of a book,
 * over the new card. The new card is live from the first moment (focus, keys, clicks), so the turn never makes anyone wait.
 */
export default class PageFlip extends Component<{ id: string | number; children: ReactNode }> {
  private stage = createRef<HTMLDivElement>();
  private page = createRef<HTMLDivElement>();
  private leaving: HTMLElement | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  getSnapshotBeforeUpdate(prev: { id: string | number }): HTMLElement | null {
    const old = this.page.current;
    if (prev.id === this.props.id || !old || !motionOk()) return null;
    const copy = old.cloneNode(true) as HTMLElement;
    // cloneNode leaves out what was typed.
    const typed = old.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
    copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((x, i) => { x.value = typed[i].value; });
    return copy;
  }

  componentDidUpdate(_p: unknown, _s: unknown, copy: HTMLElement | null) {
    if (!copy || !this.stage.current) return;
    this.clear();
    copy.className = 'page page-out';
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute('inert', '');
    // Seen from far enough that the near edge does not blow up on a wide card.
    this.stage.current.style.perspective = `${Math.max(1200, this.stage.current.offsetWidth * 5.5)}px`;
    this.stage.current.append(copy);
    this.page.current?.classList.add('page-in');
    this.leaving = copy;
    this.timer = setTimeout(() => this.clear(), PAGE_MS + 40);
  }

  componentWillUnmount() { this.clear(); }

  private clear() { clearTimeout(this.timer); this.leaving?.remove(); this.leaving = null; }

  render() {
    return <div className="page-stage" ref={this.stage}><div className="page" key={this.props.id} ref={this.page}>{this.props.children}</div></div>;
  }
}
