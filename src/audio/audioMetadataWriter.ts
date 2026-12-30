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

  // COMM frame payload: use ISO-8859-1 (0x00) for pure ASCII so Rekordbox/Traktor/Serato parse seamlessly;
  // fall back to UTF-16 LE w/ BOM (0x01) if non-ASCII characters are present.
  const isPureAscii = /^[\x20-\x7e\r\n]*$/.test(meta.description);
  let commPayload: Uint8Array;
  if (isPureAscii) {
    const descAscii = asciiBytes(meta.description);
    commPayload = new Uint8Array(1 + 3 + 1 + descAscii.length);
    commPayload[0] = 0x00; // ISO-8859-1
    commPayload.set(asciiBytes('eng'), 1);
    commPayload[4] = 0x00; // empty short descriptor null terminator
    commPayload.set(descAscii, 5);
  } else {
    const descUtf16 = utf16LeWithBom(meta.description);
    commPayload = new Uint8Array(1 + 3 + 4 + descUtf16.length);
    commPayload[0] = 0x01; // UTF-16 with BOM
    commPayload.set(asciiBytes('eng'), 1);
    commPayload[4] = 0xff;
    commPayload[5] = 0xfe;
    commPayload[6] = 0x00;
    commPayload[7] = 0x00;
    commPayload.set(descUtf16, 8);
  }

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

function readBigEndianUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) >>> 0) +
    ((bytes[offset + 2] << 8) >>> 0) +
    (bytes[offset + 3] >>> 0)
  );
}

function findNullTerminator(bytes: Uint8Array, start: number, end: number, doubleByte: boolean): number {
  if (!doubleByte) {
    for (let i = start; i < end; i++) {
      if (bytes[i] === 0x00) return i;
    }
    return -1;
  }
  for (let i = start; i + 1 < end; i += 2) {
    if (bytes[i] === 0x00 && bytes[i + 1] === 0x00) return i;
  }
  return -1;
}

/**
 * Extracts embedded album cover art from MP3 (ID3v2.3 / ID3v2.4 APIC frame)
 * or FLAC (METADATA_BLOCK_PICTURE block type 6).
 * Returns an object URL (caller should revoke on cleanup) or null if none found.
 */
export async function extractCoverArtFromAudioFile(file: File): Promise<string | null> {
  try {
    // Only scan the leading 4 MB header slice so huge lossless tracks stay instant
    const sliceLen = Math.min(file.size, 4 * 1024 * 1024);
    const bytes = new Uint8Array(await file.slice(0, sliceLen).arrayBuffer());

    // ── MP3 ID3v2.3 / ID3v2.4 APIC ──
    if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const versionMajor = bytes[3];
      const tagSize = readSyncSafeInt(bytes, 6);
      const tagEnd = Math.min(bytes.length, 10 + tagSize);
      const flags = bytes[5];
      let pos = 10;

      // Skip optional extended header
      if ((flags & 0x40) !== 0 && pos + 4 <= tagEnd) {
        const extSize =
          versionMajor === 4 ? readSyncSafeInt(bytes, pos) : readBigEndianUint32(bytes, pos);
        pos += versionMajor === 4 ? extSize : 4 + extSize;
      }

      while (pos + 10 <= tagEnd) {
        const frameId = String.fromCharCode(
          bytes[pos],
          bytes[pos + 1],
          bytes[pos + 2],
          bytes[pos + 3]
        );
        if (bytes[pos] === 0) break; // padding
        const frameSize =
          versionMajor === 4
            ? readSyncSafeInt(bytes, pos + 4)
            : readBigEndianUint32(bytes, pos + 4);
        if (frameSize <= 0 || pos + 10 + frameSize > tagEnd) break;

        if (frameId === 'APIC') {
          const payloadStart = pos + 10;
          const payloadEnd = payloadStart + frameSize;
          const encoding = bytes[payloadStart];
          const mimeEnd = findNullTerminator(bytes, payloadStart + 1, payloadEnd, false);
          if (mimeEnd > payloadStart) {
            let mime = '';
            for (let i = payloadStart + 1; i < mimeEnd; i++) {
              mime += String.fromCharCode(bytes[i]);
            }
            const picTypePos = mimeEnd + 1;
            const descStart = picTypePos + 1;
            const isUtf16 = encoding === 1 || encoding === 2;
            const descEnd = findNullTerminator(bytes, descStart, payloadEnd, isUtf16);
            if (descEnd >= descStart) {
              const imgStart = descEnd + (isUtf16 ? 2 : 1);
              if (imgStart < payloadEnd) {
                const imgBytes = bytes.slice(imgStart, payloadEnd);
                const safeMime =
                  mime.startsWith('image/') ? mime : mime.toLowerCase().includes('png') ? 'image/png' : 'image/jpeg';
                return URL.createObjectURL(new Blob([imgBytes], { type: safeMime }));
              }
            }
          }
        }
        pos += 10 + frameSize;
      }
    }

    // ── FLAC METADATA_BLOCK_PICTURE (type 6) ──
    if (
      bytes.length >= 4 &&
      bytes[0] === 0x66 &&
      bytes[1] === 0x4c &&
      bytes[2] === 0x61 &&
      bytes[3] === 0x43
    ) {
      let pos = 4;
      while (pos + 4 <= bytes.length) {
        const header = bytes[pos];
        const isLast = (header & 0x80) !== 0;
        const blockType = header & 0x7f;
        const blockLen = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
        pos += 4;
        if (pos + blockLen > bytes.length) break;

        if (blockType === 6 && blockLen >= 32) {
          let p = pos + 4; // skip picture type
          const mimeLen = readBigEndianUint32(bytes, p);
          p += 4;
          if (p + mimeLen + 4 <= pos + blockLen) {
            let mime = '';
            for (let i = 0; i < mimeLen; i++) mime += String.fromCharCode(bytes[p + i]);
            p += mimeLen;
            const descLen = readBigEndianUint32(bytes, p);
            p += 4 + descLen + 16; // skip description + width/height/depth/colors
            if (p + 4 <= pos + blockLen) {
              const dataLen = readBigEndianUint32(bytes, p);
              p += 4;
              if (dataLen > 0 && p + dataLen <= pos + blockLen) {
                const imgBytes = bytes.slice(p, p + dataLen);
                const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
                return URL.createObjectURL(new Blob([imgBytes], { type: safeMime }));
              }
            }
          }
        }
        pos += blockLen;
        if (isLast) break;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function decodeId3TextFrame(bytes: Uint8Array, start: number, end: number): string {
  if (end <= start + 1) return '';
  const encoding = bytes[start];
  const payload = bytes.subarray(start + 1, end);
  try {
    let text = '';
    if (encoding === 0) {
      // ISO-8859-1 / Latin-1
      text = new TextDecoder('iso-8859-1').decode(payload);
    } else if (encoding === 1) {
      // UTF-16 with BOM
      if (payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff) {
        text = new TextDecoder('utf-16be').decode(payload.subarray(2));
      } else if (payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe) {
        text = new TextDecoder('utf-16le').decode(payload.subarray(2));
      } else {
        text = new TextDecoder('utf-16le').decode(payload);
      }
    } else if (encoding === 2) {
      text = new TextDecoder('utf-16be').decode(payload);
    } else {
      text = new TextDecoder('utf-8').decode(payload);
    }
    return text.replace(/\0+/g, '').trim();
  } catch {
    return '';
  }
}

export function parseArtistTitleFromFilename(fileName: string): { artist: string; title: string } {
  const dot = fileName.lastIndexOf('.');
  let base = dot > 0 ? fileName.slice(0, dot) : fileName;
  base = base.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  // Strip leading track numbers like "01 - " or "03. "
  base = base.replace(/^\d{1,3}\s*[.\-)]\s*/, '').trim();
  const dashIdx = base.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < base.length - 3) {
    return {
      artist: base.slice(0, dashIdx).trim(),
      title: base.slice(dashIdx + 3).trim(),
    };
  }
  return { artist: '', title: base || fileName };
}

async function resizeImageUrlToThumbnail(objectUrl: string, size = 72): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        // Center-crop square cover art
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = objectUrl;
  });
}

