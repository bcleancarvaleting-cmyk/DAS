# BullTrack testing (admin only)

A test page that tries the BullTrack dart detection model in the browser. It is separate from the DAS app and shares no code with it.

## Credit and licence
- Detection model: **BullTrack** by its authors, https://github.com/Thomasff/BullTrack (release `model-v1`), licensed **AGPL-3.0-or-later**.
  The model was trained with Ultralytics YOLO11s.
- `bulltrack.onnx` is that model converted from ncnn to ONNX by `convert.py`, with large weights stored as 16-bit.
- This folder (page, script and converted model) is released under the same **AGPL-3.0-or-later** licence: see `LICENSE`.
- `ort/` is ONNX Runtime Web, MIT licence, Copyright (c) Microsoft Corporation.

## Rebuild the model
Put `model.ncnn.param` and `model.ncnn.bin` from the release in `model/` next to `convert.py`, then run `python3 convert.py` (needs `numpy` and `onnx`).
