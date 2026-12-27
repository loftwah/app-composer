// A spring detent and an original result flourish. Audio starts from a user gesture.
function tone(context, destination, frequency, strength, seconds, delay = 0, type = 'triangle') {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  envelope.gain.setValueAtTime(.001, start);
  envelope.gain.exponentialRampToValueAtTime(strength, start + .003);
  envelope.gain.exponentialRampToValueAtTime(.001, start + seconds);
  oscillator.connect(envelope).connect(destination);
  oscillator.start(start);
  oscillator.stop(start + seconds + .01);
}

export function spinClick(context, destination = context.destination, strength = .75) {
  tone(context, destination, 430 + strength * 180, .105 * strength, .05);
  tone(context, destination, 1170 + strength * 330, .026 * strength, .026, .002, 'square');
}

export function spinChime(context, destination = context.destination) {
  tone(context, destination, 73.42, .18, .72, 0, 'sine');
  tone(context, destination, 146.83, .09, .45);
  tone(context, destination, 587.33, .10, .13);
  tone(context, destination, 739.99, .10, .14, .072);
  tone(context, destination, 880, .11, .18, .144);
  tone(context, destination, 1174.66, .10, .30, .228);
  tone(context, destination, 293.66, .07, .27, .228);
}

function drum(context, destination, delay, snare) {
  const start = context.currentTime + delay;
  const envelope = context.createGain();
  const source = snare ? context.createBufferSource() : context.createOscillator();
  if (snare) {
    const length = Math.floor(context.sampleRate * .14);
    const noise = context.createBuffer(1, length, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2350;
    source.connect(filter).connect(envelope);
    tone(context, destination, 196, .065, .12, delay);
  } else {
    source.frequency.setValueAtTime(158, start);
    source.frequency.exponentialRampToValueAtTime(49, start + .085);
    source.connect(envelope);
  }
  envelope.gain.setValueAtTime(.001, start);
  envelope.gain.exponentialRampToValueAtTime(snare ? .13 : .19, start + .004);
  envelope.gain.exponentialRampToValueAtTime(.001, start + (snare ? .14 : .27));
  envelope.connect(destination);
  source.start(start);
  source.stop(start + .28);
}

export function spinLaunch(context, destination, duration, power) {
  const step = .1075;
  const notes = [146.83, 220, 293.66, 369.99, 440, 587.33, 739.99, 880];
  for (let i = 0; i * step < duration / 1000 - .32; i++) {
    const delay = step * i;
    if ([0, 6, 10].includes(i % 16)) drum(context, destination, delay, false);
    if (i % 8 === 4) drum(context, destination, delay, true);
    if (i % 2 === 0 || i > 12) {
      tone(context, destination, notes[i % 8] * (i < 8 ? .5 : 1), .042, .18, delay);
    }
  }
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.setValueAtTime(155, start);
  oscillator.frequency.exponentialRampToValueAtTime(46, start + .11);
  oscillator.frequency.exponentialRampToValueAtTime(310 + power * 220, start + .72);
  gain.gain.setValueAtTime(.001, start);
  gain.gain.exponentialRampToValueAtTime(.17, start + .012);
  gain.gain.exponentialRampToValueAtTime(.045, start + .2);
  gain.gain.exponentialRampToValueAtTime(.001, start + .76);
  oscillator.connect(gain).connect(destination);
  oscillator.start();
  oscillator.stop(start + .8);
}

export function reelStop(context, destination, column) {
  tone(context, destination, 91 + column * 12, .25, .105, 0, 'sine');
  tone(context, destination, 170, .09, .036, .015, 'square');
  const pitch = [440, 554.37, 659.25][column];
  tone(context, destination, pitch, .10, .32, .025);
  tone(context, destination, pitch * 2, .035, .18, .027, 'sine');
}

const riffs = [
 [523,659,784,1047,1319], [880,659,440,220], [330,494,659,988,1319,1976],
 [392,370,349,294], [784,1175,1568,1175,1568], [110,165,220,330,440],
 [523,0,523,784,0,1047], [196,196,0,294,392,494,587]
];
export function playPad(context,bus,id){
  const step=[.06,.08,.045,.17,.09,.08,.11,.1][id];
  if(id===5||id===7) for(let i=0;i<4;i++) drum(context,bus,i*step*2,i%2===1);
  riffs[id].forEach((hz,i)=>{
    if(hz) tone(context,bus,hz,id<2?.038:.095,step*2.5,step*i,id<2?'square':id===4?'sine':'triangle');
  });
}
