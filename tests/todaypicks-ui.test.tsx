import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../src/lib/db';
import Today from '../src/pages/Today';

afterEach(cleanup);

describe('Từ luyện hôm nay', () => {
  beforeEach(async () => {
    await db.delete(); await db.open();
    const deckId = await db.decks.add({ name: 'Cơ khí', createdAt: 0 } as never);
    const fid = await db.folders.add({ name: 'Máy', createdAt: 0 } as never);
    const mk = (term: string, meaning: string, folderIds: number[] = []) => ({
      deckId, term, termKey: term, meaning, collocations: [], examples: [], state: 'new' as const, srs: null, nextCollocation: 0, createdAt: 0, folderIds, level: null,
    });
    await db.words.bulkAdd([mk('lathe', 'máy tiện', [fid]), mk('gear', 'bánh răng', [fid]), mk('bolt', 'bu lông'), mk('drill', 'máy khoan')]);
  });

  it('picks words with search and folder filter, then practises only them', async () => {
    render(<MemoryRouter><Today /></MemoryRouter>);
    const search = await screen.findByLabelText('Tìm từ để chọn');
    fireEvent.change(search, { target: { value: 'bu' } });
    fireEvent.click(screen.getByLabelText('Chọn bolt'));
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Lọc theo thư mục'), { target: { value: String((await db.folders.toArray())[0].id) } });
    expect(screen.queryByLabelText('Chọn drill')).toBeNull();
    fireEvent.click(screen.getByText(/Chọn tất cả 2 từ đang hiện/));
    await screen.findByText('Luyện 3 từ đã chọn');
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(expect.arrayContaining(['bolt', 'lathe', 'gear']));

    fireEvent.click(screen.getByLabelText('Bỏ gear'));
    await screen.findByText('Luyện 2 từ đã chọn');
    fireEvent.click(screen.getByText('Flashcard'));
    fireEvent.click(screen.getByText('Luyện 2 từ đã chọn'));
    await waitFor(() => expect(screen.getByText(/bolt|lathe/)).toBeTruthy());
    expect(screen.queryByText('gear')).toBeNull();
    expect(screen.queryByText('drill')).toBeNull();
  });
});