/**
 * Extracts compact metadata (title, artist, resized 72x72 JPEG cover thumbnail)
 * for high-scale persistent DJ libraries (1,000+ tracks).
 */
export async function extractTrackMetadataFromAudioFile(
  file: File
): Promise<{ title: string; artist: string; coverDataUrl?: string }> {
  const fallback = parseArtistTitleFromFilename(file.name);
  let title = '';
  let artist = '';

  try {
    const sliceLen = Math.min(file.size, 512 * 1024);
    const bytes = new Uint8Array(await file.slice(0, sliceLen).arrayBuffer());

    if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const versionMajor = bytes[3];
      const tagSize = readSyncSafeInt(bytes, 6);
      const tagEnd = Math.min(bytes.length, 10 + tagSize);
      const flags = bytes[5];
      let pos = 10;

      if ((flags & 0x40) !== 0 && pos + 4 <= tagEnd) {
        const extSize =
          versionMajor === 4 ? readSyncSafeInt(bytes, pos) : readBigEndianUint32(bytes, pos);
        pos += versionMajor === 4 ? extSize : 4 + extSize;
      }

      while (pos + 10 <= tagEnd) {
        if (bytes[pos] === 0) break;
        const frameId = String.fromCharCode(
          bytes[pos],
          bytes[pos + 1],
          bytes[pos + 2],
          bytes[pos + 3]
        );
        const frameSize =
          versionMajor === 4
            ? readSyncSafeInt(bytes, pos + 4)
            : readBigEndianUint32(bytes, pos + 4);
        if (frameSize <= 0 || pos + 10 + frameSize > tagEnd) break;

        if (frameId === 'TIT2' && !title) {
          title = decodeId3TextFrame(bytes, pos + 10, pos + 10 + frameSize);
        } else if (frameId === 'TPE1' && !artist) {
          artist = decodeId3TextFrame(bytes, pos + 10, pos + 10 + frameSize);
        }
        if (title && artist) break;
        pos += 10 + frameSize;
      }
    }
  } catch {
    // Ignore tag parse failures and use filename fallback
  }

  let coverDataUrl: string | undefined;
  try {
    const coverObjUrl = await extractCoverArtFromAudioFile(file);
    if (coverObjUrl) {
      coverDataUrl = await resizeImageUrlToThumbnail(coverObjUrl, 72);
      URL.revokeObjectURL(coverObjUrl);
    }
  } catch {
    coverDataUrl = undefined;
  }

  return {
    title: (title || fallback.title).slice(0, 140),
    artist: (artist || fallback.artist).slice(0, 120),
    coverDataUrl,
  };
}

