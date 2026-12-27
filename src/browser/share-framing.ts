// The preview, never the original, is the source for a quick local crop.
export function mountFraming(piece: HTMLElement, load: () => Promise<File>, signal?: AbortSignal) {
  const panel = piece.querySelector<HTMLDetailsElement>('[data-frame]');
  if (!panel || !window.createImageBitmap) return;
  const canvas = panel.querySelector('canvas')!;
  const context = canvas.getContext('2d');
  if (!context) return;
  const format = panel.querySelector('select')!;
  const fit = panel.querySelector<HTMLSelectElement>('[data-fit]')!;
  const [left, top, zoom] = panel.querySelectorAll('input');
  const [save, reset] = panel.querySelectorAll('button');
  const message = panel.querySelector<HTMLElement>('[role=status]')!;
  let image: ImageBitmap | undefined;
  let loading = false;
  function draw() {
    if (!image || !context) return;
    const [width, height] = format.value.split('x').map(Number);
    canvas.width = width;
    canvas.height = height;
    const whole = fit.value === 'fit';
    zoom.disabled = whole;
    const scale = whole ? Math.min(width / image.width, height / image.height)
      : Math.max(width / image.width, height / image.height) * zoom.valueAsNumber;
    const w = width / scale;
    const h = height / scale;
    left.disabled = image.width - w < .01;
    top.disabled = image.height - h < .01;
    const x = (width - image.width * scale) * (whole ? .5 : left.valueAsNumber / 100);
    const y = (height - image.height * scale) * (whole ? .5 : top.valueAsNumber / 100);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, x, y, image.width * scale, image.height * scale);
    message.textContent = scale > 1 ? 'This crop enlarges the preview. Use the original for a sharper result.' : '';
  }
  panel.hidden = false;
  panel.addEventListener('toggle', async () => {
    if (!panel.open || image || loading) return;
    loading = true;
    message.textContent = 'Loading preview…';
    try {
      const decoded = await createImageBitmap(await load());
      if (signal?.aborted || !panel.isConnected) { decoded.close(); return; }
      image = decoded;
      draw();
      canvas.hidden = save.disabled = false;
    } catch {
      message.textContent = 'Preview unavailable. Reopen to retry or download the original.';
    } finally { loading = false; }
  });
  signal?.addEventListener('abort', () => { image?.close(); image = undefined; }, {once:true});
  panel.addEventListener('input', draw);
  reset.onclick = () => {
    left.value = top.value = '50';
    zoom.value = '1';
    fit.value = 'fill';
    draw();
  };
  save.onclick = () => {
    const name = piece.querySelector<HTMLElement>('[data-asset-id]')!.dataset.assetId;
    const filename = name + '-' + format.value + '.png';
    canvas.toBlob(blob => {
      if (!blob) { message.textContent = 'PNG export failed. Try a smaller size.'; return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  };
}
