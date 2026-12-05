'use strict';

const shareSheet = document.querySelector('#share-dialog');
if (shareSheet) {
  const urlField = shareSheet.querySelector('#share-url');
  const copy = shareSheet.querySelector('#copy-share');
  const native = shareSheet.querySelector('#native-share');
  const post = shareSheet.querySelector('#share-x');
  const feedback = shareSheet.querySelector('#share-feedback');
  native.hidden = typeof navigator.share !== 'function';

  function shareAddress() {
    const canonical = document.querySelector('link[rel="canonical"]');
    const revision = document.querySelector('meta[name="loftwah-share-revision"]');
    const address = new URL(canonical.href);
    address.searchParams.set('v', revision.content);
    return address.href;
  }

  for (const trigger of document.querySelectorAll('[data-share]')) {
    trigger.addEventListener('click', () => {
      const address = shareAddress();
      urlField.value = address;
      const intent = new URL('https://x.com/intent/tweet');
      intent.searchParams.set('url', address);
      intent.searchParams.set('text', document.title.replace(/ • The Loftwah Awards$/, ''));
      post.href = intent.href;
      feedback.textContent = '';
      shareSheet.showModal();
      copy.focus();
    });
  }

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlField.value);
      feedback.textContent = 'Link copied.';
    } catch {
      urlField.select();
      feedback.textContent = 'Link selected for copying.';
    }
  });

  native.addEventListener('click', async () => {
    try {
      await navigator.share({ title: document.title, url: urlField.value });
    } catch (error) {
      if (error.name !== 'AbortError') feedback.textContent = 'You can still copy the link.';
    }
  });

  shareSheet.addEventListener('click', event => {
    if (event.target === shareSheet) shareSheet.close();
  });
}

const copyDraft = document.querySelector('[data-copy-team]');
if (copyDraft) {
  const draft = document.querySelector('#team-share-copy');
  const feedback = document.querySelector('#team-share-feedback');
  copyDraft.hidden = false;

  copyDraft.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      feedback.textContent = 'Draft copied.';
      copyDraft.textContent = 'Draft copied';
    } catch {
      draft.closest('details').open = true;
      draft.focus();
      draft.select();
      feedback.textContent = 'Draft selected for copying.';
    }
  });
}
