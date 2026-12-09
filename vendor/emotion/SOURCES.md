# Local expression inference

- FER+ emotion-ferplus-8.onnx: ONNX Model Zoo, https://github.com/onnx/models/tree/main/validated/vision/body_analysis/emotion_ferplus ; model license MIT (see FERPLUS-LICENSE and FERPLUS-README.md). ONNX repository license: MODEL-LICENSE.
- ONNX Runtime Web 1.20.1: https://www.npmjs.com/package/onnxruntime-web/v/1.20.1 ; MIT, see ORT-LICENSE. The JS loader and WASM binary come from the same pinned package.
- Input: 64x64 grayscale face crop, float32 0..255. Output logits in neutral/happiness/surprise/sadness/anger/disgust/fear/contempt order, softmax then temporal smoothing. These are expression estimates, not measurements of a person's feelings.
- All assets are served locally. No camera images are sent to an API.
