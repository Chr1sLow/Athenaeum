import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReaderToolbar } from './ReaderToolbar.tsx';

/** jsdom has no Fullscreen API, so each test says whether the browser supports it. */
function setFullscreenEnabled(enabled: boolean) {
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled });
}

function renderToolbar() {
  return render(
    <MemoryRouter>
      <ReaderToolbar bookId="b1" canOpenChapters visible onOpenChapters={vi.fn()} onPauseHide={vi.fn()} onResumeHide={vi.fn()} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  Reflect.deleteProperty(document, 'fullscreenEnabled');
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
});

describe('ReaderToolbar', () => {
  it('shows a full screen button when the browser supports it', async () => {
    setFullscreenEnabled(true);
    const requestFullscreen = vi.fn(async () => {});
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: requestFullscreen });
    renderToolbar();

    await userEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('hides the full screen button when the browser does not support it (e.g. iPhone Safari)', () => {
    setFullscreenEnabled(false);
    renderToolbar();

    expect(screen.queryByRole('button', { name: /full screen/i })).not.toBeInTheDocument();
    // The rest of the rail is still there.
    expect(screen.getByRole('button', { name: 'Chapters' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book details' })).toHaveAttribute('href', '/book/b1');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  });
});
