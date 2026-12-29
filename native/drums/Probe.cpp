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
}
