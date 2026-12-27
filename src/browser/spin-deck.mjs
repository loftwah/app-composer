import { grooves, renderBeat } from './spin-beats.mjs';
import { playPad } from './spin-audio.mjs';
import { banks, padKeys, sounds, soundLink } from '../lib/spin-sounds.mjs';
const find = (id) => sounds.find((s) => s.id === id);
function read(key) {
  try {
    return localStorage.getItem('spin-deck-' + key);
  } catch {}
}
function save(key, value) {
  try {
    localStorage.setItem('spin-deck-' + key, value);
  } catch {}
}

export function mountDeck(root, connect, audioRunning) {
  const get = (name) => root.querySelector('[data-' + name + ']');
  const deck = get('deck'),
    status = get('deck-status'),
    volume = get('pad-volume');
  const tabs = [...deck.querySelectorAll('[data-bank]')],
    keys = [...deck.querySelectorAll('[data-key]')];
  const pickers = root.querySelectorAll('[data-bank-picker]');
  const winChoices = root.querySelectorAll('[data-win-choice]');
  const resets = root.querySelectorAll('[data-reset-pad]');
  const quick = get('console');
  const quickVolume = get('quick-volume');
  const pads = [...quick.querySelectorAll('[data-pad]')];
  const switches = [...quick.querySelectorAll('[data-switch]')];
  const modes = [...root.querySelectorAll('[data-mode="layer"], [data-mode="cut"]')];
  const beats = [...root.querySelectorAll('[data-beat]')];
  let mode = read('mode') === 'cut' ? 'cut' : 'layer';
  let groove, beat;
  const linked = find(new URL(location.href).searchParams.get('sound'));
  let selected = linked ?? banks.Reacts[0],
    win = find(read('win')),
    current,
    muted = false;
  let master,
    epoch = 0;
  const voices = new Map(),
    buffers = new Map();
  let decoder, visible = false;
  quickVolume.value = volume.value = read('volume') ?? '75';
  function load(sound) {
    if (!buffers.has(sound.id)) {
      const pending = fetch('/spin-brand/sounds/' + sound.id + '.mp3')
        .then((response) => {
          if (!response.ok) throw new Error('Audio unavailable');
          return response.arrayBuffer();
        })
        .then((data) => {
          // Decode before the gesture without starting a live audio device.
          decoder ??= new OfflineAudioContext(1, 1, 44100);
          return decoder.decodeAudioData(data);
        })
        .catch((error) => {
          buffers.delete(sound.id);
          throw error;
        });
      buffers.set(sound.id, pending);
    }
    return buffers.get(sound.id);
  }
  function warm(group) {
    for (const pad of group) if (pad.peaks) void load(pad).catch(() => {});
  }
  function showPlayback() {
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    for (const button of beats) {
      button.hidden = !groove;
      button.setAttribute('aria-pressed', String(!!beat));
      if (groove) button.querySelector('span').textContent =
        (beat ? 'Stop beat' : 'Play beat') + ' · ' + groove.bpm + ' BPM';
    }
  }
  function refresh() {
    const same = win === selected;
    get('win-pad').setAttribute('aria-pressed', String(same));
    get('win-pad').querySelector('span').textContent = same ? 'Win sound' : 'Set win sound';
    for (const picker of winChoices) if (picker.value !== (win?.id ?? '')) picker.value = win?.id ?? '';
    for (const reset of resets) reset.disabled = !win;
    keys.forEach((button, i) => {
      const pad = current[i];
      for (const target of [button, pads[i]]) {
        target.toggleAttribute('data-playing', !!voices.get(pad.id)?.started);
      }
      button.toggleAttribute('data-selected', pad === selected);
      button.setAttribute('aria-pressed', String(pad === selected));
    });
  }
  function select(pad) {
    selected = pad;
    get('pad-share').hidden = true;
    status.textContent = pad.title;
    refresh();
  }
  function bank(name, pad = banks[name][0]) {
    if (current !== banks[name]) stopBeat();
    current = banks[name];
    groove = grooves[name];
    for (const picker of pickers) picker.value = name;
    showPlayback();
    tabs.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.bank === name)));
    switches.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.switch === name)));
    [...keys, ...pads].forEach((button, i) => {
      const s = current[i % pads.length];
      button.style.setProperty('--duration', s.ms + 'ms');
      button.querySelector('strong').textContent = s.title;
      button.querySelector('small').textContent = (s.ms / 1000).toFixed(1) + 's';
      button.setAttribute('aria-label', 'Play ' + (groove ? name + ' ' : '') + s.title);
      const icon = get('icons').content.querySelector('[data-symbol="' + s.id + '"]');
      button.querySelector('i').replaceChildren(icon.cloneNode(true));
      const path = button.querySelector('.wave path');
      if (s.peaks) {
        path.setAttribute(
          'd',
          [...s.peaks]
            .map((char, j) => {
              const y = Math.max(1, parseInt(char, 16) - 1);
              return 'M' + (j * 4 + 2) + ' ' + (16 - y) + 'v' + 2 * y;
            })
            .join(' '),
        );
      } else path.setAttribute('d', 'M1 21h12v-7h14v-6h14v12h14v-6h14v-7h14v12h12');
    });
    if (deck.open || visible) warm(current);
    get('pad-status').textContent = '';
    select(pad);
  }
  // A short release avoids a click when cutting a bass note mid-wave.
  function release(voice) {
    const { out, source } = voice;
    const now = out.context.currentTime;
    out.gain.setValueAtTime(1, now);
    out.gain.linearRampToValueAtTime(0, now + 0.004);
    source?.stop(now + 0.004);
    setTimeout(() => out.disconnect(), 30);
  }
  function discard(id) {
    const voice = voices.get(id);
    if (!voice) return;
    voices.delete(id);
    clearTimeout(voice.timer);
    release(voice);
  }
  function stopBeat() {
    if (beat?.source) release(beat);
    if (beat?.frame) cancelAnimationFrame(beat.frame);
    for (const button of beats) button.style.removeProperty('--step');
    beat = undefined;
    showPlayback();
  }
  function silence() {
    epoch++;
    stopBeat();
    for (const id of voices.keys()) discard(id);
    refresh();
  }
  function stop() {
    silence();
    describeWin();
    status.textContent = get('pad-status').textContent = 'Stopped';
  }
  volume.oninput = quickVolume.oninput = (event) => {
    quickVolume.value = volume.value = event.target.value;
    save('volume', volume.value);
    if (win) describeWin();
    if (master) master.gain.value = Number(volume.value) / 100;
    status.textContent = get('pad-status').textContent = 'Volume · ' + volume.value + '%';
  };
  function canPlay(feedback) {
    if (muted) feedback.textContent = 'Sound off · tap the speaker to unmute';
    else if (!Number(volume.value)) feedback.textContent = 'Soundboard volume is at zero.';
    else return true;
    return false;
  }
  async function prepare() {
    const { audio, mix } = await connect();
    if (audio?.state !== 'running') throw new Error('Audio unavailable');
    if (master?.context !== audio) {
      master = audio.createGain();
      master.gain.value = Number(volume.value) / 100;
      const limiter = audio.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.002;
      master.connect(limiter).connect(mix);
    }
    return audio;
  }
  for (const button of modes) button.onclick = () => {
    if (button.dataset.mode === mode) return;
    mode = button.dataset.mode;
    if (mode === 'cut') stop();
    save('mode', mode);
    showPlayback();
  };
  for (const button of beats) button.onclick = async () => {
    if (beat) return stopBeat();
    const feedback = deck.open ? status : get('pad-status');
    if (!groove || !canPlay(feedback)) return;
    if (mode === 'cut') silence();
    const request = {};
    beat = request;
    showPlayback();
    try {
      const [audio, clips] = await Promise.all([prepare(), Promise.all(current.map(load))]);
      if (beat !== request) return;
      const source = audio.createBufferSource();
      source.buffer = renderBeat(audio, groove, clips);
      source.loop = true;
      request.out = audio.createGain();
      source.connect(request.out).connect(master);
      const start = audio.currentTime;
      source.start(start);
      request.source = source;
      const interval = 60 / groove.bpm;
      let previous = -1;
      const tick = () => {
        if (beat !== request) return;
        const step = Math.floor((audio.currentTime - start) / interval) % 4;
        if (step !== previous) {
          previous = step;
          for (const button of beats) button.style.setProperty('--step', String(step));
        }
        request.frame = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      if (beat !== request) return;
      stopBeat();
      feedback.textContent = 'Couldn’t play the beat. Tap to retry.';
    }
  };
  async function play(pad, { fallback, preview } = {}) {
    const feedback = preview ?? (deck.open ? status : get('pad-status'));
    if (!canPlay(feedback)) return;
    // Invalidate previous work before awaiting audio unlock or a download.
    if (mode === 'cut') silence();
    const ticket = epoch;
    try {
      const audio = await prepare();
      if (ticket !== epoch || muted || (preview && pad !== win)) return;
      discard(pad.id);
      if (voices.size >= 4) discard(voices.keys().next().value);
      const voice = { out: audio.createGain(), preview };
      voice.out.connect(master);
      voices.set(pad.id, voice);
      const started = () => {
        voice.started = true;
        refresh();
        const index = current.indexOf(pad);
        for (const button of [pads[index], keys[index]]) {
          for (const animation of button?.getAnimations?.({ subtree: true }) ?? []) {
            if (animation.animationName?.includes('elapsed')) animation.currentTime = 0;
          }
        }
      };
      const finish = () => {
        if (voices.get(pad.id) !== voice) return;
        voices.delete(pad.id);
        voice.out.disconnect();
        refresh();
      };
      if ('index' in pad) {
        playPad(audio, voice.out, pad.index);
        started();
        voice.timer = setTimeout(finish, pad.ms + 80);
      } else {
        try {
          const buffer = await load(pad);
          if (voices.get(pad.id) !== voice) return;
          const source = (voice.source = audio.createBufferSource());
          source.buffer = buffer;
          source.onended = finish;
          source.connect(voice.out);
          source.start();
          started();
        } catch (error) {
          if (voices.get(pad.id) !== voice) return;
          finish();
          buffers.delete(pad.id);
          throw error;
        }
      }
      if (preview) feedback.textContent = pad.title + ' · Soundboard volume ' + volume.value + '%';
      else if (!deck.open && !fallback) feedback.textContent = pad.title;
    } catch {
      if (ticket !== epoch || muted || (preview && pad !== win)) return;
      feedback.textContent = 'Couldn’t play ' + pad.title + '. Tap to retry.';
      fallback?.();
    }
  }
  function trigger(i) {
    select(current[i]);
    void play(selected);
  }
  function open() {
    deck.showModal();
    deck.scrollTop = 0;
    bank(
      Object.keys(banks).find((k) => banks[k].includes(selected)),
      selected,
    );
  }
  for (const button of root.querySelectorAll('[data-open-deck]')) button.onclick = open;
  for (const picker of pickers) picker.onchange = () => bank(picker.value);
  for (const button of root.querySelectorAll('[data-bank-step]')) button.onclick = () => {
    const names = Object.keys(banks);
    const next = names.indexOf(pickers[0].value) + Number(button.dataset.bankStep);
    bank(names[(next + names.length) % names.length]);
  };
  for (const button of switches) button.onclick = () => {
    bank(button.dataset.switch);
    button.focus({ preventScroll: true });
  };
  tabs.forEach((button) => (button.onclick = () => bank(button.dataset.bank)));
  // Fire on contact, retaining click for keyboards and assistive technology.
  function bindPad(button, index) {
    let waitForClick = false;
    button.onpointerdown = (event) => {
      // A first touch may only unlock Web Audio on release.
      waitForClick = event.pointerType === 'touch' && !audioRunning();
      if (!waitForClick && event.button === 0) trigger(index);
    };
    button.onclick = (event) => {
      if (waitForClick || !event.detail) trigger(index);
      waitForClick = false;
    };
  }
  keys.forEach(bindPad);
  pads.forEach(bindPad);
  get('quick-random').onclick = get('random-pad').onclick = () =>
    trigger((current.indexOf(selected) + 1 + Math.floor(Math.random() * 7)) % 8);
  get('quick-cut').onclick = get('cut').onclick = stop;
  get('quick-mute').onclick = get('deck-mute').onclick = () => get('sound').click();
  function describeWin() {
    if (muted) return;
    get('sound-status').textContent = win
      ? 'Test ' + win.title + ' at ' + volume.value + '% soundboard volume.'
      : 'Play the win chime without starting a draw.';
  }
  function setWin(pad) {
    if (win && voices.get(win.id)?.preview) discard(win.id);
    win = pad;
    save('win', win?.id ?? '');
    describeWin();
    if (win) warm([win]);
    refresh();
    const feedback = deck.open ? status : get('pad-status');
    feedback.textContent = win ? win.title + ' will play on a win' : 'Original chime restored';
  }
  get('win-pad').onclick = () => setWin(selected);
  for (const picker of winChoices) picker.onchange = () => setWin(find(picker.value));
  for (const reset of resets) reset.onclick = () => setWin();
  get('copy-pad').onclick = async () => {
    const link = soundLink(selected.id);
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Sound link copied';
    } catch {
      const field = get('pad-share');
      field.hidden = false;
      field.value = link;
      field.select();
    }
  };
  quick.onkeydown = deck.onkeydown = (event) => {
    if (event.isComposing || event.target.isContentEditable || event.target.matches('input, textarea, select') || event.metaKey || event.altKey || event.ctrlKey || event.repeat) return;
    const index = event.key.length === 1 ? padKeys.indexOf(event.key.toUpperCase()) : -1;
    if (index >= 0) {
      event.preventDefault();
      trigger(index);
    }
    if (/^[1-8]$/.test(event.key)) trigger(Number(event.key) - 1);
    if (event.key === '0') stop();
  };
  deck.addEventListener('close', () => {
    stop();
    if (linked) {
      const url = new URL(location.href);
      url.searchParams.delete('sound');
      history.replaceState(history.state, '', url);
    }
  });
  window.addEventListener('pagehide', stop);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) warm(current);
  }, { rootMargin: '320px' });
  observer.observe(quick);
  if (win) warm([win]);
  bank('Reacts');
  if (linked) {
    selected = linked;
    open();
  }
  return {
    mute(value) {
      muted = value;
      describeWin();
      get('quick-mute').setAttribute('aria-pressed', String(!muted));
      get('deck-mute').setAttribute('aria-pressed', String(!muted));
      if (muted) stop();
      get('pad-status').textContent = muted ? 'Sound off' : '';
      if (deck.open) status.textContent = muted ? 'Sound off' : selected.title;
    },
    previewWin(chime, feedback) {
      if (win) return play(win, { preview: feedback });
      chime();
      feedback.textContent = 'No chime? Check media volume, silent mode and connected headphones.';
    },
    celebrate(fallback) {
      if (win) void play(win, { fallback });
      else fallback();
    },
  };
}
