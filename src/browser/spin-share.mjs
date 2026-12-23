import { packArtwork } from '../lib/spin-dining.mjs';
import { spinImageFormats } from '../lib/spin-site.mjs';
import { lookupPack } from "../lib/spin-pack-links.mjs";
import { spinQr, inviteStory, encodeSpinPng, renderSpinPoster, renderSpinVideo, replayVideoType } from './spin-export.mjs';

export function mountSpinShare(dialog, previewMount, getVideoAudio, reducedMotion) {
  const content = dialog.querySelector('[data-share-content]');
  const get = name => content.querySelector('[data-' + name + ']');
  const url = get('share-url');
  const formats = get('share-formats');
  const image = new Image();
  image.dataset.shareImage = '';
  image.alt = '';
  image.hidden = true;
  const previewLink = previewMount.querySelector('[data-preview-link]');
  const status = previewMount.querySelector('[data-image-status]');
  previewLink.append(image);
  const saveImage = get('save-image');
  const copyImage = get('copy-image');
  const nativeImage = get('native-image');
  const openImage = get('open-image');
  const imageFeedback = get('image-feedback');
  const feedback = dialog.querySelector('[data-share-feedback]');
  const textCopyButtons = ['copy-link', 'copy-caption', 'copy-alt'].map(get);
  const canCopyImage = typeof navigator.clipboard?.write === 'function' && typeof ClipboardItem !== 'undefined' &&
    (ClipboardItem.supports?.('image/png') ?? true);
  const formatKey = 'spin-share-image-format';
  const images = new Map();
  let current;
  let active;
  let imageUrl;
  let previewCanvas;
  let copying = false;
  let alt = '';
  try {
    const saved = localStorage.getItem(formatKey);
    const input = [...formats.querySelectorAll('input')].find(item => item.value === saved);
    if (input) input.checked = true;
  } catch {}

  copyImage.hidden = !canCopyImage;
  saveImage.parentElement.toggleAttribute('data-save-primary', !canCopyImage);

  function releasePreview() {
    previewCanvas?.remove();
    previewCanvas = undefined;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = undefined;
    previewLink.removeAttribute('href');
    previewLink.hidden = true;
    image.removeAttribute('src');
    image.hidden = true;
    saveImage.disabled = true;
    copyImage.disabled = true;
    nativeImage.hidden = true;
    openImage.removeAttribute('href');
    openImage.hidden = true;
  }

  function download(blob, name) {
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  async function preview() {
    const id = formats.querySelector('input:checked').value;
    const format = spinImageFormats.find(item => item.id === id);
    const { session, link } = current;
    releasePreview();
    status.hidden = false;
    status.textContent = 'Preparing image…';
    imageFeedback.textContent = '';
    let entry = images.get(id);
    if (!entry) {
      entry = { poster: renderSpinPoster(session, link, id) };
      images.set(id, entry);
    }
    const selection = { format, file: undefined, showOpen: !canCopyImage };
    active = selection;
    try {
      const poster = await entry.poster;
      if (selection !== active) return;
      if (poster) {
        poster.dataset.previewCanvas = '';
        poster.setAttribute('role', 'img');
        poster.setAttribute('aria-label', alt);
        previewCanvas = poster;
        previewMount.prepend(poster);
        status.hidden = true;
        entry.file ??= encodeSpinPng(poster).then(blob =>
          new File([blob], `spin-${session.id.slice(0, 8)}-${id}.png`, { type: 'image/png' }),
        ).finally(() => { entry.poster = undefined; });
      }
      const file = await entry.file;
      if (selection !== active) return;
      const src = URL.createObjectURL(file);
      imageUrl = src;
      image.src = src;
      image.alt = alt;
      await image.decode();
      if (selection !== active) return;
      selection.file = file;
      previewCanvas?.remove();
      previewCanvas = undefined;
      image.hidden = false;
      previewLink.href = src;
      previewLink.hidden = false;
      status.hidden = true;
      saveImage.disabled = false;
      copyImage.disabled = copying;
      openImage.href = src;
      openImage.hidden = !selection.showOpen;
      nativeImage.hidden = typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [file] });
    } catch {
      if (images.get(id) === entry) images.delete(id);
      if (selection !== active) return;
      releasePreview();
      copyImage.disabled = true;
      status.hidden = false;
      status.textContent = 'The image didn’t load. Choose a size to retry.';
      imageFeedback.textContent = status.textContent;
    }
  }

  const room = get('room');
  const showQr = get('show-qr');
  const code = get('room-code');

  function setRoom(open) {
    room.hidden = !open;
    showQr.setAttribute('aria-expanded', String(open));
    showQr.querySelector('span').textContent = open ? 'Back' : 'QR';
    showQr.setAttribute('aria-label', open ? 'Back to sharing' : 'Show QR code');
    code.replaceChildren();
    content.scrollTop = 0;
  }

  showQr.addEventListener('click', () => {
    feedback.textContent = '';
    if (!room.hidden) return setRoom(false);
    try {
      const canvas = spinQr(current.link);
      setRoom(true);
      get('room-question').textContent = current.question;
      get('room-instruction').textContent = current.isDraft
        ? 'Scan to edit a copy and spin.'
        : current.session.status === 'completed' ? 'Scan to replay the result.' : 'Scan to see this draw.';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'QR code for this Spin link');
      code.append(canvas);
    } catch {
      feedback.textContent = 'Can’t make a QR code for this link. Copy the link to send all the choices.';
    }
  });
  get('save-qr').addEventListener('click', () => {
    code.querySelector('canvas')?.toBlob(blob => {
      if (blob) download(blob, 'spin-qr.png');
      else feedback.textContent = 'Couldn’t save the code. Copy the link instead.';
    });
  });

  function configure(data) {
    setRoom(false);
    if (current?.session !== data.session || current?.link !== data.link) images.clear();
    current = data;
    const { session, link, question, isDraft } = data;
    const completed = session?.status === 'completed';
    previewMount.hidden = !completed;
    const slots = new URL(link).searchParams.get('display') === 'slots';
    get('share-title').textContent = completed ? 'Share the result' : isDraft ? 'Share a copy' : 'Share draw';
    const description = get('share-description');
    description.hidden = completed;
    description.textContent = isDraft
      ? 'Friends can change the choices and spin as often as they like.'
      : 'Friends can return to this link to see each recorded result.';
    get('share-draft').hidden = !isDraft;
    get('share-social').hidden = !completed;
    get('link-field').hidden = true;
    get('share-more').hidden = !completed;
    get('share-more').open = false;
    get('copy-link-label').textContent = completed ? 'Copy result link' : isDraft ? (slots ? 'Copy slots link' : 'Copy wheel link') : 'Copy draw link';
    get('receipt-actions').hidden = session?.status !== 'abandoned';
    get('native-share').hidden = typeof navigator.share !== 'function';
    get('replay-video').hidden = !completed || !replayVideoType();
    url.value = link;
    const pack=lookupPack(new URL(link).searchParams.get('preset'));
    const invite=pack && isDraft && !new URL(link).hash;
    const art=get('pack-preview');
    art.hidden=!invite;
    get('pack-downloads').hidden = !invite;
    if (invite) {
      const spark=slots && new URL(link).searchParams.get('play')==='spark';
      art.src = packArtwork(spark?'slots':pack.id);
      art.alt = spark?'Triple spark':pack.label;
      get('pack-save').href = art.src;
      get('pack-post').href = 'https://composer.loftwah.com/share/spin?poster=' + encodeURIComponent(spark ? 'slots' : pack.id) + '#local-wheels';
    }
    get('story').hidden=!isDraft && !completed;
    const challenge=get('challenge');
    challenge.hidden=!data.challenge;
    if(data.challenge){
      const {score,link:play}=data.challenge;
      challenge.textContent='Challenge a friend · '+score+'/300';
      challenge.onclick=()=>copy('I scored '+score+'/300 on Triple spark. Can you beat it?\n'+play,'Challenge copied. Send it to a friend.');
    }
    get('facebook').hidden=Boolean(new URL(link).hash);
    get('facebook').href='https://www.facebook.com/sharer/sharer.php?'+new URLSearchParams({u:link});
    get('x').hidden=link.length>1800;
    get('x').href='https://twitter.com/intent/tweet?'+new URLSearchParams({text:question,url:link});
    get('discord').hidden=link.length+question.length>1980;
    get('discord').onclick=()=>copy(question+'\n'+link,'Copied for Discord. Paste it in chat.',url);
    get('story').onclick=async()=>{
      const button=get('story');
      button.disabled=true;
      try{
        const canvas=completed ? await renderSpinPoster(session,link,'story') : await inviteStory(invite?art:null,link,question,data.entries);
        download(await encodeSpinPng(canvas),'spin-story.png');
        feedback.textContent='Check Downloads for spin-story.png, then share it in Instagram.';
      }catch{feedback.textContent='Couldn’t save the Story. Try copying the link.';}
      finally{button.disabled=false;}
    };
    feedback.textContent = '';
    if (!completed) return;
    const winner = session.config.entries[session.winner];
    const outcome = winner ? `${winner} wins!` : 'It ended in a tie.';
    const spins = session.rounds.length;
    const count = `${spins} ${spins === 1 ? 'spin' : 'spins'}`;
    const leaders = session.config.entries.map((entry, index) => ({ entry, wins: session.totals[index] }))
      .filter(choice => choice.wins > 0).sort((left, right) => right.wins - left.wins).slice(0, 2);
    const tally = spins > 1 ? ' ' + leaders.map(choice => `${choice.entry} ${choice.wins}`).join(' · ') + '.' : '';
    alt = `Spin ${slots ? 'slots' : 'wheel'} for “${question}”. ${outcome} ${count}.${tally}`;
    get('share-caption').value = `${question}\n${outcome}${tally}\nSee the spin
${link}`;
    void preview();
  }

  function open(data) {
    configure(data);
    if (!dialog.open) dialog.showModal();
    content.scrollTop = 0;
    if (data.manualCopy) selectLink();
  }

  function selectLink() {
    if (!room.hidden) setRoom(false);
    get('link-field').hidden = false;
    url.focus({ preventScroll: true });
    url.select();
    url.scrollIntoView({ block: 'center', behavior: 'instant' });
    feedback.textContent = 'Link selected. Use your device’s Copy command.';
  }

  function setClipboardBusy(value) {
    copying = value;
    copyImage.disabled = value || !active?.file;
    for (const button of textCopyButtons) button.disabled = value;
  }

  async function copy(value, success, field) {
    if (copying) return;
    setClipboardBusy(true);
    try {
      await navigator.clipboard.writeText(value);
      feedback.textContent = success;
    } catch {
      if (field === url) return selectLink();
      if (field) {
        field.focus();
        field.select();
      }
      feedback.textContent = field ? 'Text selected. Copy it using your device’s Copy command.' : 'Image alt text: ' + value;
    } finally {
      setClipboardBusy(false);
    }
  }

  async function nativeShare(data, status, fallback) {
    try { await navigator.share(data); }
    catch (error) {
      if (error?.name !== 'AbortError') status.textContent = fallback;
    }
  }

  get('copy-link').addEventListener('click', () => void copy(url.value, 'Link copied.', url));
  const caption = get('share-caption');
  get('copy-caption').addEventListener('click', () => void copy(caption.value, 'Caption copied.', caption));
  get('copy-alt').addEventListener('click', () => void copy(alt, 'Image alt text copied.'));
  get('native-share').addEventListener('click', () => void nativeShare(
    { title: 'Spin by Maestro', url: url.value }, feedback, 'Sharing didn’t open. Use Copy link.',
  ));
  nativeImage.addEventListener('click', () => {
    if (active?.file) void nativeShare(
      { files: [active.file] }, imageFeedback, 'Sharing didn’t open. Use Save PNG.',
    );
  });
  copyImage.addEventListener('click', async () => {
    const selection = active;
    if (!selection?.file || copying) return;
    const { format, file } = selection;
    setClipboardBusy(true);
    imageFeedback.textContent = 'Copying image…';
    try {
      // Write the prepared PNG in the click handler to retain WebKit's user gesture.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
      if (selection === active) {
        imageFeedback.textContent = `${format.name} copied at ${format.width} × ${format.height}. Paste it into your post or message.`;
      }
    } catch {
      if (selection !== active) return;
      selection.showOpen = true;
      openImage.hidden = !selection.file;
      imageFeedback.textContent = 'Couldn’t copy here. Save the PNG or open it and use the image menu.';
    } finally {
      setClipboardBusy(false);
    }
  });
  saveImage.addEventListener('click', () => {
    if (!active?.file) return;
    download(active.file, active.file.name);
    imageFeedback.textContent = `Check Downloads for your ${active.format.name} PNG.`;
  });
  const saveReceipt = () => {
    const { session } = current;
    download(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }), `spin-${session.id}.json`);
    feedback.textContent = 'Check Downloads for your draw record.';
  };
  get('receipt').addEventListener('click', saveReceipt);
  get('abandoned-receipt').addEventListener('click', saveReceipt);
  get('replay-video').addEventListener('click', async event => {
    const button = event.currentTarget;
    const { session, link } = current;
    const report = message => { if (dialog.open && current.session === session) feedback.textContent = message; };
    button.disabled = true;
    report('Making the video. Keep this tab open…');
    try {
      const audio = await getVideoAudio();
      const video = await renderSpinVideo(session, link, reducedMotion.matches, audio);
      download(video.blob, `spin-${session.id.slice(0, 8)}-replay.${video.extension}`);
      report('Check Downloads for your video.');
    } catch (error) {
      report(error instanceof Error ? error.message : 'Spin couldn’t make the video. Try saving the story image.');
    } finally {
      button.disabled = false;
    }
  });
  formats.addEventListener('change', event => {
    try { localStorage.setItem(formatKey, event.target.value); } catch {}
    void preview();
  });
  dialog.addEventListener('close', () => {
    if (content.parentElement !== dialog) return;
    active = undefined;
    images.clear();
    releasePreview();
  });

  return { open, error: message => { feedback.textContent = message; } };
}
