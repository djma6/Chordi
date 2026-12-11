# Nava Studio — Architecture & Engineering Blueprint

Cross-platform desktop application for **Persian Music Theory, Microtonal Harmony, and Chord Composition** built with **React 19 + TypeScript + Vite** on the frontend and **Tauri 2 (Rust)** on the native desktop layer.

---

## 1. Target Platforms & Desktop Strategy

| Priority | Platform | Target Triple | Windowing / WebView | Audio & MIDI Stack | Packaging |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P0 (First)** | Windows 10/11 (x64) | `x86_64-pc-windows-msvc` | WebView2 (Edge Chromium) | Web Audio WASAPI backend + Rust `midir` (WinMM) | `.msi` (WiX) & `.exe` (NSIS) |
| **P1 (Next)** | macOS 13+ (Apple Silicon & Intel) | `aarch64-apple-darwin` / `x86_64-apple-darwin` | WKWebView | Web Audio CoreAudio backend + Rust `midir` (CoreMIDI) | `.dmg` / `.app` Universal Binary |

### Why Tauri 2?
- **Low memory & fast cold start**: ~40–70 MB RAM footprint vs. 300+ MB Electron, leaving CPU/RAM headroom for the user's DAW (Ableton Live, FL Studio, Cubase, Logic Pro, Reaper).
- **100% Offline**: Zero cloud dependencies; all theory tables, audio synthesis, MIDI generation, and project files run locally.
- **Direct OS / DAW Integration**: Native file dialogs, local JSON project store, hardware MIDI port output via `midir`, and native `.mid` drag-out to DAWs.

---

## 2. System Architecture & Module Map

```
nava-studio/
├── ARCHITECTURE.md                 # System blueprint & roadmap
├── package.json                    # Frontend dependencies & scripts (dev, build, tauri)
├── index.html                      # Entry HTML + typography
├── src/                            # React + TypeScript application layer
│   ├── theory/                     # Pure deterministic music theory engine (zero UI deps)
│   │   ├── types.ts                # Core domain types (PitchClass, MicrotonalPitch, Dastgah, Chord, etc.)
│   │   ├── tuning.ts               # 24-TET Vaziri & Traditional Farhat/Acoustic cent tables + frequency math
│   │   ├── dastgahs.ts             # 7 Dastgahs, 5 Avazes, Gusheh modulations, Shahed/Ist/Moteghayyer metadata
│   │   ├── scales.ts               # Western & World scales (Ionian..Locrian, Hijaz, Harmonic/Melodic Minor)
│   │   ├── chords.ts               # Chord formulas, Persian Neutral/Quartal voicings, Dastgah harmonizer
│   │   ├── guitarVoicings.ts       # 6-string fretboard solver (Standard, Drop D, DADGAD, Persian tunings)
│   │   └── camelot.ts              # 24-sector Camelot Wheel, Open Key mapping, Dastgah-to-Camelot bridge
│   ├── audio/                      # Offline Web Audio DSP synthesis engine
│   │   └── audioEngine.ts          # Polyphonic Piano (additive + FM hammer) & Guitar (Karplus-Strong pluck)
│   ├── midi/                       # MIDI binary & DAW integration engine
│   │   ├── midiWriter.ts           # IEEE SMF Format 0/1 binary encoder + microtonal Pitch-Bend / MPE support
│   │   └── progressionEngine.ts    # Rhythm patterns (4/4, 6/8 Shirazi, 2/4 Reng, 7/8), voice-leading, note events
│   ├── platform/                   # Tauri 2 / Web runtime abstraction bridge
│   │   └── desktopBridge.ts        # Invokes Tauri IPC when native, cleanly falls back to Web MIDI/Blob in browser
│   ├── components/                 # Modular Studio UI panels
│   │   ├── TheoryExplorer.tsx      # Dastgah/Avaz selector, microtonal intervals, Shahed/Ist, tuning toggle
│   │   ├── CamelotWheel.tsx        # Interactive SVG Camelot + Open Key harmonic wheel & compatibility matrix
│   │   ├── PianoKeyboard.tsx       # Microtonal playable piano keyboard with Koron/Sori keys
│   │   ├── GuitarFretboard.tsx      # Interactive 6-string fretboard with chord diagrams & scale positions
│   │   ├── ProgressionWorkspace.tsx# Multi-bar chord timeline, transport, pattern/strum/voicing editor
│   │   └── MidiEditorPanel.tsx     # Interactive Piano Roll MIDI editor, Pitch-Bend cent lane & DAW export
│   └── App.tsx                     # Desktop workbench shell, offline project save/load, keyboard shortcuts
├── tests/                          # Automated verification suite
│   └── run-tests.ts                # Unit & integration tests for theory, tuning, Camelot, and MIDI binary
└── src-tauri/                      # Tauri 2 Rust native backend (Windows first, macOS ready)
    ├── Cargo.toml                  # Rust dependencies (tauri v2, midir, serde, tauri-plugin-dialog/fs)
    ├── build.rs                    # Tauri build script
    ├── tauri.conf.json             # App identifier, Windows MSI/NSIS & macOS DMG bundle targets
    ├── capabilities/default.json   # Tauri v2 granular ACL permissions
    └── src/
        ├── main.rs                 # Desktop binary entrypoint (windows_subsystem = "windows")
        ├── lib.rs                  # Tauri command registry & plugin setup
        ├── midi.rs                 # Cross-platform MIDI port listing & real-time MIDI out via midir
        └── project_store.rs        # Offline .mid & .nava.json native file export/import helpers
```

