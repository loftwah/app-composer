import { decodeSpinHistory, historyFormat } from '../lib/spin-history.mjs';
import {mountKeptDraws} from './spin-kept.mjs';
import { mountOrder } from './spin-order.mjs';
import { mountSpinRecord } from './spin-record.mjs';
import { skins, setSkin } from './spin-skins.mjs';
import { sparkRound } from './spin-spark.mjs';
import { mountDining } from './spin-dining.mjs';
import {mountDeck} from './spin-deck.mjs';
import { destinationLinks } from '../lib/spin-travel.mjs';
import { diningById, diningMap } from '../lib/spin-dining.mjs';
import { initialMatch, emblems, matched, held, nextMatch } from '../lib/spin-match.mjs';
import { paintSlots } from './spin-slots.mjs';
import { packLink, lookupPack, questionsFor, variantFor } from "../lib/spin-pack-links.mjs";
import { displayUrl, reelStops } from '../lib/spin-display.mjs';
import { mountLibrary } from './wheel-library.mjs';
import { mountSpinEditor, nearbySearch } from './spin-editor.mjs';
import { paintSpinWheel, spinAngleAt, spinDetent, spinDistance, spinDuration, turn, winnerAngle } from './spin-wheel.mjs';
import { isSpinBrand, loadSpinChoiceIcons, spinChoiceIconUrl } from './spin-art.mjs';
import { mountSpinShare } from './spin-share.mjs';
import { spinShow } from './spin-show.mjs';
import { playPad, spinClick, spinChime, spinLaunch, reelStop } from './spin-audio.mjs';
import { readSpinExample } from '../lib/spin-examples.mjs';
import { spinOrigin } from '../lib/spin-site.mjs';
import { spinDefaultPreset, spinPresetById } from '../lib/spin-presets.mjs';
import { spinIdPattern, spinSecretPattern, openSpinMode, spinChoiceLimit, spinModeLabel, validateSpinConfig, verifySpin } from '../lib/spin-protocol.mjs';

const root = document.querySelector('[data-spin]');
if (root) mount(root);

