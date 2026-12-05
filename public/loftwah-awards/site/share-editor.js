'use strict';

const editor = document.querySelector('.post-editor');
if (editor) {
  const caption = editor.querySelector('#post-caption');
  const format = editor.querySelector('#post-format');
  const preview = editor.querySelector('#post-preview');
  const saveImage = editor.querySelector('#save-post-image');
  const nativeImage = editor.querySelector('#native-post-image');
  const copyImage = editor.querySelector('#copy-post-image');
  const fullImage = editor.querySelector('#full-post-image');
  const xComposer = editor.querySelector('#post-on-x');
  const cardLink = editor.querySelector('#post-card-link').href;
  const feedback = editor.querySelector('#post-feedback');
  const manual = editor.querySelector('#post-manual');
  const manualText = editor.querySelector('#post-manual-text');
  const modes = editor.querySelectorAll('input[name="share-mode"]');
  const teamText = editor.querySelector('#share-team-text');
  const key = 'loftwah-awards-post:' + cardLink;
  const starters = { reader: caption.defaultValue, team: teamText?.content.textContent || '' };
  let drafts = { ...starters };
  let mode = 'reader';
  let shareFile;
  let imageRequest = 0;

  try {
    const previous = JSON.parse(sessionStorage.getItem(key));
    if (previous) {
      for (const choice of Object.keys(starters)) {
        if (typeof previous.drafts?.[choice] === 'string') drafts[choice] = previous.drafts[choice];
      }
      if (teamText && previous.mode === 'team') mode = 'team';
      if (Array.from(format.options).some(option => option.value === previous.format)) {
        format.value = previous.format;
      }
    }
  } catch {
    // Draft editing is still available if storage is disabled.
  }
  if (teamText && new URLSearchParams(location.search).get('compose') === 'team') mode = 'team';

  function remember() {
    try {
      sessionStorage.setItem(key, JSON.stringify({ mode, drafts, format: format.value }));
    } catch {
      // A storage limit or iframe restriction must not block sharing.
    }
  }

  function postText() {
    return [caption.value.trim(), cardLink].filter(Boolean).join('\n\n');
  }

  function updateX() {
    const address = new URL('https://x.com/intent/tweet');
    address.searchParams.set('text', caption.value.trim());
    address.searchParams.set('url', cardLink);
    xComposer.href = address.href;
    remember();
  }

  caption.value = drafts[mode];
  caption.addEventListener('input', () => {
    drafts[mode] = caption.value;
    updateX();
  });
  for (const radio of modes) {
    radio.checked = radio.value === mode;
    radio.addEventListener('change', () => {
      mode = radio.value;
      caption.value = drafts[mode];
      manual.hidden = true;
      feedback.textContent = '';
      updateX();
    });
  }

  async function copy(value, success) {
    try {
      await navigator.clipboard.writeText(value);
      manual.hidden = true;
      feedback.textContent = success;
    } catch {
      manualText.value = value;
      manual.hidden = false;
      manualText.focus();
      manualText.select();
      feedback.textContent = 'Selected for copying.';
    }
  }
  editor.querySelector('#copy-post').addEventListener('click', () => copy(postText(), 'Post and link copied.'));
  editor.querySelector('#copy-post-link').addEventListener('click', () => copy(cardLink, 'Card link copied.'));

  const canShareImage = typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  async function selectImage() {
    const option = format.selectedOptions[0];
    const request = ++imageRequest;
    const url = new URL(option.value, location.href);
    preview.src = url.href;
    preview.width = Number(option.dataset.width);
    preview.height = Number(option.dataset.height);
    saveImage.href = url.href;
    fullImage.href = url.href;
    saveImage.download = url.pathname.split('/').pop();
    nativeImage.hidden = true;
    shareFile = undefined;
    remember();
    if (!canShareImage) return;

    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const data = await response.blob();
      if (request !== imageRequest || !data.size || data.type !== 'image/jpeg') return;
      const file = new File([data], saveImage.download, { type: data.type });
      if (!navigator.canShare({ files: [file] })) return;
      shareFile = file;
      nativeImage.hidden = false;
    } catch {
      // The download link remains available.
    }
  }

  if (typeof ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function' &&
    ClipboardItem.supports?.('image/png') !== false) {
    copyImage.hidden = false;
    copyImage.addEventListener('click', async () => {
      const image = new Image();
      image.src = saveImage.href;
      const png = image.decode().then(() => {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        return new Promise((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image encoding failed')), 'image/png');
        });
      });
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        feedback.textContent = 'Image copied. Paste it into your post.';
      } catch {
        feedback.textContent = 'Use Save image, then add it to your post.';
      }
    });
  }

  format.addEventListener('change', selectImage);
  nativeImage.addEventListener('click', async () => {
    if (!shareFile) return;
    try {
      await navigator.share({ files: [shareFile], text: postText() });
    } catch (error) {
      if (error.name !== 'AbortError') feedback.textContent = 'Use Save image, then add it to your post.';
    }
  });

  for (const element of editor.querySelectorAll('[data-editor-controls]')) element.hidden = false;
  updateX();
  selectImage();
}
