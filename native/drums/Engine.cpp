// SPDX-License-Identifier: MIT
#include "BinaryData.h"
#include <juce_audio_utils/juce_audio_utils.h>
using namespace juce;
namespace {
constexpr int notes[] = {36, 38, 42, 46, 39, 37, 45, 50,
                         56, 70, 49, 51, 35, 75, 76, 81};
constexpr int dusty[] = {0, 12, 1, 5, 2, 11, 3, 4, 6, 7, 14, 10, 15, 9, 8, 13};
const char *names[] = {"Kick", "Snare",  "Closed hat", "Open hat",
                       "Clap", "Rim",    "Floor",      "Rack",
                       "Bell", "Shaker", "Crash",      "Ride",
                       "Sub",  "Stab",   "Zap",        "Sweep"};
struct Engine : AudioProcessor {
  using Sample = std::vector<float>;
  // A block pins the entire bank. Only callers outside the render callback
  // reclaim replaced samples, and only after observing a quiescent reader.
  std::atomic<int> readers{};
  std::atomic<const Sample *> custom[16]{};
  std::unique_ptr<Sample> owned[16];
  std::vector<std::unique_ptr<Sample>> retired;
  CriticalSection edit;
  std::atomic<bool> damaged{};
  void replace(int i, std::unique_ptr<Sample> next) {
    const ScopedLock guard(edit);
    custom[i].store(next.get());
    if (owned[i])
      retired.push_back(std::move(owned[i]));
    owned[i] = std::move(next);
    if (!readers.load())
      retired.clear();
  }
  bool load(int i, const File &file) {
    auto stream = file.createInputStream();
    if (!stream)
      return false;
    WavAudioFormat format;
    std::unique_ptr<AudioFormatReader> r(
        format.createReaderFor(stream.release(), true));
    if (!r || r->sampleRate < 8000 || r->sampleRate > 192000 ||
        r->numChannels < 1 || r->numChannels > 2 || r->lengthInSamples < 2 ||
        r->lengthInSamples > r->sampleRate * 5)
      return false;
    AudioBuffer<float> in(2, int(r->lengthInSamples));
    if (!r->read(&in, 0, in.getNumSamples(), 0, true, true))
      return false;
    auto a = std::make_unique<Sample>();
    double rate = r->sampleRate / 48000.;
    for (int n = 0; n < 240000 && n * rate < in.getNumSamples() - 1; n++) {
      double pos = n * rate;
      int k = int(pos);
      float v = 0;
      for (unsigned c = 0; c < r->numChannels; c++) {
        auto b = in.getReadPointer(c);
        v += float(b[k] + (pos - k) * (b[k + 1] - b[k]));
      }
      if (!std::isfinite(v))
        return false;
      a->push_back(jlimit(-1.f, 1.f, v / r->numChannels));
    }
    if (a->size() < 2)
      return false;
    replace(i, std::move(a));
    damaged = false;
    updateHostDisplay();
    return true;
  }
  struct Voice {
    int pad = 0, bank = 0;
    double pos = 0;
    float level = 0;
    const Sample *overrideSample = nullptr;
  };
  Voice voices[96]{};
  std::vector<float> wave[48];
  AudioParameterChoice *map, *kit;
  AudioParameterBool *split, *run, *useDusty;
  AudioParameterFloat *gain, *drive, *swing, *volume[16], *pan[16], *pitch[16],
      *trim[16], *end[16];
  std::atomic<unsigned> preview{}, pattern[16]{};
  double last = -1;
  static BusesProperties buses() {
    BusesProperties b;
    b.addBus(false, "Main", AudioChannelSet::stereo(), true);
    for (auto name : names)
      b.addBus(false, name, AudioChannelSet::stereo(), false);
    return b;
  }
  Engine() : AudioProcessor(buses()) {
    MemoryInputStream input(BinaryData::bank_raw, BinaryData::bank_rawSize,
                            false);
    for (auto &a : wave) {
      a.resize(input.readInt());
      input.read(a.data(), int(a.size() * 4));
    }
    addParameter(map = new AudioParameterChoice(
                     ParameterID("map", 1), "Notes",
                     StringArray{"Spin export", "Spin linear", "MP linear"},
                     0));
    addParameter(kit = new AudioParameterChoice(
                     ParameterID("kit", 1), "Sound",
                     StringArray{"Spare Change", "Milk Crate"}, 0));
    addParameter(split = new AudioParameterBool(ParameterID("split", 1),
                                                "Separate outputs", false));
    addParameter(run = new AudioParameterBool(ParameterID("run", 1),
                                              "Host sequencer", false));
    auto param = [&](String id, String title, float a, float b, float v) {
      auto p = new AudioParameterFloat(ParameterID(id, 1), title,
                                       NormalisableRange<float>(a, b), v);
      addParameter(p);
      return p;
    };
    gain = param("gain", "Master", 0, 1, .65f);
    drive = param("drive", "Drive", 0, 4, 0);
    swing = param("swing", "Swing", 0, .5, 0);
    for (int i = 0; i < 16; i++) {
      String id(i), name(names[i]);
      volume[i] = param("level" + id, name + " level", 0, 1.5, 1);
      pan[i] = param("pan" + id, name + " pan", -1, 1, 0);
      pitch[i] = param("pitch" + id, name + " semitones", -24, 24, 0);
      trim[i] = param("start" + id, name + " start", 0, .99, 0);
      end[i] = param("end" + id, name + " end", .01, 1, 1);
    }
    addParameter(useDusty = new AudioParameterBool(ParameterID("dusty", 2),
                                                   "Dusty 12 override", false));
    pattern[0] = 0x481;
    pattern[1] = 0x1010;
    pattern[2] = 0x5555;
  }
  bool isBusesLayoutSupported(const BusesLayout &l) const override {
    if (l.getMainOutputChannelSet() != AudioChannelSet::stereo())
      return false;
    for (auto &s : l.outputBuses)
      if (!s.isDisabled() && s != AudioChannelSet::stereo())
        return false;
    return true;
  }
  void reset() override {
    for (auto &v : voices)
      v.level = 0;
    last = -1;
  }
  void prepareToPlay(double, int) override { reset(); }
  void releaseResources() override { reset(); }
  void strike(int i, float velocity) {
    if (i == 2 || i == 3 || (useDusty->get() && i == 11))
      for (auto &v : voices)
        if (v.pad == 3 || (useDusty->get() && (v.pad == 2 || v.pad == 11)))
          v.level = 0;
    auto &v =
        *std::min_element(std::begin(voices), std::end(voices),
                          [](auto &a, auto &b) { return a.level < b.level; });
    int k = i + 16 * (useDusty->get() ? 2 : kit->getIndex());
    auto clip = custom[i].load();
    v = {i, k, trim[i]->get() * double(clip ? clip->size() : wave[k].size()),
         velocity, clip};
  }
  void processBlockBypassed(AudioBuffer<float> &out,
                            MidiBuffer &midi) override {
    reset();
    preview.exchange(0);
    out.clear();
    midi.clear();
  }
  void processBlock(AudioBuffer<float> &out, MidiBuffer &midi) override {
    ScopedNoDenormals guard;
    readers.fetch_add(1);
    for (auto &v : voices)
      if (v.level > 0 && v.overrideSample != custom[v.pad].load())
        v.level = 0;
    out.clear();
    auto ph = getPlayHead();
    auto pos = ph ? ph->getPosition() : Optional<AudioPlayHead::PositionInfo>{};
    double step = pos ? pos->getPpqPosition().orFallback(0.) * 4 : 0;
    double dt =
        (pos ? pos->getBpm().orFallback(120.) : 120.) / 15 / getSampleRate();
    bool playing =
        pos && pos->getIsPlaying() && pos->getPpqPosition().hasValue();
    if (last >= 0 && (!playing || std::abs(last - step) > .001))
      reset();
    last = playing ? step + out.getNumSamples() * dt : -1;
    float speed[16], left[16], right[16];
    int bus[16];
    unsigned grid[16];
    auto pads = preview.exchange(0);
    for (int i = 0; i < 16; i++) {
      if (pads & (1u << i))
        strike(i, 1);
      grid[i] = pattern[i].load();
      speed[i] = 48000 / getSampleRate() * std::exp2(pitch[i]->get() / 12);
      left[i] = volume[i]->get() * (1 - std::max(0.f, pan[i]->get()));
      right[i] = volume[i]->get() * (1 + std::min(0.f, pan[i]->get()));
      bus[i] = split->get() && getChannelCountOfBus(false, i + 1) == 2
                   ? getChannelIndexInProcessBlockBuffer(false, i + 1, 0)
                   : 0;
    }
    auto event = midi.cbegin();
    for (int n = 0; n < out.getNumSamples(); n++, step += dt) {
      while (event != midi.cend() && (*event).samplePosition <= n) {
        auto e = *event;
        ++event;
        if (e.numBytes != 3)
          continue;
        auto d = e.data;
        if ((d[0] & 240) == 176 && (d[1] == 120 || d[1] == 123)) {
          reset();
          continue;
        }
        if ((d[0] & 240) != 144 || !d[2])
          continue;
        for (int j = 0; j < 16; j++)
          if (d[1] == (map->getIndex() ? 36 + j : notes[j]))
            strike(map->getIndex() == 2 ? dusty[j] : j, d[2] / 127.f);
      }
      if (playing && run->get() && step >= 0) {
        int s = int(std::floor(step + dt * .5));
        double t = s + (s % 2 ? swing->get() : 0);
        if (step - dt * .5 < t && step + dt * .5 >= t)
          for (int i = 0; i < 16; i++)
            if (grid[i] & (1u << (s % 16)))
              strike(i, .8f);
      }
      for (auto &v : voices)
        if (v.level > 0) {
          int i = v.pad;
          const auto &a = v.overrideSample ? *v.overrideSample : wave[v.bank];
          auto j = size_t(v.pos);
          if (j + 1 >= a.size() * end[i]->get()) {
            v.level = 0;
            continue;
          }
          float x = (a[j] + float(v.pos - j) * (a[j + 1] - a[j])) * v.level;
          v.pos += speed[i];
          out.addSample(bus[i], n, x * left[i]);
          out.addSample(bus[i] + 1, n, x * right[i]);
        }
    }
    for (int c = 0; c < out.getNumChannels(); c++) {
      auto a = out.getWritePointer(c);
      for (int n = 0; n < out.getNumSamples(); n++)
        a[n] = std::tanh(a[n] * gain->get() * (1 + drive->get()));
    }
    midi.clear();
    readers.fetch_sub(1);
  }
  void getStateInformation(MemoryBlock &b) override {
    MemoryOutputStream s(b, false);
    const ScopedLock guard(edit);
    s.writeInt(2);
    s.writeInt(getParameters().size());
    for (auto p : getParameters())
      s.writeFloat(p->getValue());
    for (auto &row : pattern)
      s.writeInt(row.load());
    for (auto &a : owned) {
      s.writeInt(a ? int(a->size()) : 0);
      if (a)
        s.write(a->data(), a->size() * sizeof(float));
    }
  }
  void setStateInformation(const void *data, int bytes) override {
    damaged = !restoreState(data, bytes);
  }
  bool restoreState(const void *data, int bytes) {
    if (!data || bytes < 72)
      return false;
    MemoryInputStream s(data, bytes, false);
    const int version = s.readInt(), count = s.readInt();
    if ((version != 1 && version != 2) ||
        count != getParameters().size() - (version == 1 ? 1 : 0) ||
        bytes < 72 + count * 4)
      return false;
    std::vector<float> values(count);
    for (auto &v : values) {
      v = s.readFloat();
      if (!std::isfinite(v) || v < 0 || v > 1)
        return false;
    }
    unsigned rows[16];
    for (auto &row : rows) {
      row = unsigned(s.readInt());
      if (row > 65535)
        return false;
    }
    std::unique_ptr<Sample> clips[16];
    if (version == 2) {
      for (auto &a : clips) {
        if (s.getNumBytesRemaining() < 4)
          return false;
        auto size = s.readInt();
        if (size < 0 || size == 1 || size > 240000 ||
            size * 4 > s.getNumBytesRemaining())
          return false;
        if (size) {
          a = std::make_unique<Sample>(size);
          s.read(a->data(), size * 4);
          for (float v : *a)
            if (!std::isfinite(v) || std::abs(v) > 1)
              return false;
        }
      }
    }
    if (s.getNumBytesRemaining())
      return false;
    // Validate all fields before touching the current session.
    const ScopedLock guard(edit);
    for (int i = 0; i < 16; i++) {
      replace(i, std::move(clips[i]));
      pattern[i] = rows[i];
    }
    if (version == 1)
      useDusty->setValueNotifyingHost(0);
    for (int i = 0; i < count; i++)
      getParameters()[i]->setValueNotifyingHost(values[i]);
    return true;
  }
  bool transfer(const File &file, bool save) {
    MemoryBlock state;
    if (save) {
      getStateInformation(state);
      return file.replaceWithData(state.getData(), state.getSize());
    }
    auto input = file.createInputStream();
    if (!input || input->getTotalLength() > 16 * 1024 * 1024 ||
        !input->readIntoMemoryBlock(state, 16 * 1024 * 1024) ||
        !restoreState(state.getData(), int(state.getSize())))
      return false;
    damaged = false;
    updateHostDisplay();
    return true;
  }
  struct View : AudioProcessorEditor, private Timer {
    TextButton saveKit{"Save kit + samples"}, openKit{"Load kit + pattern"};
    Label feedback;
    void chooseKit(bool save) {
      chooser = std::make_unique<FileChooser>(
          save ? "Save kit, pattern and embedded samples"
               : "Replace kit and pattern",
          File{}, "*.loftkit");
      chooser->launchAsync(
          (save ? FileBrowserComponent::saveMode |
                      FileBrowserComponent::warnAboutOverwriting
                : FileBrowserComponent::openMode) |
              FileBrowserComponent::canSelectFiles,
          [safe = Component::SafePointer<View>(this),
           save](const FileChooser &fc) {
            auto file = fc.getResult();
            if (!safe || file == File{})
              return;
            bool ok = file.hasFileExtension("loftkit") &&
                      safe->e.transfer(file, save);
            safe->feedback.setText(save ? (ok ? "Saved with samples"
                                              : "Use a writable .loftkit file")
                                        : (ok ? "Loaded kit and pattern"
                                              : "Check file. Kit unchanged."),
                                   dontSendNotification);
            if (ok && !save)
              safe->embed.setButtonText("Embed WAV in session");
            safe->refresh();
          });
    }
    TextButton sound{"Dusty 12"}, embed{"Embed WAV in session"},
        restore{"Factory pad"};
    std::unique_ptr<FileChooser> chooser;
    bool keyPressed(const KeyPress &k) override {
      int i = String("ZXCVASDFQWER1234")
                  .indexOfChar(
                      CharacterFunctions::toUpperCase(k.getTextCharacter()));
      if (i < 0 || k.getModifiers().isCommandDown() ||
          k.getModifiers().isCtrlDown())
        return false;
      pad[i].triggerClick();
      return true;
    }
    void timerCallback() override { refresh(); }
    GenericAudioProcessorEditor controls;
    TextButton pad[16], cell[16];
    Engine &e;
    int selected = 0;
    void refresh() {
      restore.setEnabled(e.custom[selected].load() != nullptr);
      if (e.damaged)
        embed.setButtonText("Damaged state · reload WAV");
      sound.setToggleState(e.useDusty->get(), dontSendNotification);
      const char *labels[] = {
          "Kick",       "Snare",   "Closed hat", "Open hat",
          "Clap",       "Rim",     "Low perc",   "Mid perc",
          "Bell perc",  "Shaker",  "Snare B",    "Tight hat",
          "Ghost kick", "Texture", "High perc",  "Crash FX"};
      for (int i = 0; i < 16; i++) {
        pad[i].setButtonText(String(e.useDusty->get() ? labels[i] : names[i]) +
                             (e.custom[i].load() ? " *" : ""));
        cell[i].setToggleState(e.pattern[selected] & (1u << i),
                               dontSendNotification);
        pad[i].setToggleState(i == selected, dontSendNotification);
      }
    }
    View(Engine &p) : AudioProcessorEditor(p), controls(p), e(p) {
      addAndMakeVisible(saveKit);
      addAndMakeVisible(openKit);
      addAndMakeVisible(feedback);
      feedback.setText("Files include your samples", dontSendNotification);
      saveKit.onClick = [this] { chooseKit(true); };
      openKit.onClick = [this] { chooseKit(false); };
      addAndMakeVisible(controls);
      addAndMakeVisible(sound);
      addAndMakeVisible(embed);
      addAndMakeVisible(restore);
      restore.onClick = [this] {
        e.replace(selected, {});
        e.updateHostDisplay();
        refresh();
      };
      embed.onClick = [this] {
        chooser = std::make_unique<FileChooser>(
            "Embed a mono or stereo WAV up to five seconds", File{}, "*.wav");
        chooser->launchAsync(FileBrowserComponent::openMode |
                                 FileBrowserComponent::canSelectFiles,
                             [safe = Component::SafePointer<View>(this),
                              i = selected](const FileChooser &fc) {
                               if (!safe || fc.getResult() == File{})
                                 return;
                               bool ok = safe->e.load(i, fc.getResult());
                               safe->embed.setButtonText(
                                   ok ? "Embed WAV in session"
                                      : "Try WAV up to 5 seconds");
                               safe->refresh();
                             });
      };
      sound.onClick = [this] {
        e.useDusty->beginChangeGesture();
        e.useDusty->setValueNotifyingHost(e.useDusty->get() ? 0 : 1);
        e.useDusty->endChangeGesture();
        refresh();
      };
      startTimerHz(10);
      for (int i = 0; i < 16; i++) {
        pad[i].setButtonText(names[i]);
        cell[i].setButtonText(String(i + 1));
        for (auto b : {&pad[i], &cell[i]}) {
          addAndMakeVisible(b);
          b->setWantsKeyboardFocus(true);
          b->setColour(TextButton::buttonOnColourId, Colour(0xff137660));
        }
        pad[i].onClick = [this, i] {
          selected = i;
          e.preview.fetch_or(1u << i);
          refresh();
        };
        cell[i].onClick = [this, i] {
          e.pattern[selected].fetch_xor(1u << i);
          e.updateHostDisplay();
          refresh();
        };
      }
      refresh();
      setResizable(true, true);
      setResizeLimits(600, 440, 1450, 1100);
      setSize(720, 600);
    }
    void paint(Graphics &g) override { g.fillAll(Colour(0xff172027)); }
    void resized() override {
      auto area = getLocalBounds().reduced(8);
      auto top = area.removeFromTop(34);
      sound.setBounds(top.removeFromLeft(getWidth() / 4).reduced(2));
      restore.setBounds(top.removeFromRight(getWidth() / 4).reduced(2));
      embed.setBounds(top.reduced(2));
      auto pads = area.removeFromTop(getHeight() / 3);
      auto steps = area.removeFromTop(40);
      for (int i = 0; i < 16; i++) {
        pad[i].setBounds(pads.getX() + i % 4 * pads.getWidth() / 4,
                         pads.getY() + (3 - i / 4) * pads.getHeight() / 4,
                         pads.getWidth() / 4 - 3, pads.getHeight() / 4 - 3);
        cell[i].setBounds(steps.getX() + i * steps.getWidth() / 16,
                          steps.getY(), steps.getWidth() / 16 - 1, 32);
      }
      auto kitRow = area.removeFromTop(36);
      openKit.setBounds(kitRow.removeFromLeft(172).reduced(2));
      saveKit.setBounds(kitRow.removeFromLeft(172).reduced(2));
      feedback.setBounds(kitRow);
      controls.setBounds(area);
    }
  };
  AudioProcessorEditor *createEditor() override { return new View(*this); }
  bool hasEditor() const override { return true; }
  const String getName() const override { return "Loft Drums"; }
  bool acceptsMidi() const override { return true; }
  bool producesMidi() const override { return false; }
  double getTailLengthSeconds() const override { return 8; }
  int getNumPrograms() override { return 1; }
  int getCurrentProgram() override { return 0; }
  void setCurrentProgram(int) override {}
  const String getProgramName(int) override { return {}; }
  void changeProgramName(int, const String &) override {}
};
} // namespace
AudioProcessor *JUCE_CALLTYPE createPluginFilter() { return new Engine; }
