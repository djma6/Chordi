/**
 * Client-side binary audio metadata writer that embeds analysis Description, BPM, and Key
 * directly into WAV (RIFF LIST/INFO/ICMT) and MP3 (ID3v2.3 COMM UTF-16, TBPM, TKEY) files.
 */

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0x7f;
  return out;
}

function utf16LeWithBom(str: string): Uint8Array {
  const out = new Uint8Array(2 + str.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return out;
}

function writeSyncSafeInt(val: number): Uint8Array {
  return new Uint8Array([
    (val >> 21) & 0x7f,
    (val >> 14) & 0x7f,
    (val >> 7) & 0x7f,
    val & 0x7f,
  ]);
}

function readSyncSafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function buildId3v23Frame(id: string, payload: Uint8Array): Uint8Array {
  const frame = new Uint8Array(10 + payload.length);
  frame.set(asciiBytes(id), 0);
  const size = payload.length;
  frame[4] = (size >> 24) & 0xff;
  frame[5] = (size >> 16) & 0xff;
  frame[6] = (size >> 8) & 0xff;
  frame[7] = size & 0xff;
  frame[8] = 0;
  frame[9] = 0;
  frame.set(payload, 10);
  return frame;
}

/**
 * Prepends/replaces an ID3v2.3 header containing COMM (Description in UTF-16 so Persian + English render cleanly),
 * TBPM (tempo), and TKEY (musical key).
 */
export function embedDescriptionIntoMp3(
  rawBytes: Uint8Array,
  meta: { description: string; bpm: number; keyLabel: string }
): Uint8Array {
  // Strip any existing leading ID3v2 header so we don't duplicate tags
  let audioStart = 0;
  if (
    rawBytes.length >= 10 &&
    rawBytes[0] === 0x49 &&
    rawBytes[1] === 0x44 &&
    rawBytes[2] === 0x33
  ) {
    const existingSize = readSyncSafeInt(rawBytes, 6);
    audioStart = Math.min(rawBytes.length, 10 + existingSize);
  }
  const audioPayload = rawBytes.subarray(audioStart);

  // COMM frame payload: encoding (0x01 UTF-16) + lang ("eng") + shortDesc ("" + UTF-16 null) + text (UTF-16 w/ BOM)
  const descUtf16 = utf16LeWithBom(meta.description);
  const commPayload = new Uint8Array(1 + 3 + 4 + descUtf16.length);
  commPayload[0] = 0x01; // UTF-16 with BOM
  commPayload.set(asciiBytes('eng'), 1);
  // empty short content descriptor terminated with 0x00 0x00 (UTF-16 BOM + null)
  commPayload[4] = 0xff;
  commPayload[5] = 0xfe;
  commPayload[6] = 0x00;
  commPayload[7] = 0x00;
  commPayload.set(descUtf16, 8);

  const bpmStr = String(Math.round(meta.bpm));
  const bpmPayload = new Uint8Array(1 + bpmStr.length);
  bpmPayload[0] = 0x00; // ISO-8859-1
  bpmPayload.set(asciiBytes(bpmStr), 1);

  const keyStr = meta.keyLabel.slice(0, 12);
  const keyPayload = new Uint8Array(1 + keyStr.length);
  keyPayload[0] = 0x00;
  keyPayload.set(asciiBytes(keyStr), 1);

  const fComm = buildId3v23Frame('COMM', commPayload);
  const fBpm = buildId3v23Frame('TBPM', bpmPayload);
  const fKey = buildId3v23Frame('TKEY', keyPayload);

  const bodyLen = fComm.length + fBpm.length + fKey.length;
  const tagHeader = new Uint8Array(10);
  tagHeader.set(asciiBytes('ID3'), 0);
  tagHeader[3] = 0x03; // ID3v2.3
  tagHeader[4] = 0x00;
  tagHeader[5] = 0x00;
  tagHeader.set(writeSyncSafeInt(bodyLen), 6);

  const out = new Uint8Array(tagHeader.length + bodyLen + audioPayload.length);
  let pos = 0;
  out.set(tagHeader, pos); pos += tagHeader.length;
  out.set(fComm, pos); pos += fComm.length;
  out.set(fBpm, pos); pos += fBpm.length;
  out.set(fKey, pos); pos += fKey.length;
  out.set(audioPayload, pos);
  return out;
}

/**
 * Appends a valid RIFF LIST/INFO/ICMT chunk (Comment / Description) into a WAV file
 * and updates the RIFF header size properly.
 */
export function embedDescriptionIntoWav(rawBytes: Uint8Array, description: string): Uint8Array {
  if (
    rawBytes.length < 12 ||
    String.fromCharCode(rawBytes[0], rawBytes[1], rawBytes[2], rawBytes[3]) !== 'RIFF' ||
    String.fromCharCode(rawBytes[8], rawBytes[9], rawBytes[10], rawBytes[11]) !== 'WAVE'
  ) {
    return rawBytes;
  }

  const encoder = new TextEncoder();
  const commentBytes = encoder.encode(description + '\0');
  const paddedCommentLen = commentBytes.length + (commentBytes.length % 2);
  const icmtChunkLen = 8 + paddedCommentLen;
  const listBodyLen = 4 + icmtChunkLen; // "INFO" + ICMT chunk
  const listChunk = new Uint8Array(8 + listBodyLen);
  const view = new DataView(listChunk.buffer);

  listChunk.set(asciiBytes('LIST'), 0);
  view.setUint32(4, listBodyLen, true);
  listChunk.set(asciiBytes('INFO'), 8);
  listChunk.set(asciiBytes('ICMT'), 12);
  view.setUint32(16, commentBytes.length, true);
  listChunk.set(commentBytes, 20);

  const out = new Uint8Array(rawBytes.length + listChunk.length);
  out.set(rawBytes, 0);
  out.set(listChunk, rawBytes.length);

  // Update RIFF chunk size (total file size - 8 bytes)
  const outView = new DataView(out.buffer);
  outView.setUint32(4, out.length - 8, true);
  return out;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeBaseFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function writeAudioDescriptionAndDownload(
  file: File,
  description: string,
  bpm: number,
  keyLabel: string,
  customBaseName?: string
): Promise<{ mode: 'wav-embedded' | 'mp3-embedded' | 'sidecar-txt'; outputName: string }> {
  const lower = file.name.toLowerCase();
  const dotIdx = file.name.lastIndexOf('.');
  const origBase = dotIdx > 0 ? file.name.slice(0, dotIdx) : file.name;
  const ext = dotIdx > 0 ? file.name.slice(dotIdx) : '';
  const cleanedCustom = customBaseName ? sanitizeBaseFilename(customBaseName) : '';
  const finalBase = cleanedCustom || `${origBase}_analyzed`;

  if (lower.endsWith('.wav')) {
    const raw = new Uint8Array(await file.arrayBuffer());
    const tagged = embedDescriptionIntoWav(raw, description);
    const outName = `${finalBase}.wav`;
    triggerDownload(new Blob([tagged as unknown as BlobPart], { type: 'audio/wav' }), outName);
    return { mode: 'wav-embedded', outputName: outName };
  }

  if (lower.endsWith('.mp3')) {
    const raw = new Uint8Array(await file.arrayBuffer());
    const tagged = embedDescriptionIntoMp3(raw, { description, bpm, keyLabel });
    const outName = `${finalBase}.mp3`;
    triggerDownload(new Blob([tagged as unknown as BlobPart], { type: 'audio/mpeg' }), outName);
    return { mode: 'mp3-embedded', outputName: outName };
  }

  const outName = `${finalBase}${ext}_description.txt`;
  triggerDownload(
    new Blob([description], { type: 'text/plain;charset=utf-8' }),
    outName
  );
  return { mode: 'sidecar-txt', outputName: outName };
}
