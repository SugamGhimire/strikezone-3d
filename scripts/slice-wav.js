// Slice multi-shot WAV recordings into single-shot files.
// Usage: node scripts/slice-wav.js
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'oga-gunshots', 'sounds');
const KURT = path.join(__dirname, '..', 'oga-kurt');
const OUT = path.join(__dirname, '..', 'public', 'audio');

function parseWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('not RIFF: ' + file);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: b.readUInt16LE(off + 8),
        channels: b.readUInt16LE(off + 10),
        sampleRate: b.readUInt32LE(off + 12),
        bitsPerSample: b.readUInt16LE(off + 22),
      };
    } else if (id === 'data') {
      data = { offset: off + 8, size };
    }
    off += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav: ' + file);
  return { b, fmt, data };
}

function readSample(b, i, fmt, bytesPerFrame, frameOff) {
  const byteOff = frameOff + (i % fmt.channels) * (fmt.bitsPerSample / 8);
  const p = dataOffsetGlobal + byteOff;
  if (fmt.audioFormat === 3) return b.readFloatLE(p);
  if (fmt.bitsPerSample === 16) return b.readInt16LE(p) / 32768;
  if (fmt.bitsPerSample === 24) {
    const v = b.readUIntLE(p, 3);
    return (v & 0x800000 ? v | ~0xffffff : v) / 8388608;
  }
  if (fmt.bitsPerSample === 32) return b.readInt32LE(p) / 2147483648;
  return 0;
}
let dataOffsetGlobal = 0;

function envelope(wav, winSec = 0.005) {
  const { b, fmt, data } = wav;
  dataOffsetGlobal = data.offset;
  const bytesPerSample = fmt.bitsPerSample / 8;
  const frameBytes = fmt.channels * bytesPerSample;
  const totalFrames = Math.floor(data.size / frameBytes);
  const winFrames = Math.max(1, Math.floor(fmt.sampleRate * winSec));
  const nWin = Math.ceil(totalFrames / winFrames);
  const env = new Float32Array(nWin);
  for (let w = 0; w < nWin; w++) {
    const start = w * winFrames;
    const end = Math.min(start + winFrames, totalFrames);
    let sum = 0, cnt = 0;
    // sample every 4th frame for speed
    for (let f = start; f < end; f += 4) {
      for (let c = 0; c < fmt.channels; c++) {
        const p = data.offset + f * frameBytes + c * bytesPerSample;
        let v = 0;
        if (fmt.audioFormat === 3) v = b.readFloatLE(p);
        else if (fmt.bitsPerSample === 16) v = b.readInt16LE(p) / 32768;
        else if (fmt.bitsPerSample === 24) {
          const u = b.readUIntLE(p, 3);
          v = (u & 0x800000 ? u | ~0xffffff : u) / 8388608;
        } else if (fmt.bitsPerSample === 32) v = b.readInt32LE(p) / 2147483648;
        sum += v * v; cnt++;
      }
    }
    env[w] = cnt ? Math.sqrt(sum / cnt) : 0;
  }
  return { env, winFrames, totalFrames, frameBytes, bytesPerSample };
}

function findShots(wav, { thresholdRatio = 0.12, minGapSec = 0.3, maxShots = 8 } = {}) {
  const { env, winFrames, totalFrames } = envelope(wav);
  const sr = wav.fmt.sampleRate;
  let peak = 0;
  for (const v of env) if (v > peak) peak = v;
  const thr = peak * thresholdRatio;
  const minGapWin = Math.floor((minGapSec * sr) / winFrames);
  const shots = [];
  let last = -minGapWin * 2;
  for (let i = 1; i < env.length - 1; i++) {
    if (env[i] > thr && env[i] >= env[i - 1] && env[i] >= env[i + 1] && i - last >= minGapWin) {
      shots.push(i);
      last = i;
      if (shots.length >= maxShots) break;
    }
  }
  return { shots, winFrames, totalFrames, env, peak };
}

function writeWavSegment(src, outPath, startFrame, endFrame) {
  const { b, fmt, data } = src;
  const frameBytes = fmt.channels * (fmt.bitsPerSample / 8);
  const nFrames = Math.min(endFrame, Math.floor(data.size / frameBytes)) - startFrame;
  const payload = b.slice(data.offset + startFrame * frameBytes, data.offset + (startFrame + nFrames) * frameBytes);
  const byteRate = fmt.sampleRate * frameBytes;
  const blockAlign = frameBytes;
  const fmtSize = 16;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + payload.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(fmtSize, 16);
  header.writeUInt16LE(fmt.audioFormat, 20); header.writeUInt16LE(fmt.channels, 22);
  header.writeUInt32LE(fmt.sampleRate, 24); header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32); header.writeUInt16LE(fmt.bitsPerSample, 34);
  header.write('data', 36); header.writeUInt32LE(payload.length, 40);
  fs.writeFileSync(outPath, Buffer.concat([header, payload]));
}

// name -> {file, preSec, postSec, maxShots, prefix}
const JOBS = [
  { file: path.join(SRC, 'sks.wav'), pre: 0.03, post: 0.55, max: 6, prefix: 'rifle' },
  { file: path.join(SRC, 'mosin.wav'), pre: 0.03, post: 0.7, max: 6, prefix: 'sniper' },
  { file: path.join(SRC, 'cz.wav'), pre: 0.02, post: 0.4, max: 8, prefix: 'pistol' },
  { file: path.join(KURT, '22_Pistol.wav'), pre: 0.02, post: 0.45, max: 6, prefix: 'pistol-k' },
  { file: path.join(KURT, '22_Magnum.wav'), pre: 0.02, post: 0.5, max: 6, prefix: 'magnum' },
  { file: path.join(KURT, 'Black_Powder.wav'), pre: 0.02, post: 0.5, max: 6, prefix: 'blackpowder' },
  { file: path.join(KURT, 'Unkown.wav'), pre: 0.02, post: 0.5, max: 6, prefix: 'unkown' },
];

for (const job of JOBS) {
  if (!fs.existsSync(job.file)) { console.log('missing', job.file); continue; }
  const wav = parseWav(job.file);
  const { shots, winFrames, totalFrames } = findShots(wav, { maxShots: job.max });
  console.log(path.basename(job.file), '->', shots.length, 'shots detected');
  shots.forEach((s, i) => {
    const start = Math.max(0, Math.floor((s * winFrames - job.pre * wav.fmt.sampleRate)));
    const end = Math.min(totalFrames, Math.ceil((s * winFrames + job.post * wav.fmt.sampleRate)));
    const out = path.join(OUT, `${job.prefix}-${i + 1}.wav`);
    writeWavSegment(wav, out, start, end);
    console.log('  ', path.basename(out), ((end - start) / wav.fmt.sampleRate).toFixed(2) + 's');
  });
}

// shotgun: single blast file — copy as-is
const shotty = parseWav(path.join(SRC, 'shotty.wav'));
writeWavSegment(shotty, path.join(OUT, 'shotgun-1.wav'), 0, shotty.data.size / (shotty.fmt.channels * (shotty.fmt.bitsPerSample / 8)));
console.log('shotgun-1.wav copied');