function mount(root) {
  const get = name => root.querySelector('[data-' + name + ']');
  let slots = root.dataset.display === 'slots';
  const canvas = get('wheel');
  const ctx = canvas.getContext('2d');
  const setup = get('setup');
  const presetBar = get('spin-presets');
  mountLibrary(root);
  const hub = get('spin-hub');
  const spinControl = () => get('spin-primary').querySelector('button:not([hidden])');
  const { question, bestOf } = setup.elements;
  const currentId = new URL(location.href).searchParams.get('session');
  let example = root.dataset.spinExample;
  root.toggleAttribute("data-session-links", Boolean(currentId || example));
  const key = id => 'composer-spin-owner:' + id;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let session;
  // Remember only the public ID and expiry. The host key stays separate.
  const returnKey = 'composer-spin-unfinished';
  const setKept = mountKeptDraws(root, get);
  const returnLink = get('return-draw');
  function updateReturnLink() {
    returnLink.hidden = true;
    returnLink.removeAttribute('href');
    if (currentId || example || session || location.hash) return;
    try {
      const saved = JSON.parse(localStorage.getItem(returnKey));
      if (!saved || typeof saved.id !== 'string' || !spinIdPattern.test(saved.id) ||
          !(Date.parse(saved.expiresAt) > Date.now()) ||
          !spinSecretPattern.test(localStorage.getItem(key(saved.id)))) return;
      const url = new URL(root.dataset.spinPath, location.origin);
      url.searchParams.set('session', saved.id);
      if (saved.slots === true) url.searchParams.set('display', 'slots');
      returnLink.href = url.href;
      returnLink.hidden = false;
    } catch { /* Storage is optional. */ }
  }
  function rememberDraw(next) {
    returnLink.hidden = true;
    if (example) return;
    try {
      if (next.status === 'open' && owner) {
        localStorage.setItem(returnKey, JSON.stringify({ id: next.id, expiresAt: next.expiresAt, slots }));
      } else if (JSON.parse(localStorage.getItem(returnKey))?.id === next.id) {
        localStorage.removeItem(returnKey);
      }
    } catch { /* The session URL still works without a bookmark. */ }
  }
  updateReturnLink();
  addEventListener('pageshow', updateReturnLink);
  addEventListener('storage', updateReturnLink);
  let animating;
  let verification = 'pending';
  mountSpinRecord(get, () => ({
    session: animating ?? session, animation: panel.dataset.state, example,
    verification: animating && animating !== session ? 'pending' : verification,
  }));
  let challenge;
  let quick=new URL(location.href).searchParams.get('play')==='quick';
  let sparkMode = new URL(location.href).searchParams.get('play')==='spark';
  let theme = new URL(location.href).searchParams.get('theme');
  if(!theme)try{theme=localStorage.getItem('spin-skin');}catch{}
  if (!Object.hasOwn(skins,theme)) theme='arcade';
  function styleLinks(url) {
    if(theme==='arcade')url.searchParams.delete('theme');else url.searchParams.set('theme',theme);
    if(slots && sparkMode)url.searchParams.set('play','spark');
    else if(slots && quick && !example)url.searchParams.set('play','quick');
    else url.searchParams.delete('play');
    return url;
  }
  function applySkin(){
    setSkin(theme);
    root.dataset.skin=theme;
    for(const button of root.querySelectorAll('[data-skin] button[data-skin]'))button.setAttribute('aria-pressed',String(button.dataset.skin===theme));
  }
  applySkin();
  let game=initialMatch();
  const arcade=()=>slots && !quick && !session && !currentId && !example;
  const holds=get('holds');
  const reels=[...root.querySelectorAll('[data-reel]')];
  const localControls = mountDining(root, get, href => packDisplay(href));
  let owner = '';
  let playing = false;
  let sound = true;
  try { sound = localStorage.getItem('composer-spin-sound') !== 'off'; } catch {}
  let automatic = false;
  let audio;
  let openingAudio;
  let mix;
  let angle = 0;
  let wheelLabels = [];
  let direction = 1;
  const panel = get('wheel-panel');
  const resultDisplay = get('result-display');
  const wheelTap = get('wheel-tap');
  const show = spinShow(get('fireworks'), get('sky'), reduced);
  const arena = get('arena');
  const arenaSpin = get('arena-spin');
  let power = 0;
  get('expand').addEventListener('click', () => {
    get('arena-stage').append(wheelTap);
    get('hold-arena').append(holds);
    syncHub();
    arena.showModal();
    if (!arenaSpin.disabled) arenaSpin.focus();
  });
  get('collapse').addEventListener('click', () => arena.close());
  arena.addEventListener('close', () => {
    get('hold-home').append(holds);
    get('home-stage').insertBefore(wheelTap, arena);
    get('expand').focus({ preventScroll: true });
  });
  arenaSpin.addEventListener('click', activateWheel);
  const sharing = mountSpinShare(get('share-dialog'), resultDisplay, async () => {
    await armSound();
    return sound ? audio : undefined;
  }, reduced);

  const showError = message => {
    get('error').textContent = message;
    if (message && arena.open) arena.close();
  };
  const showResult = message => {
    get('arena-result').textContent = message;
    const status = get('result');
    if (status.textContent !== message) status.textContent = message;
  };
  const focusAction = name => requestAnimationFrame(() => (arena.open ? arenaSpin : get(name)).focus({ preventScroll: true }));
  const rules = config => config.bestOf === openSpinMode ? 'Each spin counts. Finish whenever you like.' :
    config.bestOf === 1 ? '' :
      config.entries.length === 2 ? `First to ${Math.floor(config.bestOf / 2) + 1} wins the series.` :
        `${config.bestOf} spins. The highest score wins. Ties get extra spins.`;
  const spark = sparkRound({
    reduce: reduced,
    draw: state=>paintSlots(ctx,wheelLabels,{spark:state}),
    sound(i,points){if(sound&&audio?.state==='running'){reelStop(audio,mix,i);if(points===100)playPad(audio,mix,4);}},
    status(label,result){get('result-label').textContent=label;showResult(result);}
  });
  const board = get('board-choices');
  const boardLabels = board ? JSON.parse(board.dataset.boardChoices) : [];
  function linked(url) {
    const target = new URL(displayUrl(url, slots));
    styleLinks(target);
    if(target.searchParams.has('session') && lookupPack(packId)) target.searchParams.set('preset',packId);
    if (board && !board.hidden) target.searchParams.set('board', board.dataset.boardIds);
    return target.href;
  }
  let packId = lookupPack(new URL(location.href).searchParams.get('preset'))?.id;
  const initialPack = packId;
  const templateLink = config => linked(packLink(config,packId,slots));
  function packDisplay(href) {
    const url = new URL(displayUrl(href, slots));
    styleLinks(url);
    return url.href;
  }
  function restorePackLinks() {
    for (const link of root.querySelectorAll('[data-pack-link]')) link.href = packDisplay(link.href);
    const pack=lookupPack(packId);
    const index = get('preset-index');
    if (index) index.hidden = packId !== initialPack || !pack || pack.entries.length !== wheelLabels.length || pack.entries.some((v,i)=>v!==wheelLabels[i]);
    const feedback = new URL('https://composer.loftwah.com/share/spin?feedback=1#spin-feedback');
    if (pack) feedback.searchParams.set('preset',pack.id);
    if (slots) feedback.searchParams.set('display','slots');
    get('owner-link').href = feedback.href;
    get('report-link').href = 'https://github.com/loftwah/app-composer/issues/new?' + new URLSearchParams({title:'Spin · '+(pack?.label ?? 'New wheel')});
    const local=diningById.get(packId);
    get('local-note').hidden=!local;
    localControls(local, Boolean(session || currentId || example));
    describeLineup(wheelLabels);
    for(const link of root.querySelectorAll('[data-pack-link]')) link.toggleAttribute('data-current',link.dataset.packLink===packId);
    const variants=get('variants');
    const related=pack && !local && Object.values(spinPresetById).filter(p=>p.id!==packId && p.label.split(' · ')[0]===pack.label.split(' · ')[0]);
    variants.hidden=!related?.length;
    variants.replaceChildren(...(related||[]).map(p=>{
      const a=document.createElement('a');
      a.href=packDisplay(new URL(root.dataset.spinPath+'?preset='+p.id,location.origin));
      a.textContent=p.label.split(' · ')[1]??p.label;
      return a;
    }));
    if (local) {
      variants.hidden=false;
      for(const menu of local.menus) {
        const link=document.createElement('a');
        link.href=packDisplay(new URL(root.dataset.spinPath+'?preset='+menu.id,location.origin));
        link.textContent=menu.label+' · '+menu.entries.length;
        if(menu.id===packId)link.setAttribute('aria-current','page');
        variants.append(link);
      }
    }
    if (packId === spinDefaultPreset || packId === 'fast-food-three' || packId === 'takeaway') {
      const menu = spinPresetById.takeaway;
      const chains = spinPresetById[spinDefaultPreset].entries;
      const allChains = wheelLabels.length === chains.length && chains.every((label,i) => wheelLabels[i] === label);
      const next = allChains ? menu : spinPresetById[spinDefaultPreset];
      const link = document.createElement('a');
      link.href = packDisplay(new URL(root.dataset.spinPath + '?preset=' + next.id, location.origin));
      link.textContent = allChains ? 'All ' + next.entries.length + ' takeaways' : next.entries.length + ' fast food chains';
      variants.append(link);
      variants.hidden = false;
    }
  }
  const shareUrl = id => linked(example ? spinOrigin + '/?example=' + encodeURIComponent(example) :
    new URL(root.dataset.spinPath + '?session=' + encodeURIComponent(id), location.origin));
  const views = [...root.querySelectorAll('[data-view]')];
  const readyHint = () => slots ? 'Tap or pull the lever' : 'Tap or flick the wheel';
  let reelWinner = -1;
  function paint(context, labels, rotation, options = {}) {
    if(arcade() && sparkMode) {
      if(!spark.active)paintSlots(context,labels,{spark:{row:[0,0,0],score:0,locked:-1}});
      return;
    }
    if(arcade()) return paintSlots(context,labels,{game,pull:options.pull});
    if (!slots) return paintSpinWheel(context, labels, rotation, options);
    const winner = options.winner ?? -1;
    if (!options.motion && !options.pull) reelWinner = winner;
    paintSlots(context, labels, { ...options, tie: winner < 0 && !options.motion && session?.status === 'completed' });
  }
  function displayLabels() {
    restorePackLinks();
    root.dataset.display = slots ? 'slots' : 'wheel';
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === root.dataset.display));
    for (const link of root.querySelectorAll('[data-create-own],[data-example-link],[data-start-over] a')) link.href = displayUrl(link.href, slots);
    for (const control of [get('mute'),get('sound')]) control.setAttribute('aria-label', slots ? 'Slot sound' : 'Wheel sound');
    if (get('edit-label')) get('edit-label').textContent = slots ? 'Edit slots' : 'Edit wheel';
    get('share-label').textContent = slots ? 'Share slots' : 'Share wheel';
    document.getElementById('spin-choices').textContent = slots ? 'Edit slots' : 'Edit wheel';
    get('new-label').textContent = slots ? 'New set' : 'New wheel';
    get('browse-label').textContent = slots ? ' slots' : ' wheels';
    document.getElementById('library-title').textContent = slots ? 'Explore slots' : 'Explore wheels';
    get('shelf-title').textContent = slots ? 'Explore slots' : 'Explore wheels';
  }
  displayLabels();
  for(const button of get('skins').querySelectorAll('button')) button.onclick=()=>{
    theme=button.dataset.skin;
    applySkin();
    try{localStorage.setItem('spin-skin',theme);}catch{}
    history.replaceState(history.state,'',styleLinks(new URL(location.href)));
    restorePackLinks();
    if(session)render(session,true);else paint(ctx,wheelLabels,angle);
  };
  for (const button of views) button.addEventListener('click', () => {
    if (playing || gesture || button.getAttribute('aria-pressed') === 'true') return;
    spark.reset();
    slots = button.dataset.view === 'slots';
    history.replaceState(history.state, '', styleLinks(new URL(displayUrl(location.href, slots))));
    displayLabels();
    show.clear();
    if (session) {
      render(session, true);
    } else {
      if(!currentId && !example && !get('spin-now').disabled) describeGame();
      paint(ctx, wheelLabels, angle);
      syncHub();
    }
  });
  function syncHub() {
    const firstRoll = playing && session?.status === 'open' && !session.rounds.length;
    get('game-mode').hidden = !slots || Boolean(currentId || example || (session && !firstRoll));
    get('game-mode').inert=playing;
    get('game-play').setAttribute('aria-pressed',String(!quick && !sparkMode));
    get('game-spark').setAttribute('aria-pressed',String(sparkMode));
    get('skins').disabled=playing;
    get('game-skip').setAttribute('aria-pressed',String(quick));
    holds.hidden=!arcade()||sparkMode||!game.pulls||matched(game);
    holds.inert=playing;
    const dock=get('dock'), extra=get('rounds-home'), mode=document.getElementById('spin-mode');
    const gameMode=get('game-mode');
    const modeHost=holds.hidden && gameMode.hidden && get('next-game').hidden ? dock : extra;
    if(mode.parentElement!==modeHost) modeHost.append(mode);
    const gameHost=holds.hidden ? dock : extra;
    if(gameMode.parentElement!==gameHost) gameHost.append(gameMode);
    get('change-question').disabled=playing||(!session&&Boolean(currentId||example));
    const count=questionsFor(packId).length;
    get('question-count').textContent=session?'Remix':count+' questions';
    for(const step of root.querySelectorAll('[data-step]')) {
      step.disabled=get('change-question').disabled;
      step.style.visibility=session?'hidden':'';
    }
    get('travel').disabled=playing;
    if(!session)get('trip-stop').hidden=true;
    if(session?.status==='completed')get('share-label').textContent='Share result';
    get('spin-label').textContent=!arcade()?'Spin':sparkMode?(spark.active?'Stop '+(spark.locked+1):'Start'):matched(game)?'Reveal':game.pulls===2?'Nudge':game.pulls?'Pull again':'Pull';
    get('fast-copy').disabled=playing||get('share').disabled;
    get('next-game').inert=playing;
    get('jump-packs').disabled=playing;
    get('all-packs').disabled=playing;
    root.querySelector('.discovery').inert=playing;
    get('local-open').disabled=playing;
    get('pack-badge').disabled=playing;
    for (const button of views) button.disabled = playing;
    const control = spinControl();
    hub.disabled = playing || !control || control.disabled;
    arenaSpin.disabled = hub.disabled;
    arenaSpin.textContent = control?.textContent.trim() || 'Spin';
    get('arena-question').textContent = get('spin-heading').textContent;
    hub.setAttribute('aria-label', control === get('stage-replay') ? 'Watch the spin again' :
      slots ? 'Spin the reels' : control === get('spin-again') ? 'Spin this wheel again' : 'Spin the wheel');
  }

  function activateWheel() {
    const control = spinControl();
    if (control && !playing && !control.disabled) control.click();
  }

  const lineup = get('lineup');
  const filter = get('lineup-search');
  const applyLineup = get('lineup-apply');
  const includeAll = get('lineup-all');
  const toggleMatches = get('lineup-matches');
  let matchingRows = [];
  const lineupActions = get('lineup-actions');
  let rows = [];
  function countLineup() {
    const count = rows.filter(row => row.enabled).length;
    const matches = get('lineup-list').childElementCount;
    const found = filter.value.trim() ? matches + ' found · ' : '';
    const valid = count >= 2 && new Set(rows.filter(row => row.enabled)
      .map(row => row.label.normalize('NFC').toLocaleLowerCase('en-AU'))).size === count;
    get('lineup-count').textContent = found + count + ' of ' + rows.length + ' choices' +
      (lineupActions.hidden ? '' : count < 2 ? ' · Keep at least two' : !valid ? ' · Repeated names' :
        ' · ' + new Intl.NumberFormat('en-AU', { style: 'percent', maximumFractionDigits: 2 }).format(1 / count) + ' each');
    includeAll.disabled = count === rows.length;
    toggleMatches.hidden = !found || matches < 2 || matches === rows.length;
    toggleMatches.textContent = (matchingRows.every(row => row.enabled) ? 'Exclude ' : 'Include ') + matches + ' matches';
    applyLineup.disabled = !valid || !rows.some(row => row.enabled !== row.wasEnabled);
    applyLineup.textContent = 'Use ' + count + ' choices';
  }
  function filterLineup() {
    const q = filter.value.trim().toLowerCase();
    const list = get('lineup-list');
    matchingRows = [];
    const matches = rows.flatMap((row, index) => {
      if (!row.label.toLowerCase().includes(q)) return [];
      matchingRows.push(row);
      const item = document.createElement('li');
      item.value = index + 1;
      if (lineupActions.hidden) item.textContent = row.label;
      else {
        const label = document.createElement('label');
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = row.enabled;
        check.onchange = () => {
          row.enabled = check.checked;
          countLineup();
        };
        const number = document.createElement('span');
        number.setAttribute('aria-hidden', 'true');
        number.textContent = String(index + 1).padStart(2, '0');
        label.append(number, row.label, check);
        item.append(label);
      }
      return [item];
    });
    list.replaceChildren(...matches);
    list.scrollTop = 0;
    countLineup();
    get('lineup-note').hidden = slots || wheelLabels.length <= 16 || !lineupActions.hidden;
  }
  get('pack-badge').onclick = () => {
    filter.value = '';
    lineupActions.hidden = !wheelEditor || !!session || playing || setup.inert || setup.hidden;
    rows = lineupActions.hidden ? wheelLabels.map(label => ({ label, enabled: true }))
      : wheelEditor.lineup().map(row => ({ ...row, wasEnabled: row.enabled }));
    filterLineup();
    lineup.showModal();
    if (matchMedia('(pointer:fine)').matches) filter.focus();
  };
  toggleMatches.onclick = () => {
    const enabled = !matchingRows.every(row => row.enabled);
    matchingRows.forEach(row => { row.enabled = enabled; });
    filterLineup();
  };
  includeAll.onclick = () => {
    rows.forEach(row => { row.enabled = true; });
    filterLineup();
    (applyLineup.disabled ? filter : applyLineup).focus();
  };
  applyLineup.onclick = () => {
    if (session || playing || !wheelEditor?.applyLineup(rows)) return;
    lineup.close();
  };
  filter.oninput = filterLineup;
  function describeLineup(labels) {
    const badge=get('pack-badge');
    const pack=lookupPack(packId);
    badge.hidden = !labels.length;
    badge.setAttribute('aria-label', 'View all ' + labels.length + ' choices' + (pack ? ' · ' + pack.label : ''));
    badge.textContent = (packId==='chainsaw-man'?'Manga spoilers · ':'') + labels.length+' choices'+(pack ? ' · '+pack.label : '');
  }

  function showChoices(labels) {
    describeLineup(labels);
    if (board) {
      board.hidden = labels.length !== boardLabels.length || labels.some((label,i)=>label!==boardLabels[i]);
      const selected = get('picked-piece');
      selected.hidden = true;
      board.querySelectorAll('[data-board-piece]').forEach((link,i)=>{
        if (!board.hidden && session?.status === 'completed' && session.winner === i) {
          link.setAttribute('aria-current','true');
          selected.hidden=false;
          selected.href=link.href;
        } else link.removeAttribute('aria-current');
      });
    }
    const choices = labels.slice(0, 3).map(label => {
      const item = document.createElement('li');
      const source = spinChoiceIconUrl(label);
      if (source) {
        const image = new Image(30, 28);
        image.src = source;
        image.alt = '';
        item.append(image);
      }
      item.append(label);
      return item;
    });
    if (labels.length > 3) {
      const more = document.createElement('li');
      more.textContent = `+${labels.length - 3} more`;
      choices.push(more);
    }
    get('choice-preview').replaceChildren(...choices);
    const marks = labels.filter(isSpinBrand).slice(0, 8).map(label => {
      const image = new Image(32, 32);
      image.src = spinChoiceIconUrl(label);
      image.alt = label;
      return image;
    });
    get('arena-choices').replaceChildren(...marks);
  }

  function warmWheelIcons(labels) {
    const loading = loadSpinChoiceIcons(labels);
    if (!loading) return;
    void loading.then(() => {
      if (playing || wheelLabels !== labels) return;
      const completed = session?.status === 'completed';
      const winner = completed ? session.winner : session?.rounds.at(-1)?.winner ?? -1;
      paint(ctx, labels, angle, { winner, shade: completed });
    });
  }

  function setHeading(text) {
    const heading = get('spin-heading');
    heading.textContent = heading.title = text;
    heading.toggleAttribute('data-long-question', text.length > 32);
    heading.scrollTop = 0;
  }

  function updatePreview(labels, problem = '', brokenLink = false, preset = packId, questionOnly = false) {
    const changed = packId !== preset || labels.length !== wheelLabels.length || labels.some((v, i) => v !== wheelLabels[i]);
    if (changed) {game=initialMatch();spark.reset();}
    packId=preset;
    const best = Number(bestOf.value);
    get('rules').textContent = rules({ entries: labels, bestOf: best });
    if (!session) {
      setHeading(question.value.trim() || 'What should we pick?');
      // The heading sits outside the wheel. Keep the existing labels so a
      // pending icon load can still paint the current choices when it finishes.
      if (!questionOnly || changed || slots) {
        wheelLabels = labels;
        restorePackLinks();
        showChoices(labels);
        warmWheelIcons(labels);
        paint(ctx, labels, angle);
      }
      get('result-label').textContent = brokenLink ? 'Couldn’t open this link' : problem ? 'Edit wheel' : 'Ready to spin';
      if(problem)showResult(problem);else describeGame();
      get('share').disabled = playing || get('spin-now').disabled;
    }
    syncHub();
  }

  function render(next, keepAngle = false, holdReels = false) {
    const firstRender = !session || session.id !== next.id;
    session = next;
    root.setAttribute("data-session-links", "");
    setHeading(next.config.question);
    get('full-question').textContent = next.config.question;
    const showingExample = Boolean(example);
    get('spin-intro').hidden = !showingExample;
    get('spin-intro').textContent = showingExample ? 'Recorded draw' : '';
    const openMode = next.config.bestOf === openSpinMode;
    const isOpen = next.status === 'open';
    const completed = next.status === 'completed';
    const count = next.rounds.length;
    const canSpin = isOpen && Boolean(owner);
    rememberDraw(next);
    setKept(showingExample ? null : next, slots);
    get('share-label').textContent = 'Share draw';
    get('remix').textContent = slots ? 'Edit a copy of these slots' : 'Edit a copy of this wheel';
    bestOf.value = String(next.config.bestOf);
    bestOf.disabled = true;
    get('rules').textContent = rules(next.config);
    get('spin-again').hidden = isOpen || Boolean(currentId && !owner) || showingExample;
    get('stage-replay').hidden = !get('spin-again').hidden || count === 0 || isOpen;
    get('waiting').hidden = !isOpen || canSpin;
    get('finish').hidden = !openMode || !canSpin;
    get('finish').disabled = playing || count === 0;
    get('score-heading').textContent = openMode ? 'Session tally' : 'Series score';
    get('scores').setAttribute('aria-label', openMode ? 'Session tally' : 'Series score');
    get('draw').textContent = count ? 'Next spin' : 'Spin';
    if (firstRender) {
      get('score-details').open = next.config.entries.length <= 6;
      get('session').open = isOpen && next.config.bestOf !== 1;
    }
    setup.hidden = true;
    get('wheel-editor').close();
    const editChoices = get('edit-choices');
    if (editChoices) editChoices.hidden = true;
    wheelLabels=next.config.entries;
    restorePackLinks();
    showChoices(next.config.entries);
    if (get('edit-copy')) {
      get('edit-copy').hidden = false;
      const editUrl = new URL(templateLink(next.config));
      editUrl.hash = editUrl.hash ? editUrl.hash + '&edit=1' : 'edit=1';
      get('edit-copy').href = editUrl.href;
      editChoices?.setAttribute('aria-expanded', 'false');
    }
    for (const button of presetBar.querySelectorAll('[aria-pressed]')) button.removeAttribute('aria-pressed');
    get('spin-now').hidden = true;
    get('undo-wheel').hidden = true;
    panel.dataset.state = next.status;
    get('session').hidden = false;
    get('session-heading').textContent = completed ? 'Draw details' : 'Draw and score';
    const countLabel = `${count} ${count === 1 ? 'spin' : 'spins'}`;
    get('series').textContent = `${spinModeLabel(next.config.bestOf)} · ${countLabel} recorded.`;
    const wins = next.totals[next.winner];
    get('result-label').textContent = completed
      ? next.winner < 0 ? 'Final result' : next.config.bestOf === 1 ? 'Winner' : `Winner · ${wins} ${wins === 1 ? 'win' : 'wins'}`
      :
      next.status === 'abandoned' ? 'Draw closed' :
        next.tieBreak ? `Tie-break next · ${countLabel} recorded` : openMode ? `${countLabel} recorded` :
          next.config.bestOf === 1 ? 'Single spin' : `Round ${Math.min(count + 1, next.config.bestOf)} of ${next.config.bestOf}`;
    get('scores').replaceChildren(...next.config.entries.map((label, index) => {
      const item = document.createElement('li');
      if (index === next.winner) item.className = 'winner';
      const name = document.createElement('span');
      name.textContent = next.config.entries.length > 12 ? `${index + 1}. ${label}` : label;
      if (isSpinBrand(label)) {
        const mark = new Image(24, 24);
        mark.src = spinChoiceIconUrl(label);
        mark.alt = '';
        name.prepend(mark);
      }
      const score = document.createElement('strong');
      score.textContent = String(next.totals[index]);
      item.append(name, score);
      return item;
    }));
    const visibleRounds = next.rounds.slice(-50);
    get('history-note').hidden = visibleRounds.length === count;
    get('history-note').textContent = `Showing the latest ${visibleRounds.length} of ${count} spins. Download the finished session receipt for the full history.`;
    get('rounds').replaceChildren(...visibleRounds.map(round => {
      const li = document.createElement('li');
      li.textContent = `Round ${round.index + 1}${round.tieBreak ? ' · tie-break' : ''} — ${next.config.entries[round.winner]}`;
      return li;
    }));
    get('commitment').textContent = next.commitment;
    get('expiry').textContent = example ? 'Public launch example from a completed session.' :
      'Available until ' + new Date(next.expiresAt).toLocaleDateString('en-AU') + '.';
    get('refresh').hidden = !isOpen || Boolean(example);
    get('draw').hidden = !owner || next.status !== 'open';
    get('auto').hidden = get('draw').hidden || next.config.bestOf <= 1;
    get('abandon').hidden = !owner || next.status !== 'open';
    get('playback').hidden = isOpen || (!showingExample && !currentId && count === 0);
    get('replay-last').hidden = count === 0 || !get('stage-replay').hidden;
    get('create-own').hidden = !showingExample && !currentId;
    get('replay-series').hidden = count < 2;
    get('replay-series').textContent = openMode && count > 3 ? 'Replay the last 3 spins' : 'Replay the series';
    const winner = next.config.entries[next.winner];
    const trip=completed && destinationLinks(packId,winner);
    get('trip-stop').hidden=!trip;
    if(trip){
      get('first-stop').textContent=trip.start;
      get('map').href=trip.map;
      get('directions').href=trip.directions;
    }
    const takeaway = next.status === 'completed' && winner && (spinPresetById.takeaway.entries.includes(winner) || ['restaurants','cafes','cuisine','dinner','lunch','dessert','vegetarian-takeaway'].includes(packId));
    const local=diningById.get(packId);
    get('nearby').hidden=!(takeaway || (completed&&winner&&local));
    if(local && winner){
      get('nearby').href=diningMap(local,winner);
      get('nearby').textContent='Maps ↗';
    }else if(takeaway)get('nearby').href=nearbySearch(winner);
    get('next-game').hidden=!completed;
    get('fresh-play').hidden=slots && !quick && !get('spin-again').hidden;
    get('fresh-play').href=templateLink(next.config);
    get('fresh-play').textContent=slots && !quick?(sparkMode?'Play Triple spark':'Play Match 3'):'Play these choices';
    get('eliminate').hidden=!winner || next.config.entries.length<3 || Boolean(board);
    if(get('eliminate').hidden)get('fresh-play').hidden=false;
    if(!get('eliminate').hidden)get('eliminate').href=templateLink({...next.config,entries:next.config.entries.filter((_,i)=>i!==next.winner)});
    if(slots && !quick && completed)get('spin-again').textContent='Play again';
    else get('spin-again').textContent='Spin again';
    get('remix').href = get('edit-copy').href;
    const last = next.rounds.at(-1);
    const settledWinner = next.status === 'completed' && next.winner >= 0 ? next.winner : last?.winner;
    if (settledWinner !== undefined) angle = winnerAngle(settledWinner, next.config.entries.length);
    else if (!keepAngle) angle = 0;
    wheelLabels = next.config.entries;
    warmWheelIcons(wheelLabels);
    if (!holdReels) paint(ctx, wheelLabels, angle, { winner: completed ? next.winner : isOpen ? (last?.winner ?? -1) : -1, shade: completed });
    showResult(next.status === 'completed' ? (next.winner < 0 ? 'It’s a tie' : next.config.entries[next.winner]) :
      next.status === 'abandoned' ? 'This spin was stopped' :
        last ? next.config.entries[last.winner] : 'Ready to spin');
    const result = get('result');
    result.toggleAttribute('data-long-result', result.textContent.length > 18);
    syncHub();
    verification = 'pending';
    get('code-status').textContent = '';
    get('report-status').textContent = '';
    get('verification').textContent = '';
    get('verification-warning').textContent = '';
    if (next.status !== 'open') {
      try { if (!example) localStorage.removeItem(key(next.id)); } catch {}
      get('verification').textContent = 'Checking the result…';
      const report = (message, state) => {
        if (session !== next) return;
        get('verification').textContent = message;
        verification = state;
        if (state !== 'matched') get('verification-warning').textContent = message;
      };
      void verifySpin(next).then(verified => {
        report(verified ? 'The rounds and score match the draw code.' : 'This result does not match the draw code.', verified ? 'matched' : 'mismatch');
      }).catch(() => {
        report('Spin couldn’t check this result.', 'unavailable');
      });
    }
  }

  async function request(id = '', body) {
    const headers = { 'X-Spin-History': historyFormat };
    const response = await fetch('/api/spin' + (id ? '?id=' + encodeURIComponent(id) : ''), body ? {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    } : { headers });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Spin did not answer.');
    result.session = decodeSpinHistory(result.session);
    return result;
  }

  async function perform(action) {
    if (playing) return;
    playing = true;
    showError('');
    show.clear();
    panel.removeAttribute('data-celebrate');
    get('share').disabled = true;
    syncHub();
    presetBar.inert = true;
    if (get('edit-copy')) get('edit-copy').inert = true;
    const pauseButton = automatic ? get('auto') : null;
    const draftBusy = !session;
    if (draftBusy) {
      setup.inert = true;
      bestOf.disabled = true;
    }
    const buttons = ['spin-now', 'draw', 'spin-again', 'stage-replay', 'auto', 'abandon', 'refresh', 'replay-last', 'replay-series', 'lock-wheel', 'clear-wheel', 'reset-wheel', 'undo-wheel']
      .map(get).filter(button => !button.disabled && button !== pauseButton);
    get('finish').disabled = true;
    for (const button of buttons) button.disabled = true;
    try { await action(); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'The action could not finish.';
      if (get('share-dialog').open) sharing.error(message);
      else showError(message);
      if (panel.dataset.state === 'pending') {
        if (session) render(session, true);
        else {
          delete panel.dataset.state;
          direction = 1;
          updatePreview(wheelLabels);
        }
      }
    }
    finally {
      playing = false;
      power = 0;
      presetBar.inert = false;
      if (get('edit-copy')) get('edit-copy').inert = false;
      get('finish').disabled = !session?.rounds.length;
      if (draftBusy) {
        setup.inert = false;
        bestOf.disabled = Boolean(session) || Boolean(currentId || example);
      }
      for (const button of buttons) button.disabled = false;
      get('share').disabled = !session && Boolean(currentId || example || get('spin-now').disabled);
      syncHub();
    }
  }

  function armSound() {
    openingAudio = undefined;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!sound || !Audio) return;
    try {
      if (audio?.state === 'closed') {
        audio = undefined;
        mix = undefined;
      }
      audio ??= new Audio();
      if (!mix) {
        mix = audio.createGain();
        mix.connect(audio.destination);
      }
      mix.gain.value = 1;
      if (audio.state !== 'running') {
        // Start on the gesture, but never leave pads or export waiting indefinitely.
        let timer;
        openingAudio = Promise.race([
          audio.resume().catch(() => {}),
          new Promise(resolve => { timer = setTimeout(resolve, 1000); }),
        ]).finally(() => clearTimeout(timer));
        return openingAudio;
      }
    } catch {}
  }

  function launchSound(duration, strength) {
    if (!sound || !audio) return;
    if (audio.state === 'running') return spinLaunch(audio, mix, duration, strength);
    // WebKit can still be opening its device on the first pull or replay.
    // Never delay a draw or play an old cue after a muted or interrupted turn.
    const pending = openingAudio;
    const start = performance.now();
    pending?.then(() => {
      const elapsed = performance.now() - start;
      if (sound && pending === openingAudio && audio?.state === 'running' && elapsed < 250)
        spinLaunch(audio, mix, duration - elapsed, strength);
    });
  }

  let restoreSoundLabel;
  function showSoundFailure() {
    get('sound-status').textContent = audioUnavailable;
    restoreSoundLabel?.();
    const label = get('result-label');
    const previous = label.textContent;
    const warning = 'Audio didn’t start';
    label.textContent = warning;
    const timer = setTimeout(() => restoreSoundLabel?.(), 4000);
    restoreSoundLabel = () => {
      clearTimeout(timer);
      if (label.textContent === warning) label.textContent = previous;
      restoreSoundLabel = undefined;
    };
  }

  function soundButton() {
    restoreSoundLabel?.();
    openingAudio = undefined;
    get('test-sound').disabled = !sound;
    if (sound) get('sound-status').textContent = 'Play the win chime without starting a draw.';
    else get('sound-status').textContent = 'Sound is off. Tap the speaker to turn it on.';
    deck.mute(!sound);
    get('mute').setAttribute('aria-pressed', String(sound));
    get('loud').toggleAttribute('hidden', !sound);
    get('quiet').toggleAttribute('hidden', sound);
    if (!sound && mix) mix.gain.value = 0;
    get('sound').setAttribute('aria-pressed', String(sound));
    get('sound-label').textContent = sound ? 'Sound on' : 'Sound off';
    get('sound-on').toggleAttribute('hidden', !sound);
    get('sound-off').toggleAttribute('hidden', sound);
  }
  const deck=mountDeck(root,async()=>{
    await armSound();
    return {audio,mix};
  }, () => audio?.state === 'running');
  soundButton();
  const audioUnavailable = 'Audio didn’t start. Try again or open Spin in your browser.';
  get('test-sound').onclick = async () => {
    const status = get('sound-status');
    status.textContent = 'Starting sound…';
    await armSound();
    if (!sound) return;
    if (audio?.state !== 'running') {
      status.textContent = audioUnavailable;
      return;
    }
    await deck.previewWin(chime, status);
  };
  const tick = strength => { if (sound && audio?.state === 'running') spinClick(audio, mix, strength); };
  const celebrate = () => {
    panel.setAttribute('data-celebrate', '');
    show.burst(slots);
    deck.landed(session?.config.entries[session.winner] ?? "");
    if(sound)deck.celebrate(chime);
  };
  function chime() {
    if (!sound || !audio) return;
    if (audio.state === 'running') return spinChime(audio, mix);
    // Instant results can beat the first audio resume when motion is reduced.
    // Keep the result instant. Muting or starting another turn cancels the cue.
    const pending = openingAudio;
    pending?.then(() => {
      if (sound && pending === openingAudio && audio?.state === 'running' && !document.hidden)
        spinChime(audio, mix);
    });
  }

  mountOrder(root, () => session?.config.entries ?? localEntries(), reduced, armSound, tick, chime);

  function animate(next, last, spinDirection = 1, outgoing) {
    const choices = next.config.entries;
    const target = winnerAngle(last.winner, choices.length);
    if (reduced.matches) {
      angle = target;
      paint(ctx, choices, angle, { winner: last.winner });
      return Promise.resolve();
    }
    const start = angle;
    const boost = Math.round(power * 4);
    const distance = spinDistance(start, target, spinDirection) + spinDirection * boost * turn;
    const duration = automatic || next.config.bestOf !== 1 ? spinDuration : 2480 + boost * 160;
    launchSound(duration, power);
    const ticker = [get('passing'), get('arena-passing')];
    const at = performance.now();
    let previousChoice = -1;
    let lastChange = -Infinity;
    let lastTooth = spinDetent(start, choices.length);
    let lastClick = at - 80;
    let lastKnock = at - 90;
    panel.dataset.state = 'spinning';
    const from = outgoing ? -1 : reelWinner;
    let stopped = 0;
    get('result-label').textContent = last.tieBreak ? 'Tie-break spin' : slots ? 'Reels spinning' : 'Wheel spinning';
    showResult(slots ? 'Watch the centre row…' : 'Round and round…');
    return new Promise(resolve => {
      let frameId;
      animating = next;
      const timeout = setTimeout(() => {
        automatic = false;
        settle();
      }, duration + 500);
      function settle() {
        animating = undefined;
        clearTimeout(timeout);
        cancelAnimationFrame(frameId);
        panel.removeAttribute('data-tracking');
        angle = target;
        resolve();
      }
      function frame(now) {
        const fraction = reduced.matches ? 1 : Math.max(0, Math.min((now - at) / duration, 1));
        const rotation = spinAngleAt(start, distance, fraction);
        const choice = ((Math.round(-rotation / turn * choices.length) % choices.length) + choices.length) % choices.length;
        if (!slots && previousChoice !== choice && (now - lastChange >= 96 || fraction > .8)) {
          for (const display of ticker) display.textContent = choices[choice];
          panel.toggleAttribute('data-tracking', true);
          lastChange = now;
          previousChoice = choice;
        }
        const tooth = spinDetent(rotation, choices.length);
        if (tooth !== lastTooth) {
          lastTooth = tooth;
          lastKnock = now;
          if (now - lastClick >= 43) {
            tick(.54 + .46 * fraction);
            lastClick = now;
          }
        }
        const bend = -spinDirection * .23 * Math.max(0, 1 - (now - lastKnock) / 76);
        if (slots) {
          while (stopped < 3 && fraction >= reelStops[stopped]) {
            if (sound && audio?.state === 'running' && !reduced.matches) reelStop(audio, mix, stopped);
            stopped++;
          }
          paint(ctx, choices, rotation, {motion:{from,target:last.winner,progress:fraction,boost,pull:power,outgoing}});
        } else {
          show.rush(rotation, fraction, power);
          paint(ctx, choices, rotation, { bend, moving: fraction < 1 });
        }
        if (fraction < 1) frameId = requestAnimationFrame(frame);
        else {
          settle();
          paint(ctx, choices, angle, { winner: last.winner });
        }
      }
      frameId = requestAnimationFrame(frame);
    });
  }

  async function startDraw(config, spinImmediately) {
    if (spinImmediately) {
      panel.dataset.state = 'pending';
      get('result-label').textContent = 'Starting a draw';
      showResult('Locking the choices…');
    }
    const created = await request('', config);
    owner = created.owner;
    try { localStorage.setItem(key(created.session.id), owner); } catch {}
    const hasPreviousDraw = Boolean(session);
    example = '';
    history[hasPreviousDraw ? 'pushState' : 'replaceState'](null, '', shareUrl(created.session.id));
    // Do not flash the idle lineup between a match (or a previous pick)
    // and the first frame of the server-backed draw.
    const outgoing = arcade() && (matched(game) || (sparkMode && spinImmediately)) ? game.row : undefined;
    spark.reset();
    render(created.session, spinImmediately, slots && spinImmediately);
    if (spinImmediately) await drawOne(outgoing);
    if (spinImmediately) focusAction(session.status === 'open' ? 'draw' : 'spin-again');
    else {
      openShare();
      get('copy-link').focus();
    }
  }

  function describeGame(){
    if(!arcade()){
      get('result-label').textContent='Ready to spin';
      showResult(readyHint());
      return;
    }
    if(sparkMode){
      get('result-label').textContent='Triple spark · Best '+spark.best+' / 300';
      showResult('Catch three bolts ⚡');
      return;
    }
    const {row,pulls,hold}=game;
    const target=emblems[hold];
    const pair=row.filter(v=>v===hold).length===2;
    get('result-label').textContent=!pulls?'Match 3 · Unlock the pick':matched(game)?'Three '+target+'s!':row.map(i=>emblems[i]).join(' · ');
    showResult(!pulls?'Match three to reveal your pick':matched(game)?'Decision unlocked!':pulls===2?'Nudge to '+target:pair?'Pair held! Pull again':'Choose a hold, then pull');
    reels.forEach((button,i)=>{
      const locked=held(game,i);
      button.textContent=(locked?'✓ ':pulls===2?'↑ ':'Hold ')+emblems[row[i]];
      button.setAttribute('aria-pressed',String(locked));
      button.setAttribute('aria-label','Reel '+(i+1)+', '+emblems[row[i]]+(locked?', held':pulls===2?', nudge one step':', hold this symbol'));
      button.disabled=locked;
    });
  }
  function changeMode(skip,skill=false){
    if(playing || (quick===skip && sparkMode===skill))return;
    spark.reset();
    game=initialMatch();
    sparkMode=skill;
    quick=skip;
    const url=new URL(location.href);
    styleLinks(url);
    history.replaceState(null,'',url);
    restorePackLinks();
    if(!get('spin-now').disabled)describeGame();
    paint(ctx,wheelLabels,angle);
    syncHub();
  }
  get('game-play').onclick=()=>changeMode(false);
  get('game-spark').onclick=()=>changeMode(false,true);
  get('game-skip').onclick=()=>changeMode(true);
  reels.forEach((button,i)=>button.onclick=()=>{
    if(!arcade()||playing||!game.pulls)return;
    armSound();
    if(game.pulls===2)void perform(()=>playMatch(draftConfig(),i));
    else{
      game={...game,hold:game.row[i]};
      tick(1);
      describeGame();
      paint(ctx,wheelLabels,angle);
      focusAction('spin-now');
    }
  });
  async function playMatch(config,column=-1){
    const previous=game;
    const next=nextMatch(previous,undefined,column);
    const duration=next.steps?180:1450+power*280;
    const start=performance.now();
    if (!next.steps) launchSound(duration, power);
    get('result-label').textContent=next.steps?'Nudge':'Pull '+next.pulls+' of 2';
    showResult(next.steps?'One step…':'Watch the centre row');
    let stopped=0;
    await new Promise(resolve=>{
      function frame(now){
        const progress=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/duration));
        paintSlots(ctx,wheelLabels,{game:next,previous,motion:{progress,pull:power}});
        while(stopped<3 && progress>=reelStops[stopped]){
          if(!held(previous,stopped)&&sound&&audio?.state==='running'&&(!next.steps||previous.row[stopped]!==next.row[stopped]))reelStop(audio,mix,stopped);
          stopped++;
        }
        if(progress===1)resolve();else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    game=next;
    describeGame();
    paint(ctx,wheelLabels,angle);
    if(!matched(game)){focusAction('spin-now');return;}
    if(sound&&audio?.state==='running')playPad(audio,mix,4);
    if(!reduced.matches)await new Promise(resolve=>setTimeout(resolve,760));
    await startDraw(config,true);
  }

  const wheelEditor = currentId || example ? null : mountSpinEditor(setup, get('spin-now'), updatePreview);
  const localEntries = wheelEditor?.active ?? (() => []);
  const draftConfig = () => validateSpinConfig({ question: question.value, entries: localEntries(), bestOf: Number(bestOf.value) });
  const ask=get('ask'), custom=ask.querySelector('input');
  function chooseQuestion(value) {
    if(!value.trim()) return custom.focus();
    ask.close();
    if(!session){
      question.value=value.trim();
      question.dispatchEvent(new Event('input',{bubbles:true}));
    }
    const config=session ? {...session.config,question:value.trim()} : draftConfig();
    if(!config)return;
    const url=new URL(templateLink(config));
    const path=root.dataset.spinPath+url.search+url.hash;
    if(session)location.assign(path);
    else history.replaceState(null,'',path);
  }
  for(const step of root.querySelectorAll('[data-step]')) step.onclick=()=>{
    const ideas=questionsFor(packId);
    const index=ideas.indexOf(question.value);
    const direction=Number(step.dataset.step);
    const start=index<0 && direction<0 ? 0 : index;
    chooseQuestion(ideas[(start+direction+ideas.length)%ideas.length]);
  };
  get('write-question').onsubmit=event=>{
    event.preventDefault();
    chooseQuestion(custom.value);
  };
  get('change-question').onclick=()=>{
    custom.value=session?.config.question??question.value;
    ask.querySelector('h2').textContent=session?'Remix these choices':'Change the question';
    const ideas=questionsFor(packId);
    const others=ideas.filter(text=>text!==custom.value);
    get('ideas').replaceChildren(...['Surprise me',...ideas].map((text,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=text;
      if(i)button.setAttribute('aria-pressed',String(text===custom.value));
      button.onclick=()=>chooseQuestion(i?text:others[Math.floor(Math.random()*others.length)]);
      return button;
    }));
    ask.showModal();
    ask.scrollTop=0;
  };
  let copyAttempt = 0;
  function openShare(manualCopy = false) {
    copyAttempt++;
    get('fast-copy').querySelector('span').textContent = 'Copy link';
    const config = session?.config ?? draftConfig();
    if (!config) {
      showError(`Add a question and 2–${spinChoiceLimit} distinct choices to share this wheel.`);
      return;
    }
    sharing.open({
      manualCopy, session, link: session ? shareUrl(session.id) : templateLink(config),
      question: config.question, entries: config.entries, isDraft: !session,
      challenge: session && challenge?.id===session.id ? {...challenge,link:templateLink(config)} : null,
    });
  }
  function currentLink() {
    if (session) return shareUrl(session.id);
    const config = draftConfig();
    return config && templateLink(config);
  }
  get('fast-copy').onclick = async () => {
    const button = get('fast-copy');
    const text = button.querySelector('span');
    const link = currentLink();
    if (!link) return;
    const attempt = ++copyAttempt;
    text.textContent = 'Copy link';
    const current = () => attempt === copyAttempt && !button.disabled && link === currentLink();
    try {
      await navigator.clipboard.writeText(link);
      if (!current()) return;
      text.textContent = 'Copied!';
      setTimeout(() => { if (attempt === copyAttempt) text.textContent = 'Copy link'; }, 1400);
    } catch {
      if (current() && !document.querySelector('dialog[open]')) openShare(true);
    }
  };
  get('share').addEventListener('click', () => openShare());
  get('wheel-options').addEventListener('click', event => {
    const expanded = get('play').toggleAttribute('data-options-open');
    event.currentTarget.setAttribute('aria-expanded', String(expanded));
    get("extra").hidden = !expanded;
    if (!expanded && panel.getBoundingClientRect().top < 0) {
      panel.scrollIntoView({block:'start',behavior:'instant'});
    }
  });
  setup.addEventListener('submit', event => {
    event.preventDefault();
    armSound();
    void perform(async () => {
      const config = draftConfig();
      if (!config) throw new Error(`Use a question, 2–${spinChoiceLimit} distinct choices, and choose a spin mode.`);
      if(arcade() && sparkMode && event.submitter===get('spin-now')){
        const finish=spark.tap();
        if(!finish){focusAction('spin-now');return;}
        if(!reduced.matches)await new Promise(resolve=>setTimeout(resolve,1000));
        game={...initialMatch(),row:finish.row};
        spark.reset();
        await startDraw(config,true);
        if(session){
          challenge={id:session.id,score:finish.score};
          if(session.status==='completed')get('result-label').textContent='Triple spark · '+finish.score+' / 300';
        }
      } else if(arcade() && event.submitter===get('spin-now') && !matched(game)) await playMatch(config);
      else await startDraw(config, event.submitter === get('spin-now'));
    });
  });
  get('spin-again').addEventListener('click', () => {
    if(slots && !quick){
      const url=new URL(templateLink(session.config));
      location.assign(root.dataset.spinPath+url.search+url.hash);
      return;
    }
    armSound();
    void perform(() => startDraw(session.config, true));
  });
  hub.addEventListener('click', activateWheel);
  let gesture;
  let suppressPointerClick = false;
  const bearingAt = (event, rect) => Math.atan2(event.clientY - rect.y - rect.height / 2, event.clientX - rect.x - rect.width / 2);
  wheelTap.addEventListener('pointerdown', event => {
    if (event.isPrimary) suppressPointerClick = false;
    const control = spinControl();
    if (event.target === hub || !event.isPrimary || event.button !== 0 || !control || control.disabled || control === get('stage-replay') || reduced.matches) return;
    const rect = wheelTap.getBoundingClientRect();
    gesture = { gestureStart: event.timeStamp, id: event.pointerId, x: event.clientX, y: event.clientY, angle, delta: 0, bearing: bearingAt(event, rect), rect, moved: false };
    wheelTap.setPointerCapture(event.pointerId);
  });
  wheelTap.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 12) return;
    gesture.moved = true;
    if (slots) {
      gesture.delta = Math.min(1, Math.max(0, dy / (gesture.rect.height * .375)));
      paint(ctx,wheelLabels,angle,{winner:reelWinner,pull:gesture.delta});
      return;
    }
    const bearing = bearingAt(event, gesture.rect);
    const shift = bearing - gesture.bearing;
    gesture.bearing = bearing;
    gesture.delta += Math.atan2(Math.sin(shift), Math.cos(shift));
    angle = (gesture.angle + gesture.delta) % turn;
    show.charge(gesture.delta);
    paint(ctx, wheelLabels, angle);
  });
  wheelTap.addEventListener('pointercancel', cancelFlick);
  wheelTap.addEventListener('lostpointercapture', cancelFlick);
  function cancelFlick(event) {
    if (gesture?.id !== event.pointerId) return;
    show.clear();
    angle = gesture.angle;
    gesture = undefined;
    paint(ctx, wheelLabels, angle, {winner:reelWinner});
  }
  wheelTap.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    const { gestureStart, moved, delta, angle: start } = gesture;
    gesture = undefined;
    if (!moved) return;
    show.clear();
    suppressPointerClick = true;
    if (slots) {
      if (delta < .25) {
        paint(ctx,wheelLabels,angle,{winner:reelWinner});
        return;
      }
      power = delta;
      armSound();
      activateWheel();
      return;
    }
    if (Math.abs(delta) < .13) {
      angle = start;
      paint(ctx, wheelLabels, angle);
      return;
    }
    power = Math.min(1, Math.abs(delta) / Math.PI + Math.abs(delta) * 75 / Math.max(35, event.timeStamp - gestureStart));
    direction = delta < 0 ? -1 : 1;
    activateWheel();
  });
  wheelTap.addEventListener('click', event => {
    if (event.target === hub) return;
    if (suppressPointerClick) {
      suppressPointerClick = false;
      return;
    }
    activateWheel();
  });
  window.addEventListener('popstate', () => location.reload());

  async function drawOne(outgoing) {
    const previous = session;
    const spinDirection = direction;
    direction = 1;
    panel.dataset.state = 'pending';
    get('result-label').textContent = previous.tieBreak ? 'Tie-break spin' : 'Starting the spin';
    showResult('Picking a winner…');
    const { session: next } = await request(previous.id, { owner, revision: previous.revision, action: 'spin' });
    if (next.status === 'open' && next.revision === previous.revision) throw new Error('The round did not advance. Refresh the result before trying again.');
    const advanced = next.rounds.length > previous.rounds.length;
    if (advanced) await animate(next, next.rounds.at(-1), spinDirection, outgoing);
    render(next);
    if (advanced && next.status === 'completed') celebrate();
  }

  get('draw').addEventListener('click', () => {
    armSound();
    void perform(async () => {
      await drawOne();
      focusAction(session.status === 'open' ? 'draw' : 'spin-again');
    });
  });
  get('auto').addEventListener('click', () => {
    if (automatic) {
      automatic = false;
      get('auto').textContent = 'Pausing…';
      get('auto').disabled = true;
      return;
    }
    if (playing) return;
    armSound();
    automatic = true;
    get('auto').textContent = 'Pause series';
    void perform(async () => {
      try {
        while (automatic && session.status === 'open') await drawOne();
      } finally {
        automatic = false;
        get('auto').textContent = 'Run series';
        get('auto').disabled = false;
        if (session.status !== 'open') focusAction('spin-again');
      }
    });
  });
  get('finish').addEventListener('click', () => void perform(async () => {
    const next = (await request(session.id, { owner, revision: session.revision, action: 'finish' })).session;
    render(next);
    if (next.status === 'open') throw new Error('The tally changed. Review it and finish the session again.');
    if (next.winner >= 0) celebrate();
    else chime();
    focusAction('share');
  }));
  get('abandon').addEventListener('click', () => {
    if (!confirm('Abandon this session? The seed will be revealed and this wheel cannot spin again.')) return;
    void perform(async () => render((await request(session.id, { owner, revision: session.revision, action: 'abandon' })).session));
  });
  get('refresh').addEventListener('click', () => void perform(async () => render((await request(session.id)).session)));
  get('mute').addEventListener('click', () => get('sound').click());
  get('sound').addEventListener('click', () => {
    sound = !sound;
    try { localStorage.setItem('composer-spin-sound', sound ? 'on' : 'off'); } catch {}
    soundButton();
    if (sound) {
      const ready = armSound();
      const confirm = () => {
        if (!sound || (ready && ready !== openingAudio)) return;
        if (audio?.state === 'running') chime();
        else showSoundFailure();
      };
      if (ready) void ready.then(confirm);
      else confirm();
    }
  });
  const editor = get('wheel-editor');
  const editButton = get('edit-choices');
  // The keyboard can shrink both the dialog and its separately scrolling list.
  const choicesList = get('choices-list');
  function revealEditorField() {
    const field = document.activeElement;
    if (!editor.open || !editor.contains(field) || !field.matches('input, textarea')) return;
    const rect = field.getBoundingClientRect();
    const list = choicesList.contains(field) ? choicesList.getBoundingClientRect() : null;
    const viewport = window.visualViewport;
    const top = Math.max(editor.querySelector('.editor-bar').getBoundingClientRect().bottom, list?.top ?? 0);
    const bottom = Math.min(viewport ? viewport.offsetTop + viewport.height : innerHeight, list?.bottom ?? innerHeight);
    if (rect.top < top || rect.bottom > bottom) {
      field.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    }
  }
  editor.addEventListener('focusin', () => requestAnimationFrame(revealEditorField));
  window.visualViewport?.addEventListener('resize', revealEditorField);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(revealEditorField).observe(choicesList);
  function openEditor() {
    editor.showModal();
    editor.scrollTop = 0;
    editButton?.setAttribute('aria-expanded', 'true');
  }
  editButton?.addEventListener('click', openEditor);
  get('editor-done').addEventListener('click', () => {
    if (setup.elements.entry.value.trim()) {
      get('add-choice').click();
      if (setup.elements.entry.value.trim()) return;
    }
    editor.close();
    if (matchMedia('(max-width: 760px)').matches) {
      const stage = get('home-stage');
      const rect = stage.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight) stage.scrollIntoView({ block: 'start' });
    }
  });
  editor.addEventListener('close', () => {
    editButton?.setAttribute('aria-expanded', 'false');
    if (document.activeElement === document.body && !session) editButton?.focus({ preventScroll: true });
  });
  editor.addEventListener('click', event => {
    if (event.target !== editor) return;
    const box = editor.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) editor.close();
  });
  get('new-wheel').addEventListener('click', () => {
    if (session || currentId || example) {
      location.assign(displayUrl(new URL(root.dataset.spinPath + '?preset=custom#edit=1',location.origin),slots));
      return;
    }
    openEditor();
    question.focus();
    question.select();
  });

  if (!session && !currentId && !example && new URLSearchParams(location.hash.slice(1)).get('edit') === '1') {
    openEditor();
  }

  function openPreset(id, prompt) {
    if ((!session && !currentId && !example) || !Object.hasOwn(spinPresetById, id)) return;
    const url = new URL(root.dataset.spinPath, location.origin);
    const variant=variantFor(id,prompt);
    if (id !== spinDefaultPreset || variant) url.searchParams.set('preset', id);
    if(variant)url.searchParams.set('variant',variant);
    styleLinks(url);
    location.assign(displayUrl(url, slots));
  }
  presetBar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) openPreset(button.hasAttribute('data-quick-chains') ? spinDefaultPreset : button.dataset.quickPreset);
  });
  root.addEventListener('wheelpreset', ({ detail }) => openPreset(detail.id, detail.question));
  get('clear-wheel').addEventListener('click', () => openPreset('custom'));
  get('reset-wheel').addEventListener('click', () => openPreset(spinDefaultPreset));
  function showReplayStage() {
    const stage = get('home-stage').getBoundingClientRect();
    const result = get('result').getBoundingClientRect();
    const top = Math.min(stage.top, result.top);
    const bottom = Math.max(stage.bottom, result.bottom);
    if (top < 0 || bottom > innerHeight) {
      window.scrollBy({ top: (top + bottom - innerHeight) / 2, behavior: 'instant' });
    }
  }
  function replayLast() {
    showReplayStage();
    armSound();
    void perform(async () => {
      const next = session;
      const last = next.rounds.at(-1);
      await animate(next, last);
      if (last.winner !== next.winner) {
        get('result-label').textContent = 'Last recorded spin';
        showResult(next.config.entries[last.winner]);
        await new Promise(resolve => setTimeout(resolve, 650));
      }
      render(next);
      if (next.status === 'completed' && next.winner >= 0) celebrate();
    });
  }
  get('stage-replay').addEventListener('click', replayLast);
  get('replay-last').addEventListener('click', replayLast);
  get('replay-series').addEventListener('click', () => {
    showReplayStage();
    armSound();
    void perform(async () => {
      const next = session;
      angle = 0;
      for (const round of next.config.bestOf === openSpinMode ? next.rounds.slice(-3) : next.rounds) {
        await animate(next, round);
        showResult(`Round ${round.index + 1}: ${next.config.entries[round.winner]}`);
        await new Promise(resolve => setTimeout(resolve, reduced.matches ? 550 : 410));
      }
      render(next);
      if (next.status === 'completed' && next.winner >= 0) celebrate();
    });
  });
  if (example) {
    showResult('Opening example…');
    void perform(async () => render(await readSpinExample(example)));
  } else if (currentId) {
    showResult('Opening session…');
    try { owner = localStorage.getItem(key(currentId)) || ''; } catch {}
    void perform(async () => {
      try { render((await request(currentId)).session); }
      catch (error) {
        showResult('Session unavailable');
        get('start-over').hidden = false;
        throw error;
      }
    });
  }
}
