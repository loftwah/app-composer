#include "Engine.cpp"
#include <iostream>
void require(bool ok) {
  if (!ok)
    throw std::runtime_error("audio assertion failed");
}
int main(int argc, char **argv) {
  if (argc != 2) {
    std::cerr << "Pass a short WAV fixture" << std::endl;
    return 2;
  }
  ScopedJuceInitialiser_GUI init;
  Engine e;
  for (int rate : {44100, 48000})
    for (int block : {64, 128, 256}) {
      e.setRateAndBufferSizeDetails(rate, block);
      e.prepareToPlay(rate, block);
      AudioBuffer<float> data(2, block);
      MidiBuffer midi;
      midi.ensureSize(100);
      auto before = clock();
      int events = 0;
      double peak = 0;
      int worst = 0;
      for (int pad = 0; pad < 16; pad++) {
        e.reset();
        int at = block - 7;
        int first = -1;
        for (int k = 0; k < rate * 4; k += block) {
          if (!k)
            midi.addEvent(
                MidiMessage::noteOn(10, notes[pad], (uint8)(85 + pad)), at);
          e.processBlock(data, midi);
          for (int n = 0; n < block; n++) {
            auto v = std::abs(data.getSample(0, n));
            require(std::isfinite(v) && v < 1);
            if (v > 0 && first < 0)
              first = k + n;
            peak = std::max(peak, double(v));
          }
        }
        if (first >= at)
          events++;
        worst = std::max(worst, first - at);
        require(data.getMagnitude(0, block) == 0);
      }
      std::cout << rate << " " << block << " hits " << events
                << " onset including sample lead " << worst << " peak " << peak
                << " cpu% " << 100. * (clock() - before) / CLOCKS_PER_SEC / 64
                << std::endl;
      require(events == 16 && worst <= 1);
    }
  require(e.enableAllBuses());
  e.split->setValueNotifyingHost(1);
  AudioBuffer<float> channels(34, 256);
  MidiBuffer midi;
  for (int i = 0; i < 16; i++) {
    e.reset();
    midi.addEvent(MidiMessage::noteOn(10, notes[i], (uint8)100), 0);
    e.processBlock(channels, midi);
    for (int c = 0; c < 34; c++)
      require((channels.getMagnitude(c, 0, 256) > 0) == (c / 2 == i + 1));
  }
  std::cout << "All 16 separate pairs passed" << std::endl;
  auto f = File::getCurrentWorkingDirectory().getChildFile(argv[1]);
  require(e.load(1, f));
  MemoryBlock state;
  e.getStateInformation(state);
  auto expected = *e.custom[1].load();
  Engine other;
  other.setStateInformation(state.getData(), int(state.getSize()));
  require(other.custom[1].load() && *other.custom[1].load() == expected);
  other.setStateInformation(state.getData(), int(state.getSize()) - 3);
  require(other.damaged && *other.custom[1].load() == expected);
  require(!other.load(1, f.getChildFile("missing.wav")));
  require(other.load(1, f) && !other.damaged);
  std::cout
      << "Embedded WAV recall, damaged state, missing path and reload passed"
      << std::endl;
  TemporaryFile kit(".loftkit");
  e.pattern[4] = 0x8001;
  e.useDusty->setValueNotifyingHost(1);
  require(e.transfer(kit.getFile(), true));
  require(other.transfer(kit.getFile(), false));
  require(other.pattern[4] == 0x8001 && other.useDusty->get() &&
          *other.custom[1].load() == expected);
  other.pattern[4] = 2;
  require(kit.getFile().appendText("bad"));
  require(!other.transfer(kit.getFile(), false));
  require(other.pattern[4] == 2 && *other.custom[1].load() == expected);
  MemoryOutputStream old;
  old.writeInt(1);
  old.writeInt(e.getParameters().size() - 1);
  for (int i = 0; i < e.getParameters().size() - 1; i++)
    old.writeFloat(0);
  for (int i = 0; i < 16; i++)
    old.writeInt(1);
  other.setStateInformation(old.getData(), int(old.getDataSize()));
  require(!other.damaged && !other.useDusty->get() && !other.custom[1].load() &&
          other.pattern[4] == 1);
  std::cout << "Kit transfer, preserved failed import and v1 migration passed"
            << std::endl;
  struct Clock : AudioPlayHead {
    PositionInfo p;
    Optional<PositionInfo> getPosition() const override { return p; }
  } play;
  Engine transport;
  transport.setPlayHead(&play);
  transport.setRateAndBufferSizeDetails(48000, 256);
  transport.prepareToPlay(48000, 256);
  transport.run->setValueNotifyingHost(1);
  play.p.setBpm(120.);
  AudioBuffer<float> audio(2, 256);
  auto render = [&](double beat, bool on = true) {
    play.p.setPpqPosition(beat);
    play.p.setIsPlaying(on);
    transport.processBlock(audio, midi);
    return audio.getMagnitude(0, 256);
  };
  auto kick = render(0.);
  require(kick > 0 && render(.07) == 0 && render(0.) == kick);
  require(render(.01, false) == 0 && render(0.) == kick);
  midi.addEvent(MidiMessage::noteOn(10, 36, (uint8)120), 0);
  transport.processBlockBypassed(audio, midi);
  require(midi.isEmpty() && audio.getMagnitude(0, 256) == 0 &&
          render(.01) == 0);
  for (auto &row : transport.pattern)
    row = 0;
  transport.pattern[0] = 2;
  transport.swing->setValueNotifyingHost(1);
  require(render(.25) == 0 && render(.375) > 0);
  std::cout << "Seek, loop, stop, restart, bypass and swing passed"
            << std::endl;
  transport.reset();
  transport.strike(3, .5f);
  transport.strike(2, .25f);
  for (const auto &v : transport.voices)
    require(v.pad != 3 || !v.level);
  transport.reset();
  transport.map->setValueNotifyingHost(1);
  transport.useDusty->setValueNotifyingHost(1);
  for (int i = 0; i < 16; i++) {
    transport.reset();
    midi.addEvent(MidiMessage::noteOn(1, 36 + i, (uint8)(70 + i)), 0);
    require(render(0, false) > 0);
    auto &voice = transport.voices[0];
    require(voice.pad == dusty[i] && voice.bank == 32 + dusty[i] &&
            std::abs(voice.level - (70 + i) / 127.f) < .00001f);
  }
  std::cout << "Hat choke and 16 MP note identities with velocities passed"
            << std::endl;
}
