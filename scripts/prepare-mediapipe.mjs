import { access, copyFile, mkdir, readdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import path from 'node:path';

const root = process.cwd();
const wasmSource = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmTarget = path.join(root, 'public/mediapipe/wasm');
const modelTarget = path.join(root, 'public/models/face_landmarker.task');
const modelUrl = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

await mkdir(wasmTarget, { recursive: true });
await mkdir(path.dirname(modelTarget), { recursive: true });

const wasmFiles = await readdir(wasmSource);
if (!wasmFiles.some((file) => file.endsWith('.wasm'))) {
  throw new Error('MediaPipe package did not contain the expected WASM runtime files.');
}
for (const file of wasmFiles) {
  await copyFile(path.join(wasmSource, file), path.join(wasmTarget, file));
}

try {
  await access(modelTarget);
} catch {
  console.log('[MediaPipe] Downloading the face landmark model for same-origin hosting…');
  const response = await fetch(modelUrl);
  if (!response.ok || !response.body) {
    throw new Error(`Could not download the MediaPipe face landmark model (HTTP ${response.status}).`);
  }
  const temporaryTarget = `${modelTarget}.download`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(temporaryTarget));
  const { size } = await (await import('node:fs/promises')).stat(temporaryTarget);
  if (size < 1_000_000) {
    throw new Error('Downloaded MediaPipe model is unexpectedly small; refusing to use it.');
  }
  const { rename } = await import('node:fs/promises');
  await rename(temporaryTarget, modelTarget);
}

console.log(`[MediaPipe] Prepared ${wasmFiles.length} local WASM assets and the face landmark model.`);
