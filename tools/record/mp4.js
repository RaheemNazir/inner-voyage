// An MP4 file from H.264 frames (as the browser's VideoEncoder gives them, in "avc" form): one video track, every
// frame the same length, the index (moov) before the pictures so it starts playing at once. Plain ISO base media
// file format (ISO/IEC 14496-12 and -15), no libraries.

const enc = new TextEncoder();
const str = (s) => enc.encode(s);
const u8 = (...v) => new Uint8Array(v);
const u16 = (...v) => { const a = new Uint8Array(v.length * 2), d = new DataView(a.buffer); v.forEach((x, i) => d.setUint16(i * 2, x & 0xffff)); return a; };
const u32 = (...v) => { const a = new Uint8Array(v.length * 4), d = new DataView(a.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return a; };
const MATRIX = u32(0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000);

function box(type, ...parts) {
  const size = 8 + parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, size); out.set(str(type), 4);
  let o = 8; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const full = (type, version, flags, ...parts) => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...parts);

/**
 * samples: [{ data: Uint8Array (length-prefixed NAL units), key: boolean }] in order
 * avcC:    the decoder configuration record (VideoEncoder's decoderConfig.description)
 * returns  the file's parts, ready for a Blob or a write
 */
export function muxMP4(samples, avcC, width, height, fps) {
  const timescale = 90000, delta = Math.round(timescale / fps), n = samples.length, duration = n * delta;
  const movieDur = Math.round((duration / timescale) * 1000);   // the movie's own clock: milliseconds
  const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));
  const avc1 = box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1), u16(0, 0), u32(0, 0, 0), u16(width, height), u32(0x00480000, 0x00480000), u32(0), u16(1), new Uint8Array(32), u16(0x0018, 0xffff), box('avcC', avcC));
  const keys = []; samples.forEach((s, i) => { if (s.key) keys.push(i + 1); });
  const stbl = (offset) => box('stbl',
    full('stsd', 0, 0, u32(1), avc1),
    full('stts', 0, 0, u32(1, n, delta)),
    full('stss', 0, 0, u32(keys.length, ...keys)),
    full('stsc', 0, 0, u32(1, 1, n, 1)),
    full('stsz', 0, 0, u32(0, n), u32(...samples.map((s) => s.data.length))),
    full('stco', 0, 0, u32(1, offset)));
  const moov = (offset) => box('moov',
    full('mvhd', 0, 0, u32(0, 0, 1000, movieDur, 0x00010000), u16(0x0100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0, 0, 1, 0, movieDur, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width * 65536, height * 65536)),
      box('mdia',
        full('mdhd', 0, 0, u32(0, 0, timescale, duration), u16(0x55c4, 0)),
        full('hdlr', 0, 0, u32(0), str('vide'), u32(0, 0, 0), str('Inner Voyage\0')),
        box('minf',
          full('vmhd', 0, 1, u16(0, 0, 0, 0)),
          box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          stbl(offset)))));
  const first = ftyp.length + moov(0).length + 8;   // where the first picture starts: after ftyp, moov and mdat's own header
  const total = samples.reduce((s, x) => s + x.data.length, 0);
  const mdat = new Uint8Array(8); new DataView(mdat.buffer).setUint32(0, 8 + total); mdat.set(str('mdat'), 4);
  return [ftyp, moov(first), mdat, ...samples.map((s) => s.data)];
}
