// Name: TurboSynth
// ID: nishiowoTurboSynth
// Description: Synthesizer that uses TurboSynth.
// By: NishiOwO
// License: BSD-3-Clause

// Repository is at https://github.com/NishiOwO/tw-turbosynth

(async function (Scratch) {
  "use strict";

  if (!Scratch.extensions.unsandboxed) {
    throw new Error("TurboSynth must be run unsandboxed");
  }

  let embedded = false;
  let Module;
  let FileStream_New, FileStream_Destroy;
  let WaveSynth_New,
    WaveSynth_Note,
    WaveSynth_NoteOffAll,
    WaveSynth_SetBank,
    WaveSynth_SetProgram,
    WaveSynth_SetDrum,
    WaveSynth_ChangePitchWheel,
    WaveSynth_SetVolume,
    WaveSynth_RenderFloat,
    WaveSynth_Reset,
    WaveSynth_Destroy,
    WASMInterface_Parse;
  let jwArray;
  let blk_array_obj = {};
  let arg_array_obj = {};
  const blk_array =
    Scratch.BlockType[Scratch.extensions.isNitroBolt ? "OBJECT" : "REPORTER"];
  const arg_array =
    Scratch.ArgumentType[Scratch.extensions.isNitroBolt ? "OBJECT" : "STRING"];
  let loaded = { TurboSynthWASM: null, JZZip: null, AudioPlayer: null };
  let eawpatsZip;
  let waiter = () => {
    return new Promise((resolve) => {
      midiQueueWakeup = () => {
        midiQueueWaiter = waiter();
        resolve();
      };
    });
  };
  let midiQueueWakeup;
  let midiQueueWaiter = waiter();

  let synth = {};

  const argSlider =
    Scratch.ArgumentType[Scratch.extensions.isNitroBolt ? "SLIDER" : "NUMBER"];

  let midiQueue = [];

  if (Scratch.extensions.isPenguinMod && !Scratch.vm.jwArray)
    Scratch.vm.extensionManager.loadExtensionIdSync("jwArray");
  if (Scratch.vm.jwArray) {
    jwArray = Scratch.vm.jwArray;
    blk_array_obj = jwArray.Block;
    arg_array_obj = jwArray.Argument;
  }

  const from_array = Scratch.extensions.isNitroBolt
    ? (x) => x
    : Scratch.extensions.isPenguinMod && jwArray
      ? (x) => new jwArray.Type(x)
      : (x) => JSON.stringify(x);
  const to_array = Scratch.extensions.isNitroBolt
    ? (x) => x
    : Scratch.extensions.isPenguinMod && jwArray
      ? (x) => jwArray.Type.toArray(x).array
      : (x) => JSON.parse(x);

  /* DO NOT REMOVE THE COMMENT BELOW!!! */
  /* EMBED TURBOSYNTHWASM.JS HERE */

  if (embedded) {
    loaded.TurboSynthWASM = TurboSynthWASM; // eslint-disable-line
  } else {
    loaded.TurboSynthWASM = await Scratch.external.evalAndReturn(
      "https://raw.githubusercontent.com/pyrite-dev/pmidi/d5157f7aa548bdb2f93ed83db0721723f6c7783e/web/turbosynthwasm.js",
      "TurboSynthWASM"
    );
  }

  Module = await loaded.TurboSynthWASM();

  FileStream_New = Module.cwrap("FileStream_New", "number", [
    "string",
    "number",
  ]);
  FileStream_Destroy = Module.cwrap("FileStream_Destroy", null, ["number"]);

  WaveSynth_New = Module.cwrap("WaveSynth_New", "number", ["number", "number"]);
  WaveSynth_Note = Module.cwrap("WaveSynth_Note", null, [
    "number",
    "number",
    "number",
    "number",
  ]);
  WaveSynth_NoteOffAll = Module.cwrap("WaveSynth_NoteOffAll", null, [
    "number",
    "number",
  ]);
  WaveSynth_SetBank = Module.cwrap("WaveSynth_SetBank", null, [
    "number",
    "number",
    "number",
  ]);
  WaveSynth_SetProgram = Module.cwrap("WaveSynth_SetProgram", null, [
    "number",
    "number",
    "number",
    "number",
  ]);
  WaveSynth_SetDrum = Module.cwrap("WaveSynth_SetDrum", null, [
    "number",
    "number",
    "number",
  ]);
  WaveSynth_ChangePitchWheel = Module.cwrap(
    "WaveSynth_ChangePitchWheel",
    null,
    ["number", "number", "number"]
  );
  WaveSynth_SetVolume = Module.cwrap("WaveSynth_SetVolume", null, [
    "number",
    "number",
    "number",
  ]);
  WaveSynth_RenderFloat = Module.cwrap("WaveSynth_RenderFloat", null, [
    "number",
    "number",
    "number",
  ]);
  WaveSynth_Reset = Module.cwrap("WaveSynth_Reset", null, ["number"]);
  WaveSynth_Destroy = Module.cwrap("WaveSynth_Destroy", null, ["number"]);
  WASMInterface_Parse = Module.cwrap("WASMInterface_Parse", null, [
    "number",
    "number",
  ]);

  Module.__callbacks = {};
  let callback_id = 0;
  let registeredMidi = false;
  function registerMidi(fn) {
    let id = callback_id;

    Module.__callbacks[id] = fn;
    callback_id++;

    return id;
  }

  /* DO NOT REMOVE THE COMMENT BELOW!!! */
  /* EMBED JSZIP.MIN.JS HERE */

  if (embedded) {
    loaded.JSZip = JSZip; // eslint-disable-line
  } else {
    loaded.JSZip = await Scratch.external.evalAndReturn(
      "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
      "JSZip"
    );
  }

  /* DO NOT REMOVE THE COMMENT BELOW!!! */
  /* EMBED AUDIOPLAYER.JS HERE */

  if (embedded) {
    loaded.AudioPlayer = AudioPlayer; // eslint-disable-line
  } else {
    loaded.AudioPlayer = await Scratch.external.evalAndReturn(
      "https://raw.githubusercontent.com/pyrite-dev/pmidi/d5157f7aa548bdb2f93ed83db0721723f6c7783e/web/audioplayer.js",
      "AudioPlayer"
    );
  }

  /* DO NOT REMOVE THE COMMENT BELOW!!! */
  /* EMBED EAWPATS.ZIP HERE */

  if (!embedded) {
    eawpatsZip = await Scratch.external.dataURL(
      "https://raw.githubusercontent.com/pyrite-dev/pmidi/d5157f7aa548bdb2f93ed83db0721723f6c7783e/web/eawpats.zip"
    );
  }

  function newSynthId() {
    let id;

    do {
      id = Math.floor(Math.random() * 0x100000000).toString();
    } while (synth[id]);

    synth[id] = { tempo: 60 };

    return id;
  }

  function destroySynthId(id) {
    delete synth[id];
  }

  function fileOpSynthId(id, callback) {
    return navigator.locks.request("turboSynthFS", async (lock) => {
      Module.FS.mkdir(`/${id}`);
      Module.FS.mount(Module.FS.filesystems.MEMFS, {}, `/${id}`);
      Module.FS.chdir(`/${id}`);

      await callback(lock);

      Module.FS.chdir("/");
      Module.FS.unmount(`/${id}`);
      Module.FS.rmdir(`/${id}`);
    });
  }

  function beatsToMs(synth, beats) {
    return ((beats * 60) / synth.tempo) * 1000;
  }

  function playNote(synth, channel, note, velocity = 127) {
    WaveSynth_Note(synth, channel, note, velocity);
  }

  function stopNote(synth, channel, note) {
    playNote(synth, channel, note, 0);
  }

  function twVelToMidiVel(vel) {
    return (Math.min(Math.max(vel, 0), 100) / 100) * 127;
  }

  function after(callback, ms) {
    return new Promise((res, rej) => {
      setTimeout(async () => {
        await callback();
        res();
      }, ms);
    });
  }

  const blockIconURI =
    "data:image/svg+xml;base64,PHN2ZyB4bWxuczp4PSJodHRwOi8vbnMuYWRvYmUuY29tL0V4dGVuc2liaWxpdHkvMS4wLyIgeG1sbnM6aT0iaHR0cDovL25zLmFkb2JlLmNvbS9BZG9iZUlsbHVzdHJhdG9yLzEwLjAvIiB4bWxuczpncmFwaD0iaHR0cDovL25zLmFkb2JlLmNvbS9HcmFwaHMvMS4wLyIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayIgdmVyc2lvbj0iMS4xIiB4PSIwcHgiIHk9IjBweCIgdmlld0JveD0iMCAwIDEwMCA5Ny45NDMiIGVuYWJsZS1iYWNrZ3JvdW5kPSJuZXcgMCAwIDEwMCA5Ny45NDMiIHhtbDpzcGFjZT0icHJlc2VydmUiPjxtZXRhZGF0YT48c2Z3IHhtbG5zPSJodHRwOi8vbnMuYWRvYmUuY29tL1NhdmVGb3JXZWIvMS4wLyI+PHNsaWNlcz48L3NsaWNlcz48c2xpY2VTb3VyY2VCb3VuZHMgd2lkdGg9IjkwLjA3OSIgaGVpZ2h0PSI4NC40NSIgeD0iMzc1LjQ2MSIgeT0iNTU2LjgzMyIgYm90dG9tTGVmdE9yaWdpbj0idHJ1ZSI+PC9zbGljZVNvdXJjZUJvdW5kcz48L3Nmdz48L21ldGFkYXRhPjxwYXRoIGZpbGw9IndoaXRlIiBkPSJNOTUuMDQsNzYuNTU4bC0wLjAwNi0xLjAwNmMtMC4xNzctMjkuMTQyLTExLjc3Ni0zMS4yNTYtMTguNzA3LTMyLjUyYy0xLjE3MS0wLjIxMy0yLjE4My0wLjM5OC0zLjAxNC0wLjY3NSAgYy0xMC4yOTMtMy40MjgtMTQuNzkyLTExLjU1My0xOS4xNDMtMTkuNDFDNDguNzkyLDEzLjIzNCw0My4yMywzLjE4OSwyNi44MzIsMy4xODljLTEuMTk1LDAtMi40NTMsMC4wNTQtMy43MzgsMC4xNiAgQzEyLjkyNiw0LjE4NSw0Ljc5MywxMi43ODMsNC45NjMsMjIuNTE0YzAuMTA3LDYuMDk1LDAuMDAxLDUyLjU3MywwLDUzLjA0MmwtMC4wMDIsMS4wMDJoMC4yMDZ2MTEuMDgxaDg5LjY2NlY3Ni41NThIOTUuMDR6ICAgTTkyLjgzMyw4NS42MzlINy4xNjd2LTguNTQzSDkuMzF2Ni4wMDVoMS44NzF2LTYuMDA1aDEuNDAzdjYuMDA1aDEuODd2LTYuMDA1aDMuNTh2Ni4wMDVoMS44N3YtNi4wMDVoMS40MDN2Ni4wMDVoMS44N3YtNi4wMDUgIGgxLjYxOXY2LjAwNWgxLjg3MXYtNi4wMDVoNC4zNTR2Ni4wMDVoMS44N3YtNi4wMDVoMS40MDF2Ni4wMDVoMS44NzF2LTYuMDA1aDMuNTh2Ni4wMDVoMS44NzF2LTYuMDA1aDEuNDAzdjYuMDA1aDEuODd2LTYuMDA1ICBoMS42MTl2Ni4wMDVoMS44NzF2LTYuMDA1aDMuNjAydjYuMDA1aDEuODd2LTYuMDA1aDEuNDAzdjYuMDA1aDEuODY5di02LjAwNWgzLjU4djYuMDA1aDEuODcxdi02LjAwNWgxLjQwMXY2LjAwNWgxLjg2OXYtNi4wMDUgIGgxLjYydjYuMDA1aDEuODcxdi02LjAwNWgzLjY2NXY2LjAwNWgxLjg3di02LjAwNWgxLjQwM3Y2LjAwNWgxLjg2OXYtNi4wMDVoMy41ODF2Ni4wMDVoMS44N3YtNi4wMDVoMS40MDF2Ni4wMDVoMS44N3YtNi4wMDVoMS42MTggIHY2LjAwNWgxLjg3MnYtNi4wMDVoMi40OFY4NS42Mzl6Ij48L3BhdGg+PC9zdmc+Cg==";

  class TurboSynth {
    getInfo() {
      return {
        id: "nishiowoTurboSynth",
        name: Scratch.translate("TurboSynth"),
        blockIconURI: blockIconURI,
        docsURI: "https://extensions.nitrobolt.org/NishiOwO/turbosynth",
        color1: "#884400",
        blocks: [
          {
            opcode: "resetAll",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("reset all"),
          },
          {
            blockType: "label",
            text: Scratch.translate("Synthesizer"),
          },
          {
            opcode: "newSynth",
            blockType: Scratch.BlockType.REPORTER,
            disableMonitor: true,
            text: Scratch.translate("new synthesizer with patches [PATCHES]"),
            arguments: {
              PATCHES: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "destroySynth",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("destroy synthesizer [SYNTH]"),
            arguments: {
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "resetSynth",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("reset synthesizer [SYNTH]"),
            arguments: {
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "defaultPatches",
            blockType: Scratch.BlockType.REPORTER,
            disableMonitor: true,
            text: Scratch.translate("default patches"),
          },
          {
            blockType: "label",
            text: Scratch.translate("Tempo control"),
          },
          {
            opcode: "synthTempo",
            blockType: Scratch.BlockType.REPORTER,
            disableMonitor: true,
            text: Scratch.translate("tempo of synthesizer [SYNTH]"),
            arguments: {
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "setSynthTempo",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set tempo to [TEMPO] for synthesizer [SYNTH]"
            ),
            arguments: {
              TEMPO: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 60,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "synthRest",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "rest for [BEATS] beats for synthesizer [SYNTH]"
            ),
            arguments: {
              BEATS: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0.25,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            blockType: "label",
            text: Scratch.translate("Note control"),
          },
          {
            opcode: "playNote",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play note [NOTE] for channel [CHANNEL] for [BEATS] beats on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              BEATS: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0.25,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playNoteVelocity",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play note [NOTE] for channel [CHANNEL] with velocity [VELOCITY]% for [BEATS] beats on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              VELOCITY: {
                type: argSlider,
                defaultValue: 100,
                min: 0,
                max: 100,
                precision: 1,
              },
              BEATS: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0.25,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playNoteAsync",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play note [NOTE] for channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playNoteVelocityAsync",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play note [NOTE] for channel [CHANNEL] with velocity [VELOCITY]% on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              VELOCITY: {
                type: argSlider,
                defaultValue: 100,
                min: 0,
                max: 100,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "stopNote",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "stop note [NOTE] for channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            blockType: "label",
            text: Scratch.translate("Drum control"),
          },
          {
            opcode: "playDrum",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play drum [DRUM] for channel [CHANNEL] for [BEATS] beats on synthesizer [SYNTH]"
            ),
            arguments: {
              DRUM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              BEATS: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0.25,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playDrumVelocity",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play drum [DRUM] for channel [CHANNEL] with velocity [VELOCITY] for [BEATS] beats on synthesizer [SYNTH]"
            ),
            arguments: {
              DRUM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              VELOCITY: {
                type: argSlider,
                defaultValue: 100,
                min: 0,
                max: 100,
                precision: 1,
              },
              BEATS: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0.25,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playDrumAsync",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play drum [DRUM] for channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              DRUM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "playDrumVelocityAsync",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "play drum [DRUM] for channel [CHANNEL] with velocity [VELOCITY]% on synthesizer [SYNTH]"
            ),
            arguments: {
              DRUM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              VELOCITY: {
                type: argSlider,
                defaultValue: 100,
                min: 0,
                max: 100,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "stopDrum",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "stop drum [DRUM] for channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              DRUM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            blockType: "label",
            text: Scratch.translate("Channel control"),
          },
          {
            opcode: "setBank",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set bank to [BANK] on channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              BANK: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 16383,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "setProgram",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set program to [PROGRAM] on channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              PROGRAM: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "changePitchWheel",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "change pitchwheel to [SEMITONE] semitones on channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              SEMITONE: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 0,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "setVolume",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set volume to [VOLUME]% semitones on channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              VOLUME: {
                type: argSlider,
                defaultValue: 100,
                min: 0,
                max: 100,
                precision: 1,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            opcode: "stopChannel",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "stop all sounds for channel [CHANNEL] on synthesizer [SYNTH]"
            ),
            arguments: {
              NOTE: {
                type: Scratch.ArgumentType.NOTE,
                defaultValue: 60,
              },
              CHANNEL: {
                type: argSlider,
                defaultValue: 0,
                min: 0,
                max: 127,
                precision: 1,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
          {
            blockType: "label",
            text: Scratch.translate("MIDI"),
          },
          {
            opcode: "midiDeviceStart",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("start accepting MIDI device"),
          },
          {
            opcode: "midiDeviceRead",
            blockType: blk_array,
            ...blk_array_obj,
            disableMonitor: true,
            text: Scratch.translate("read MIDI device events"),
          },
          {
            opcode: "process",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "process events [EVENTS] on synthesizer [SYNTH]"
            ),
            arguments: {
              EVENTS: {
                type: arg_array,
                defaultValue: from_array([]),
                ...arg_array_obj,
              },
              SYNTH: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "",
              },
            },
          },
        ],
      };
    }

    resetAll() {
      let p = [];
      for (let i in synth) {
        p.push(this.destroySynth({ SYNTH: i }));
      }
      p.push(
        navigator.locks.request("turboSynthMidi", (lock) => {
          midiQueue = [];
        })
      );
      return Promise.all(p);
    }

    newSynth(args) {
      let zip, cfgs, fs;
      let id = newSynthId();

      synth[id].promise = (async () => {
        try {
          const res = await Scratch.fetch(args.PATCHES);
          zip = await loaded.JSZip.loadAsync(await res.arrayBuffer());
          cfgs = Object.keys(zip.files).filter((x) =>
            x.toLowerCase().endsWith(".cfg")
          );

          if (cfgs.length == 0) throw new Error();
        } catch {
          destroySynthId(id);
          return "";
        }

        await fileOpSynthId(id, async () => {
          for (let i in zip.files) {
            if (zip.files[i].dir) {
              Module.FS.mkdir(i);
            } else {
              Module.FS.writeFile(i, await zip.files[i].async("arraybuffer"));
            }
          }

          if ((fs = FileStream_New(cfgs[0], 0)) == 0) {
            destroySynthId(id);

            return "";
          }

          if ((synth[id].synth = WaveSynth_New(fs, 44100)) == 0) {
            FileStream_Destroy(fs);
            destroySynthId(id);

            return "";
          }

          FileStream_Destroy(fs);
        });

        synth[id].audioPlayer = new loaded.AudioPlayer(
          Scratch.vm.runtime.audioEngine.audioContext,
          44100
        );

        synth[id].bufferPtr = Module._malloc(
          2 * synth[id].audioPlayer.frames * 4
        );
        synth[id].buffer = new Float32Array(
          Module.HEAPF32.buffer,
          synth[id].bufferPtr
        );

        synth[id].audioPlayer.onbuffer = (audioBuffer, frames) => {
          const lChannelData = audioBuffer.getChannelData(0);
          const rChannelData = audioBuffer.getChannelData(1);

          WaveSynth_RenderFloat(synth[id].synth, synth[id].bufferPtr, frames);

          for (let i = 0; i < frames; i++) {
            lChannelData[i] = synth[id].buffer[2 * i + 0];
            rChannelData[i] = synth[id].buffer[2 * i + 1];
          }
        };

        synth[id].audioPlayer.resume();

        return id;
      })();

      return synth[id].promise;
    }

    destroySynth(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        await new Promise((res, rej) => {
          synth[args.SYNTH].audioPlayer.onended = () => {
            Module._free(synth[args.SYNTH].bufferPtr);
            WaveSynth_Destroy(synth[args.SYNTH].synth);
            destroySynthId(args.SYNTH);

            res();
          };

          synth[args.SYNTH].audioPlayer.shutdown();
        });
      });
    }

    resetSynth(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_Reset(synth[args.SYNTH].synth);
      });
    }

    synthTempo(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        return synth[args.SYNTH].tempo;
      });
    }

    setSynthTempo(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        synth[args.SYNTH].tempo = args.TEMPO;
      });
    }

    synthRest(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        await after(() => {}, beatsToMs(synth[args.SYNTH], args.BEATS));
      });
    }

    defaultPatches() {
      return eawpatsZip;
    }

    playNote(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        playNote(synth[args.SYNTH].synth, args.CHANNEL, args.NOTE);

        await after(
          () => {
            stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.NOTE);
          },
          beatsToMs(synth[args.SYNTH], args.BEATS)
        );
      });
    }

    playNoteVelocity(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        playNote(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.NOTE,
          twVelToMidiVel(args.VELOCITY)
        );

        await after(
          () => {
            stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.NOTE);
          },
          beatsToMs(synth[args.SYNTH], args.BEATS)
        );
      });
    }

    playNoteAsync(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        playNote(synth[args.SYNTH].synth, args.CHANNEL, args.NOTE);
      });
    }

    playNoteVelocityAsync(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        playNote(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.NOTE,
          twVelToMidiVel(args.VELOCITY)
        );
      });
    }

    stopNote(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.NOTE);
      });
    }

    setBank(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_SetBank(synth[args.SYNTH].synth, args.CHANNEL, args.BANK);
      });
    }

    setProgram(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_SetProgram(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.PROGRAM,
          0
        );
      });
    }

    playDrum(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 1);
        playNote(synth[args.SYNTH].synth, args.CHANNEL, args.DRUM);

        await after(
          () => {
            stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.DRUM);
            WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 0);
          },
          beatsToMs(synth[args.SYNTH], args.BEATS)
        );
      });
    }

    playDrumVelocity(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(async () => {
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 1);
        playNote(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.DRUM,
          twVelToMidiVel(args.VELOCITY)
        );

        await after(
          () => {
            stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.DRUM);
            WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 0);
          },
          beatsToMs(synth[args.SYNTH], args.BEATS)
        );
      });
    }

    playDrumAsync(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 1);
        playNote(synth[args.SYNTH].synth, args.CHANNEL, args.DRUM);
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 0);
      });
    }

    playDrumVelocityAsync(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 1);
        playNote(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.DRUM,
          twVelToMidiVel(args.VELOCITY)
        );
        WaveSynth_SetDrum(synth[args.SYNTH].synth, args.CHANNEL, 0);
      });
    }

    stopDrum(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        stopNote(synth[args.SYNTH].synth, args.CHANNEL, args.DRUM);
      });
    }

    changePitchWheel(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_ChangePitchWheel(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.SEMITONE
        );
      });
    }

    setVolume(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_SetVolume(
          synth[args.SYNTH].synth,
          args.CHANNEL,
          args.VOLUME / 100
        );
      });
    }

    stopChannel(args) {
      if (!synth[args.SYNTH]) return;

      return synth[args.SYNTH].promise.then(() => {
        WaveSynth_NoteOffAll(synth[args.SYNTH].synth, args.CHANNEL);
      });
    }

    midiDeviceStart() {
      return (async () => {
        await navigator.locks.request("turboSynthMidi", (lock) => {
          midiQueue = [];
        });
        if (registeredMidi) return;
        registeredMidi = true;

        await navigator.requestMIDIAccess().then((midi) => {
          for (const entry of midi.inputs) {
            let midiData = Module._malloc(128);
            const id = registerMidi(async (ev) => {
              await navigator.locks.request("turboSynthMidi", (lock) => {
                let arr = [];
                if (ev.type == "note") {
                  arr = ["note", ev.channel, ev.key, (ev.velocity / 128) * 100];
                } else if (ev.type == "programChange") {
                  arr = ["programChange", ev.channel, ev.program];
                }

                if (arr.length > 0) {
                  midiQueue.push(arr);
                  midiQueueWakeup();
                }
              });
            });

            entry[1].onmidimessage = (msg) => {
              Module.HEAPU8.set(msg.data, midiData);
              WASMInterface_Parse(id, midiData);
            };
          }
        });
      })();
    }

    midiDeviceRead() {
      let arr = [];

      return (async () => {
        while (arr.length == 0) {
          if (midiQueue.length == 0) await midiQueueWaiter;
          await navigator.locks.request("turboSynthMidi", (lock) => {
            if (midiQueue.length > 0) {
              arr = midiQueue;
              midiQueue = [];
            }
          });
        }

        return from_array(arr);
      })();
    }

    process(args) {
      if (!synth[args.SYNTH]) return;
      let arr = to_array(args.EVENTS);
      let s = synth[args.SYNTH].synth;

      for (let i of arr) {
        if (Scratch.extensions.isPenguinMod && jwArray)
          i = to_array(i); /* HACK */
        if (i[0] == "note") {
          WaveSynth_Note(s, i[1], i[2], twVelToMidiVel(i[3]));
        } else if (i[0] == "programChange") {
          WaveSynth_SetProgram(s, i[1], i[2], 0);
        }
      }
    }
  }

  Scratch.extensions.register(new TurboSynth());
})(Scratch);
