export function connectMediaChapterLinks(root: ParentNode) {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[data-player][data-start]')) {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const player = document.getElementById(link.dataset.player ?? '');
      const seconds = Number(link.dataset.start);
      if (!(player instanceof HTMLMediaElement) || player.error || !Number.isFinite(seconds) || seconds < 0) return;

      event.preventDefault();
      player.currentTime = seconds;
      player.focus({ preventScroll: true });
      player.scrollIntoView({ block: 'nearest' });
      player.play().catch(() => {
        // Native controls remain available if playback needs a second gesture.
      });
    });
  }
}
