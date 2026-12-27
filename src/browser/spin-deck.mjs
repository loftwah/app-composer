import { paintSpinWheel, winnerAngle } from './spin-wheel.mjs';
import { synthDrum } from './spin-drums.mjs';
import { mountRecorder } from './spin-recorder.mjs';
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
  const keys = [...deck.querySelectorAll('[data-key]')];
  const pickers = root.querySelectorAll('[data-bank-picker]');
  const winChoices = root.querySelectorAll('[data-win-choice]');
  const resets = root.querySelectorAll('[data-reset-pad]');
  const quick = get('console');
  function wrap(index) {
    const enabled = Number.isInteger(index) && index >= 0 && index < 8;
    for (const panel of [deck, quick]) {
      panel.toggleAttribute('data-wrap', enabled);
      if (enabled) panel.style.setProperty('--wrap', 'url(/sp16/skin-' + index + '.webp)');
      else panel.style.removeProperty('--wrap');
    }
  }
  if (read('skin')) wrap(Number(read('skin')));
  window.addEventListener('sp16-skin', (event) => wrap(event.detail));
  const quickVolume = get('quick-volume');
  const pads = [...quick.querySelectorAll('[data-pad]')];
  const modes = [...root.querySelectorAll('[data-mode="layer"], [data-mode="cut"]')];
  const beats = [...root.querySelectorAll('[data-beat]')];
  let groove, beat, bankName, drumOffset;
  let mode = read('mode') === 'cut' ? 'cut' : 'layer';
  let drumMode = read('drum-mode') === 'cut' ? 'cut' : 'layer';
  let grid = read('layout') === 'grid',
    repeat = false,
    liveGeneration = 0;
  const gridKeys = 'ZXCVASDFQWER1234';
  const validMap = (value) =>
    typeof value === 'string' && /^[A-Z0-9;,./]{16}$/.test(value) && new Set(value).size === 16;
  let custom = read('pad-map');
  let mapped = validMap(custom) && read('layout-override') !== custom;
  const mapping = () => (mapped ? custom : grid ? gridKeys : padKeys);
  const punctuation = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/' };
  // Eight-effect banks share eight drums. Longer groove scores wrap onto
  // those same eight voices for both audio and the step lights.
  const backingPad = (i) => (drumOffset ? 8 + (i % 8) : i);
  const held = new Map();
  const strikes = new WeakMap();
  function flash(index) {
    for (const button of [keys[index], pads[index]]) {
      clearTimeout(strikes.get(button));
      button.setAttribute('data-strike', '');
      strikes.set(
        button,
        setTimeout(() => button.removeAttribute('data-strike'), 92),
      );
    }
  }
  function layout() {
    const map = mapping();
    for (const button of root.querySelectorAll('[data-layout]')) {
      button.setAttribute('aria-pressed', String(mapped || grid));
      button.textContent = mapped ? 'Keys · SP-16' : grid ? 'Keys · 4×4' : 'Keys · Home';
    }
    keys.forEach((key, i) => {
      for (const button of [key, pads[i]]) {
        button.querySelector('kbd').textContent = map[i];
        button.setAttribute('aria-keyshortcuts', (i < 8 && !mapped && !grid ? i + 1 + ' ' : '') + map[i]);
        button.style.order = mapped || grid ? String(3 - Math.floor(i / 4)) : '';
      }
    });
  }
  function releaseKey(key) {
    clearInterval(held.get(key));
    held.delete(key);
  }
  function releaseKeys() {
    for (const key of held.keys()) releaseKey(key);
  }
  window.addEventListener('blur', releaseKeys);
  window.addEventListener('keyup', (e) => releaseKey(e.code));
  for (const type of ['pointerup', 'pointercancel'])
    window.addEventListener(type, (e) => releaseKey(e.pointerId));
  function syncMap(value) {
    if (custom === value) return;
    save('layout-override', '');
    releaseKeys();
    custom = value;
    mapped = validMap(value);
    layout();
  }
  window.addEventListener('sp16-keys', (event) => syncMap(event.detail));
  window.addEventListener('storage', (event) => {
    if (event.key === 'spin-deck-pad-map') syncMap(event.newValue);
  });
  for (const button of root.querySelectorAll('[data-layout]'))
    button.onclick = () => {
      releaseKeys();
      if (mapped) mapped = grid = false;
      else if (grid && validMap(custom)) mapped = true;
      else grid = !grid;
      save('layout', grid ? 'grid' : 'home');
      save('layout-override', !mapped && validMap(custom) ? custom : '');
      layout();
    };
  for (const button of root.querySelectorAll('[data-repeat]'))
    button.onclick = () => {
      repeat = !repeat;
      releaseKeys();
      for (const target of root.querySelectorAll('[data-repeat]'))
        target.setAttribute('aria-pressed', String(repeat));
    };
  const linked = find(new URL(location.href).searchParams.get('sound'));
  let selected = linked ?? banks.Reacts[0],
    win = find(read('win')),
    current,
    muted = false;
  let master,
    epoch = 0;
  const voices = new Map(),
    buffers = new Map();
  let decoder,
    visible = false;
  quickVolume.value = volume.value = read('volume') ?? '75';
  const recorder = mountRecorder(
    root,
    prepare,
    (index, level, when) => play(current[index], { level, when }),
    stopBeat,
    () => canPlay(deck.open ? status : get('pad-status')),
    (index) => flash(backingPad(index)),
  );
  // Two full kits are enough for a quick switch back. Playing voices hold
  // their own buffers, so eviction never cuts a sound short.
  function load(sound) {
    if (buffers.has(sound.id)) {
      const cached = buffers.get(sound.id);
      buffers.delete(sound.id);
      buffers.set(sound.id, cached);
      return cached;
    }
    if (buffers.size >= 32) buffers.delete(buffers.keys().next().value);
    if (sound.kit) {
      decoder ??= new OfflineAudioContext(1, 1, 44100);
      buffers.set(sound.id, Promise.resolve(synthDrum(decoder, sound)));
    } else {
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
          if (buffers.get(sound.id) === pending) buffers.delete(sound.id);
          throw error;
        });
      buffers.set(sound.id, pending);
    }
    return buffers.get(sound.id);
  }
  function warm(group) {
    for (const pad of group) if (pad.peaks || pad.kit) void load(pad).catch(() => {});
  }
  function showPlayback() {
    for (const button of modes)
      button.setAttribute('aria-pressed', String(button.dataset.mode === (drumOffset ? mode : drumMode)));
    for (const button of beats) {
      button.setAttribute('aria-pressed', String(!!beat));
      button.querySelector('span').textContent =
        (beat ? 'Stop beat' : 'Play beat') + ' · ' + groove.bpm + ' BPM';
    }
  }
  function fillChoices(picker) {
    if (picker.options.length > 1) return;
    const groups = document.createDocumentFragment();
    for (const [name, group] of Object.entries(banks)) {
      const options = document.createElement('optgroup');
      options.label = name;
      for (const pad of group) {
        options.append(new Option(group.length === 16 ? name + ' · ' + pad.title : pad.title, pad.id));
      }
      groups.append(options);
    }
    picker.append(groups);
    picker.value = win?.id ?? '';
  }
  for (const picker of winChoices) {
    for (const event of ['focus', 'pointerdown'])
      picker.addEventListener(event, () => fillChoices(picker), { once: true });
  }
  const help = get('sound-help');
  help.addEventListener('toggle', () => {
    const credits = get('sample-credits');
    if (!help.open || credits.childElementCount) return;
    const list = document.createDocumentFragment();
    for (const pad of sounds) {
      if (!pad.url) continue;
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = pad.url;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = pad.title + ' · ' + pad.name;
      item.append(link, ' by ' + pad.by + ' (' + pad.license + ')');
      list.append(item);
    }
    credits.append(list);
  });

  const winButton = get('win-pad');
  const shareField = get('pad-share');
  function updateWin() {
    const same = win === selected;
    if (winButton.getAttribute('aria-pressed') !== String(same)) {
      winButton.setAttribute('aria-pressed', String(same));
      winButton.querySelector('span').textContent = same ? 'Win sound' : 'Set win sound';
    }
  }
  function syncChoices() {
    for (const picker of winChoices) {
      if (win) fillChoices(picker);
      picker.value = win?.id ?? '';
    }
    for (const reset of resets) reset.disabled = !win;
    updateWin();
  }
  // A retrigger can leave several voices sounding on the same pad.
  function updatePlaying(pad) {
    const i = current.indexOf(pad);
    if (i < 0) return;
    let playing = false;
    for (const voice of voices.values()) {
      if (voice.started && voice.pad === pad) {
        playing = true;
        break;
      }
    }
    keys[i].toggleAttribute('data-playing', playing);
    pads[i].toggleAttribute('data-playing', playing);
  }
  function markSelected(i, active) {
    if (i < 0) return;
    keys[i].toggleAttribute('data-selected', active);
    keys[i].setAttribute('aria-pressed', String(active));
  }
  function select(pad) {
    if (pad !== selected) {
      markSelected(current.indexOf(selected), false);
      selected = pad;
      markSelected(current.indexOf(pad), true);
      updateWin();
    }
    shareField.hidden = true;
    status.textContent = pad.title;
  }
  function warmBank() {
    for (const logo of root.querySelectorAll('[data-drum-logo]:not([src])'))
      logo.src = '/spin-brand/loftwahfm.webp';
    warm(current);
  }
  function bank(name, pad = banks[name][0]) {
    if (bankName !== name) {
      if (current) silence();
      bankName = name;
      const group = banks[name];
      drumOffset = group.length === 8 ? 8 : 0;
      const pattern = drumOffset ? 'Boom Bap' : name;
      current = drumOffset ? [...group, ...banks[pattern].slice(0, 8)] : group;
      groove = { ...grooves[pattern] };
      recorder.select(name, groove, redrawBeat, pattern);
    }
    layout();
    for (const picker of pickers) picker.value = name;
    showPlayback();
    if (deck.open || visible) warmBank();
    [...keys, ...pads].forEach((button, i) => {
      const index = i % pads.length;
      const sound = current[index];
      const kit = !drumOffset ? name + ' ' : index >= 8 ? 'Boom Bap ' : '';
      button.querySelector('strong').textContent = sound.title;
      button.setAttribute('aria-label', 'Play ' + kit + sound.title);
    });
    get('pad-status').textContent = '';
    keys.forEach((_, i) => markSelected(i, current[i] === pad));
    select(pad);
  }
  // A short release avoids a click when cutting a bass note mid-wave.
  function release(voice, when) {
    const { out, source } = voice;
    const now = Math.max(when ?? 0, out.context.currentTime);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + 0.004);
    source?.stop(now + 0.004);
    setTimeout(() => out.disconnect(), 30 + (now - out.context.currentTime) * 1000);
  }
  function discard(id, when) {
    const voice = voices.get(id);
    if (!voice) return;
    voices.delete(id);
    clearTimeout(voice.timer);
    release(voice, when);
    updatePlaying(voice.pad);
  }
  function stopBeat() {
    if (beat?.source) release(beat);
    if (beat?.frame) cancelAnimationFrame(beat.frame);
    for (const button of beats) button.style.removeProperty('--step');
    beat = undefined;
    recorder.detach();
    showPlayback();
  }
  function silence() {
    epoch++;
    releaseKeys();
    recorder.stop();
    stopBeat();
    for (const id of voices.keys()) discard(id);
    for (const button of [...pads, ...keys]) {
      clearTimeout(strikes.get(button));
      button.removeAttribute('data-strike');
    }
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
    else if (!Number(volume.value)) feedback.textContent = 'Pad volume is at zero.';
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
  for (const button of modes)
    button.onclick = () => {
      if (!drumOffset) {
        drumMode = button.dataset.mode;
        save('drum-mode', drumMode);
        showPlayback();
        return;
      }
      if (button.dataset.mode === mode) return;
      mode = button.dataset.mode;
      if (mode === 'cut') for (const [id, voice] of voices) if (voice.live) discard(id);
      save('mode', mode);
      showPlayback();
    };
  function redrawBeat() {
    showPlayback();
    if (!beat?.audio) return;
    const { audio, clips } = beat;
    const source = audio.createBufferSource();
    source.buffer = renderBeat(audio, groove, clips);
    source.loop = true;
    if (beat.source) release(beat);
    beat.out = audio.createGain();
    source.connect(beat.out).connect(master);
    source.start(audio.currentTime, ((recorder.position() % 32) * source.buffer.duration) / 32);
    beat.source = source;
  }
  for (const button of beats)
    button.onclick = async () => {
      if (beat) return stopBeat();
      const feedback = deck.open ? status : get('pad-status');
      if (!canPlay(feedback)) return;
      const request = {};
      beat = request;
      showPlayback();
      try {
        const [audio, clips] = await Promise.all([
          prepare(),
          Promise.all(current.map((_, i) => load(current[backingPad(i)]))),
        ]);
        if (beat !== request) return;
        request.audio = audio;
        request.clips = clips;
        recorder.sync(audio);
        redrawBeat();
        let previous = -1;
        const tick = () => {
          if (beat !== request) return;
          const step = Math.floor(recorder.position() / 4) % 4;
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
  async function play(pad, { fallback, preview, level = 1, when, index } = {}) {
    const feedback = preview ?? (deck.open ? status : get('pad-status'));
    if (!canPlay(feedback)) return;
    // Invalidate previous work before awaiting audio unlock or a download.
    const ticket = epoch;
    const drums = current.includes(pad) && !preview && !fallback;
    const live = drums && index !== undefined;
    if (live && (drumOffset ? mode : drumMode) === 'cut') {
      liveGeneration++;
      for (const [key, voice] of voices) if (voice.live) discard(key);
    }
    const generation = liveGeneration;
    const id = drums ? Symbol() : pad.id;
    try {
      const audio = await prepare();
      if ((live && generation !== liveGeneration) || ticket !== epoch || muted || (preview && pad !== win))
        return;
      if (index !== undefined && drums) recorder.note(audio, index, level);
      if (!drums) discard(id);
      if (
        drums &&
        /hat/i.test(current[drumOffset + 3].title) &&
        (pad === current[drumOffset + 2] || pad === current[drumOffset + 3])
      ) {
        for (const [key, voice] of voices) {
          if (
            voice.live === live &&
            (voice.pad === current[drumOffset + 2] || voice.pad === current[drumOffset + 3]) &&
            (voice.when ?? 0) <= (when ?? audio.currentTime)
          )
            discard(key, when);
        }
      }
      while (voices.size >= (drums ? 32 : 4)) discard(voices.keys().next().value);
      const voice = { out: audio.createGain(), preview, pad, when, live };
      voice.out.gain.value = level;
      voice.out.connect(master);
      voices.set(id, voice);
      const started = () => {
        voice.started = true;
        updatePlaying(pad);
        if (drums && (!live || when !== undefined)) {
          const i = current.indexOf(pad);
          if (when > audio.currentTime)
            voice.timer = setTimeout(() => flash(i), (when - audio.currentTime) * 1000);
          else flash(i);
        }
      };
      const finish = () => {
        if (voices.get(id) !== voice) return;
        voices.delete(id);
        voice.out.disconnect();
        updatePlaying(pad);
      };
      if ('index' in pad) {
        const fire = () => {
          playPad(audio, voice.out, pad.index);
          started();
          voice.timer = setTimeout(finish, pad.ms + 80);
        };
        if (when > audio.currentTime) voice.timer = setTimeout(fire, (when - audio.currentTime) * 1000);
        else fire();
      } else {
        try {
          const buffer = await load(pad);
          if (voices.get(id) !== voice) return;
          const source = (voice.source = audio.createBufferSource());
          source.buffer = buffer;
          source.onended = finish;
          source.connect(voice.out);
          source.start(when ?? 0);
          started();
        } catch (error) {
          if (voices.get(id) !== voice) return;
          finish();
          throw error;
        }
      }
      if (preview) feedback.textContent = pad.title + ' · Pad volume ' + volume.value + '%';
      else if (!deck.open && !fallback && when === undefined) feedback.textContent = pad.title;
    } catch {
      if ((live && generation !== liveGeneration) || ticket !== epoch || muted || (preview && pad !== win))
        return;
      feedback.textContent = 'Couldn’t play ' + pad.title + '. Tap to retry.';
      fallback?.();
    }
  }
  function trigger(i, soft = false, key) {
    const pad = current[i];
    const level = soft ? 0.45 : 1;
    flash(i);
    void play(pad, { index: i, level });
    select(pad);
    if (!repeat || key === undefined) return;
    releaseKey(key);
    let next = 1,
      start = master?.context.currentTime;
    const bpm = groove.bpm;
    held.set(
      key,
      setInterval(() => {
        const audio = master?.context;
        if (!audio) return;
        start ??= audio.currentTime;
        const step = 15 / bpm;
        const when = start + (next + (next % 2) * groove.swing) * step;
        if (when > audio.currentTime + 0.018) return;
        if (when >= audio.currentTime - 0.04) void play(pad, { index: i, level, when });
        next = Math.max(next + 1, Math.ceil((audio.currentTime - start) / step));
      }, 10),
    );
  }
  function open() {
    fillChoices(deck.querySelector('[data-win-choice]'));
    deck.showModal();
    deck.scrollTop = 0;
    bank(bankName, selected);
  }
  let studio, loading;
  async function reveal(view = 'pads') {
    releaseKeys();
    stop();
    const entry = new URL(location.href);
    try {
      loading ??= import(/* @vite-ignore */ new URL('/sp16/studio.js', location.origin).href).then((m) =>
        m.mount({
          entry,
          board: open,
          stop,
          paint(canvas, choices, winner) {
            paintSpinWheel(canvas.getContext('2d'), choices, winnerAngle(winner, choices.length), { winner });
          },
          wheel: () => {
            const button = ['draw', 'spin-now', 'spin-again']
              .map(get)
              .find((b) => b?.getClientRects().length && !b.disabled);
            if (!button) throw Error('Set up the wheel first');
            button.click();
          },
        }),
      );
      studio = await loading;
      deck.close();
      studio.show(view);
    } catch (error) {
      loading = null;
      open();
      status.textContent = 'Could not open SP-16. Try again.';
      console.error(error);
    }
  }
  for (const button of root.querySelectorAll('[data-studio]'))
    button.onclick = () => reveal(button.dataset.studio);
  for (const button of root.querySelectorAll('[data-open-deck]'))
    button.onclick = quick.contains(button) ? open : () => reveal();
  document.addEventListener('keydown', (e) => {
    if (
      e.code === 'Backquote' &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.target.closest('input,textarea,select,[contenteditable]')
    ) {
      e.preventDefault();
      studio?.visible() ? studio.hide() : reveal();
    }
  });
  for (const picker of pickers)
    picker.onchange = () => {
      bank(picker.value);
      (deck.open ? keys : pads)[0].focus({ preventScroll: true });
    };
  for (const button of root.querySelectorAll('[data-bank-step]'))
    button.onclick = () => {
      const names = Object.keys(banks);
      const next = names.indexOf(pickers[0].value) + Number(button.dataset.bankStep);
      bank(names[(next + names.length) % names.length]);
    };
  // Fire on contact, retaining click for keyboards and assistive technology.
  function bindPad(button, index) {
    let waitForClick = false;
    button.onpointerdown = (event) => {
      // A first touch may only unlock Web Audio on release.
      waitForClick = event.pointerType === 'touch' && !audioRunning();
      if (!waitForClick && event.button === 0) trigger(index, event.shiftKey, event.pointerId);
    };
    button.onclick = (event) => {
      if (waitForClick || !event.detail) trigger(index);
      waitForClick = false;
    };
  }
  keys.forEach(bindPad);
  pads.forEach(bindPad);
  get('quick-random').onclick = get('random-pad').onclick = () =>
    trigger(
      (current.indexOf(selected) + 1 + Math.floor(Math.random() * (current.length - 1))) % current.length,
    );
  get('quick-cut').onclick = get('cut').onclick = stop;
  get('quick-mute').onclick = get('deck-mute').onclick = () => get('sound').click();
  function describeWin() {
    if (muted) return;
    get('sound-status').textContent = win
      ? 'Test ' + win.title + ' at ' + volume.value + '% pad volume.'
      : 'Play the win chime without starting a draw.';
  }
  function setWin(pad) {
    if (win && voices.get(win.id)?.preview) discard(win.id);
    win = pad;
    save('win', win?.id ?? '');
    describeWin();
    if (win) warm([win]);
    syncChoices();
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
  // Safari doesn't always focus clicked buttons. Keep the visible kit armed
  // after contact, without hijacking typing elsewhere on the wheel.
  let armed = false;
  document.addEventListener('pointerdown', (event) => {
    armed = quick.contains(event.target);
  });
  document.addEventListener('keydown', (event) => {
    if (studio?.visible() || event.defaultPrevented) return;
    if (!deck.open && !quick.contains(event.target) && !(armed && event.target === document.body)) return;
    if (event.target.matches('[data-tempo]') && event.key === 'Enter') {
      event.preventDefault();
      event.target.blur();
      (deck.open ? keys : pads)[0].focus({ preventScroll: true });
      return;
    }
    if (
      event.isComposing ||
      event.target.isContentEditable ||
      event.target.matches(
        'input:not([data-swing]):not([data-quick-volume]):not([data-pad-volume]), textarea, select',
      ) ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.repeat
    )
      return;
    if (event.target.matches('[data-quick-volume], [data-pad-volume]') && drumOffset && !mapped) return;
    const physical =
      punctuation[event.code] ??
      (/^(Key[A-Z]|Digit[0-9])$/.test(event.code)
        ? event.code.at(-1)
        : event.key.length === 1
          ? event.key.toUpperCase()
          : '');
    const index = physical ? mapping().indexOf(physical) : -1;
    if (index >= 0 && index < current.length) {
      event.preventDefault();
      trigger(index, event.shiftKey, event.code);
      return;
    }
    if (!mapped && !grid && /^[1-8]$/.test(event.key)) trigger(Number(event.key) - 1, false, event.code);
    if (!mapped && event.key === '0') stop();
  });
  deck.addEventListener('close', () => {
    stop();
    if (linked) {
      const url = new URL(location.href);
      url.searchParams.delete('sound');
      history.replaceState(history.state, '', url);
    }
  });
  window.addEventListener('pagehide', stop);
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        fillChoices(quick.querySelector('[data-win-choice]'));
        warmBank();
      }
    },
    { rootMargin: '320px' },
  );
  observer.observe(quick);
  syncChoices();
  bank(linked ? Object.keys(banks).find((k) => banks[k].includes(linked)) : 'Reacts', selected);
  if (linked) open();
  if (new URLSearchParams(location.search).has('sp16') || location.hash.startsWith('#beat=')) void reveal();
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
    landed(text) {
      studio?.landed(text);
    },
    celebrate(fallback) {
      if (win) void play(win, { fallback });
      else fallback();
    },
  };
}
