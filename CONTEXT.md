# Fish Audio TTS Authoring

This context describes a multi-speaker script that is authored, generated as speech, and retained for later playback.

## Language

**Document**:
The complete script being authored for one generation request, made of ordered Speaker Sections.
_Avoid_: Draft, project, raw text

**Speaker Section**:
A contiguous, multi-line part of a Document assigned to exactly one Speaker.
_Avoid_: Speaker block, voice block, character block

**Speaker**:
The speaking identity assigned to a Speaker Section and backed by a selectable Fish Audio voice.
_Avoid_: Character, role, voice model

**Voice**:
A selectable Fish Audio model, identified by a `reference_id`, that can be assigned to a Speaker.
_Avoid_: Preset, character, role

**Cue**:
An editable square-bracketed instruction embedded directly in a Speaker Section's text to guide emotion, tone, or paralinguistic delivery.
_Avoid_: Tag, effect, control token

**Generation Settings**:
The model, prosody, normalization, and latency choices applied when starting a Generation.
_Avoid_: Configuration, options, preset

**Generation**:
A request to synthesize a Document into audio using a snapshot of Generation Settings.
_Avoid_: Render, export, task

**Result**:
The playable audio artifact produced by a successful Generation.
_Avoid_: Candidate, output, track

**History**:
The device-local collection of Results retained for later playback.
_Avoid_: Library, archive, logs
