import { playPad } from './spin-audio.mjs';
import { banks, sounds, soundLink } from '../lib/spin-sounds.mjs';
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

export function mountDeck(root, connect) {
  const get = (name) => root.querySelector('[data-' + name + ']');
  const deck = get('deck'),
    status = get('deck-status'),
    volume = get('pad-volume');
  const tabs = [...deck.querySelectorAll('[data-bank]')],
    keys = [...deck.querySelectorAll('[data-key]')];
  const linked = find(new URL(location.href).searchParams.get('sound'));
  let selected = linked ?? banks.Reacts[0],
    win = find(read('win')),
    current,
    muted = false;
  let master,
    epoch = 0;
  const voices = new Map(),
    buffers = new Map();
  volume.value = read('volume') ?? '75';
  function load(sound) {
    if (!buffers.has(sound.id)) {
      const pending = fetch('/spin-brand/sounds/' + sound.id + '.mp3')
        .then((response) => {
          if (!response.ok) throw new Error('Audio unavailable');
          return response.arrayBuffer();
        })
        .catch((error) => {
          buffers.delete(sound.id);
          throw error;
        });
      buffers.set(sound.id, pending);
    }
    return buffers.get(sound.id);
  }
  function refresh() {
    const same = win === selected;
    get('win-pad').setAttribute('aria-pressed', String(same));
    get('win-pad').querySelector('span').textContent = same ? 'Win sound' : 'Set win sound';
    get('current-win').textContent = 'On win · ' + (win?.title ?? 'Original chime');
    get('reset-pad').disabled = !win;
    keys.forEach((button, i) => {
      const pad = current[i];
      button.toggleAttribute('data-playing', voices.has(pad.id));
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
    current = banks[name];
    tabs.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.bank === name)));
    keys.forEach((button, i) => {
      const s = current[i];
      button.querySelector('strong').textContent = s.title;
      button.querySelector('small').textContent = (s.ms / 1000).toFixed(1) + 's';
      button.setAttribute('aria-label', 'Play ' + s.title);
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
        if (deck.open) void load(s).catch(() => {});
      } else path.setAttribute('d', 'M1 21h12v-7h14v-6h14v12h14v-6h14v-7h14v12h12');
    });
    select(pad);
  }
  function discard(id) {
    const voice = voices.get(id);
    if (!voice) return;
    voices.delete(id);
    clearTimeout(voice.timer);
    voice.out.disconnect();
    voice.source?.stop();
  }
  function stop() {
    epoch++;
    for (const id of voices.keys()) discard(id);
    refresh();
    status.textContent = 'Stopped';
  }
  volume.oninput = () => {
    save('volume', volume.value);
    if (master) master.gain.value = Number(volume.value) / 100;
    status.textContent = 'Volume · ' + volume.value + '%';
  };
  async function play(pad, fallback) {
    const feedback = deck.open ? status : get('pad-status');
    if (muted) {
      feedback.textContent = 'Sound off · tap the speaker to unmute';
      return;
    }
    if (!Number(volume.value)) {
      feedback.textContent = 'Volume is at zero';
      return;
    }
    const ticket = epoch;
    try {
      const { audio, mix } = await connect();
      if (ticket !== epoch || muted) return;
      if (audio?.state !== 'running') throw new Error('Audio unavailable');
      if (!master) {
        master = audio.createGain();
        master.gain.value = Number(volume.value) / 100;
        const limiter = audio.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.ratio.value = 10;
        limiter.attack.value = 0.002;
        master.connect(limiter).connect(mix);
      }
      discard(pad.id);
      if (voices.size >= 4) discard(voices.keys().next().value);
      const voice = { out: audio.createGain() };
      voice.out.connect(master);
      voices.set(pad.id, voice);
      refresh();
      const finish = () => {
        if (voices.get(pad.id) !== voice) return;
        voices.delete(pad.id);
        voice.out.disconnect();
        refresh();
      };
      if ('index' in pad) {
        playPad(audio, voice.out, pad.index);
        voice.timer = setTimeout(finish, pad.ms + 80);
      } else {
        try {
          const raw = await load(pad);
          const buffer = raw instanceof ArrayBuffer ? await audio.decodeAudioData(raw.slice(0)) : raw;
          buffers.set(pad.id, Promise.resolve(buffer));
          if (voices.get(pad.id) !== voice) return;
          const source = (voice.source = audio.createBufferSource());
          source.buffer = buffer;
          source.onended = finish;
          source.connect(voice.out);
          source.start();
        } catch (error) {
          if (voices.get(pad.id) !== voice) return;
          finish();
          buffers.delete(pad.id);
          throw error;
        }
      }
      if (!deck.open && !fallback) feedback.textContent = pad.title;
    } catch {
      if (ticket !== epoch || muted) return;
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
  for (const button of root.querySelectorAll('[data-pad]'))
    button.onclick = () => {
      const pad = banks.Reacts[Number(button.dataset.pad)];
      bank('Reacts', pad);
      void play(pad);
    };
  tabs.forEach((button) => (button.onclick = () => bank(button.dataset.bank)));
  keys.forEach((button, i) => (button.onclick = () => trigger(i)));
  get('random-pad').onclick = () => trigger((current.indexOf(selected) + 1 + Math.floor(Math.random() * 7)) % 8);
  get('cut').onclick = stop;
  get('deck-mute').onclick = () => get('sound').click();
  get('win-pad').onclick = () => {
    win = selected;
    save('win', win.id);
    refresh();
    status.textContent = win.title + ' will play on a win';
  };
  get('reset-pad').onclick = () => {
    win = undefined;
    save('win', '');
    refresh();
    status.textContent = 'Original chime restored';
  };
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
  deck.onkeydown = (event) => {
    if (event.target.matches('input') || event.metaKey || event.altKey || event.ctrlKey || event.repeat) return;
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
  bank('Reacts');
  if (linked) {
    selected = linked;
    open();
  }
  return {
    mute(value) {
      muted = value;
      get('deck-mute').setAttribute('aria-pressed', String(!muted));
      if (muted) stop();
      if (deck.open) status.textContent = muted ? 'Sound off' : selected.title;
    },
    celebrate(fallback) {
      if (win) void play(win, fallback);
      else fallback();
    },
  };
}