---

## 3. Data Flow & IPC Contract

1. **Theory Calculation (Pure TS)**:
   `Root + Dastgah/Scale + TuningSystem` → `ScaleDegree[]` (exact cents, Persian/Western spellings, Shahed/Ist role) → `HarmonizedChord[]` + `GuitarVoicing[]` + `CamelotMapping`.
2. **Composition & Event Generation**:
   `ChordProgressionBar[] + RhythmPattern + Tempo + TimeSignature` → `NoteEvent[]` (MIDI note number, microtonal cent offset, start tick, duration tick, velocity, channel).
3. **Real-Time Audio & Hardware MIDI**:
   - **Audio**: `NoteEvent` → `AudioEngine.triggerNote(freqHz, velocity, instrument)` (microtonal `440 * 2^((midi - 69 + cents/100)/12)`).
   - **Tauri IPC / Web MIDI**: `NoteEvent` → `desktopBridge.sendMidiNote()` → `invoke('send_midi_bytes', ...)` (Rust `midir`) or `MIDIAccess` output port.
4. **DAW Export**:
   `NoteEvent[]` → `encodeMidiFile()` (`Uint8Array` SMF Format 1 with microtonal Pitch Bend messages `0xE0 + ch`) → `desktopBridge.saveMidiFile()` → Tauri native Save Dialog / temp drag file (`invoke('write_midi_file', ...)`), or browser `.mid` download fallback.

---

## 4. Development Roadmap (Step-by-Step)

- **Phase 1 — Foundation & Architecture**: Establish modular directory structure, TypeScript strict contracts, Tauri 2 Rust crate (`src-tauri`), and IPC bridge.
- **Phase 2 — Persian & Western Music Theory Engine**: Implement exact 24-TET & Traditional Acoustic cent systems, all 7 Dastgahs & 5 Avazes with authentic Shahed/Ist/Moteghayyer roles, Western/Middle-Eastern scales, and chord/voicing harmonizer.
- **Phase 3 — Camelot & Open Key Engine**: Implement 24-sector Camelot (`1A–12B`) & Open Key (`1m–12d`) harmonic wheel, energy-shift rules, and Persian Dastgah-to-Camelot harmonic bridge.
- **Phase 4 — Offline Audio & MIDI Engine**: Implement polyphonic Piano & Guitar Karplus-Strong synthesis with microtonal pitch accuracy, 6-string fretboard solver, rhythm/arpeggio generator, and IEEE SMF `.mid` binary writer with microtonal Pitch-Bend.
- **Phase 5 — Interactive Desktop Workbench UI**: Build Theory Explorer, Playable Microtonal Piano & Guitar Fretboard, Interactive Camelot SVG Wheel, Chord Progression Timeline, and Piano-Roll MIDI Editor.
- **Phase 6 — Automated Testing & Native Packaging**: Verify theory accuracy, Camelot math, and binary `.mid` byte validity via automated tests (`npm test`), verify TypeScript & Vite bundle (`npm run lint`, `npm run build`), and configure Windows (`tauri build --target x86_64-pc-windows-msvc`) & macOS (`tauri build --target universal-apple-darwin`) targets.
