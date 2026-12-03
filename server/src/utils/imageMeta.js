// Metadata stripper for complaint evidence.
//
// A phone photo carries GPS coordinates, the camera serial number and the exact
// capture time in its EXIF block. Uploading that would de-anonymise the student
// who filed the complaint, so the metadata is removed here, before the bytes
// leave the API. Cloudinary keeps whatever it is given, so it cannot do this
// for us.
//
// Pure JavaScript on purpose: no native image library, nothing to compile in
// CI, and the rules are short enough to defend line by line.

// APP1 carries Exif and XMP; APP13 carries IPTC; COM is a free-text comment.
// APP0 (JFIF), APP2 (ICC colour profile) and APP14 (Adobe colour transform)
// are kept, because dropping them changes how the image renders.
const JPEG_DROP_MARKERS = new Set([0xe1, 0xed, 0xfe]);

// PNG chunks kept: the pixel data plus everything needed to render it
// correctly. Ancillary metadata (tEXt, zTXt, iTXt, eXIf, tIME) is dropped.
const PNG_KEEP_CHUNKS = new Set([
  'IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'bKGD', 'pHYs', 'sBIT',
]);

function stripJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
  const parts = [buffer.subarray(0, 2)];
  let i = 2;
  while (i < buffer.length) {
    if (buffer[i] !== 0xff) {
      parts.push(buffer.subarray(i)); // not a marker boundary: keep the rest
      break;
    }
    const marker = buffer[i + 1];
    // Standalone markers carry no length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(buffer.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      parts.push(buffer.subarray(i)); // image data onwards: copy verbatim
      break;
    }
    if (i + 4 > buffer.length) return buffer;
    const length = buffer.readUInt16BE(i + 2);
    const end = i + 2 + length;
    if (length < 2 || end > buffer.length) return buffer; // malformed: leave as-is
    if (!JPEG_DROP_MARKERS.has(marker)) parts.push(buffer.subarray(i, end));
    i = end;
  }
  return Buffer.concat(parts);
}

function stripPng(buffer) {
  const PNG_SIGNATURE = 0x89504e47;
  if (buffer.length < 8 || buffer.readUInt32BE(0) !== PNG_SIGNATURE) return buffer;
  const parts = [buffer.subarray(0, 8)];
  let i = 8;
  while (i + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(i);
    const type = buffer.toString('ascii', i + 4, i + 8);
    const end = i + 12 + length;
    if (end > buffer.length) return buffer;
    if (PNG_KEEP_CHUNKS.has(type)) parts.push(buffer.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(parts);
}

function stripWebp(buffer) {
  if (
    buffer.length < 12 ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return buffer;
  }
  const chunks = [];
  let i = 12;
  while (i + 8 <= buffer.length) {
    const type = buffer.toString('ascii', i, i + 4);
    const size = buffer.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2); // chunks are padded to an even size
    if (end > buffer.length) return buffer;
    if (type !== 'EXIF' && type !== 'XMP ') chunks.push(buffer.subarray(i, end));
    i = end;
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, body]);
}

/**
 * Remove identifying metadata from an uploaded image.
 * PDFs and unknown types are returned unchanged.
 */
function stripImageMetadata(buffer, mimetype) {
  try {
    if (mimetype === 'image/jpeg') return stripJpeg(buffer);
    if (mimetype === 'image/png') return stripPng(buffer);
    if (mimetype === 'image/webp') return stripWebp(buffer);
  } catch {
    return buffer; // never block a submission because a file was malformed
  }
  return buffer;
}

module.exports = { stripImageMetadata };
