import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import PageFlip from '../src/components/PageFlip';
import { PAGE_MS } from '../src/lib/motion';

const motion = (reduce: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const Card = ({ n }: { n: number }) => <PageFlip id={n}><input aria-label={`c${n}`} defaultValue="" /></PageFlip>;

describe('PageFlip', () => {
  it('turns a still copy of the old card away and keeps only the new card', () => {
    vi.useFakeTimers(); motion(false);
    const { rerender, container } = render(<Card n={1} />);
    (screen.getByLabelText('c1') as HTMLInputElement).value = 'typed';
    rerender(<Card n={1} />);
    expect(container.querySelector('.page-out')).toBeNull();
    rerender(<Card n={2} />);
    const out = container.querySelector('.page-out')!;
    expect(out.getAttribute('aria-hidden')).toBe('true');
    expect(out.hasAttribute('inert')).toBe(true);
    expect(out.querySelector('input')!.value).toBe('typed');
    rerender(<Card n={3} />);
    expect(container.querySelectorAll('.page-out')).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(PAGE_MS + 50); });
    expect(container.querySelectorAll('input')).toHaveLength(1);
    expect(screen.getByLabelText('c3')).toBeTruthy();
  });
  it('does not move when the system asks for less motion', () => {
    motion(true);
    const { rerender, container } = render(<Card n={1} />);
    rerender(<Card n={2} />);
    expect(container.querySelector('.page-out')).toBeNull();
  });
});
