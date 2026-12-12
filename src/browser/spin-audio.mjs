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
  tone(context, destination, 587.33, .10, .13);
  tone(context, destination, 739.99, .10, .14, .072);
  tone(context, destination, 880, .11, .18, .144);
  tone(context, destination, 1174.66, .10, .30, .228);
  tone(context, destination, 293.66, .07, .27, .228);
}

export function spinLaunch(context, power) {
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
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(start + .8);
}
