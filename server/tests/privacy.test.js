const { sanitizeText } = require('../src/utils/sanitize');
const { stripImageMetadata } = require('../src/utils/imageMeta');

/** Build a JPEG segment: marker + 2-byte length + payload. */
function segment(marker, payload) {
  const head = Buffer.alloc(4);
  head[0] = 0xff;
  head[1] = marker;
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

function jpegWithMetadata() {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\u0001\u0002', 'latin1')),
    segment(0xe1, Buffer.concat([
      Buffer.from('Exif\0\0', 'latin1'),
      Buffer.from('GPS 30.0444N 31.2357E iPhone 15 Pro', 'latin1'),
    ])),
    segment(0xfe, Buffer.from('taken at home', 'latin1')),
    Buffer.from([0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

function pngWithMetadata() {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', Buffer.alloc(13)),
    pngChunk('tEXt', Buffer.from('GPS=-33.86,151.20', 'latin1')),
    pngChunk('eXIf', Buffer.from('Exif payload', 'latin1')),
    pngChunk('IDAT', Buffer.from([1, 2, 3, 4])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function webpChunk(type, data) {
  const head = Buffer.alloc(8);
  head.write(type, 0, 'ascii');
  head.writeUInt32LE(data.length, 4);
  const pad = data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0);
  return Buffer.concat([head, data, pad]);
}

function webpWithMetadata() {
  const body = Buffer.concat([
    webpChunk('VP8X', Buffer.alloc(10)),
    webpChunk('EXIF', Buffer.from('Exif payload', 'latin1')),
    webpChunk('XMP ', Buffer.from('<x:xmpmeta/>', 'latin1')),
    webpChunk('VP8 ', Buffer.from([9, 9, 9])),
  ]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, body]);
}

describe('plain-text sanitiser', () => {
  test('strips HTML tags but keeps the words', () => {
    expect(sanitizeText('<b>Great</b> course')).toBe('Great course');
    expect(sanitizeText('<script>alert(1)</script>')).toBe('alert(1)');
  });

  test('removes control characters and bidi overrides', () => {
    expect(sanitizeText('hello\u0007 \u202Eworld')).toBe('hello world');
  });

  test('keeps paragraph breaks but collapses runs of spaces', () => {
    expect(sanitizeText('first   line\n\n\n\nsecond')).toBe('first line\n\nsecond');
  });

  test('returns null for empty input and trims to the maximum length', () => {
    expect(sanitizeText('   ')).toBeNull();
    expect(sanitizeText(null)).toBeNull();
    expect(sanitizeText('x'.repeat(50), { maxLength: 10 })).toHaveLength(10);
  });
});

describe('image metadata stripping', () => {
  test('JPEG loses Exif and comments but keeps JFIF and pixel data', () => {
    const original = jpegWithMetadata();
    const clean = stripImageMetadata(original, 'image/jpeg');
    expect(clean[0]).toBe(0xff);
    expect(clean[1]).toBe(0xd8);
    expect(clean.toString('latin1')).not.toContain('Exif');
    expect(clean.toString('latin1')).not.toContain('GPS');
    expect(clean.toString('latin1')).not.toContain('taken at home');
    expect(clean.toString('latin1')).toContain('JFIF');
    expect(clean.includes(Buffer.from([0x11, 0x22, 0x33]))).toBe(true);
    expect(clean.length).toBeLessThan(original.length);
  });

  test('PNG loses text and Exif chunks but keeps the image chunks', () => {
    const clean = stripImageMetadata(pngWithMetadata(), 'image/png');
    const text = clean.toString('latin1');
    expect(text).not.toContain('tEXt');
    expect(text).not.toContain('eXIf');
    expect(text).not.toContain('GPS');
    expect(text).toContain('IHDR');
    expect(text).toContain('IDAT');
    expect(text).toContain('IEND');
  });

  test('WebP loses EXIF and XMP chunks and its RIFF size is corrected', () => {
    const clean = stripImageMetadata(webpWithMetadata(), 'image/webp');
    const text = clean.toString('latin1');
    expect(text).not.toContain('EXIF');
    expect(text).not.toContain('xmpmeta');
    expect(text).toContain('VP8X');
    expect(clean.readUInt32LE(4)).toBe(clean.length - 8);
  });

  test('a PDF and an unknown type are passed through untouched', () => {
    const pdf = Buffer.from('%PDF-1.7 ...');
    expect(stripImageMetadata(pdf, 'application/pdf')).toBe(pdf);
    const junk = Buffer.from([0, 1, 2, 3]);
    expect(stripImageMetadata(junk, 'image/jpeg')).toBe(junk);
  });
});
