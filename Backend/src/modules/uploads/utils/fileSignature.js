/**
 * Does a file's content match the type it was sent as? Only the types the upload middleware
 * accepts are listed; anything else is refused.
 */
const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf, from, to) => buf.subarray(from, to).toString('latin1');

const isJpeg = (b) => startsWith(b, [0xff, 0xd8, 0xff]);
const isPng = (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]);
const isWebp = (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP';
/** HEIC/HEIF, MP4 and MOV are all ISO media containers. */
const isIsoMedia = (b) => ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(ascii(b, 4, 8));
const isImage = (b) => isJpeg(b) || isPng(b) || isWebp(b) || isIsoMedia(b);

export const fileMatchesMime = (buffer, mimetype) => {
  if (!buffer || buffer.length < 12) return false;
  const mime = String(mimetype || '').toLowerCase();
  // Phones often mislabel one image format as another; any real image is fine, since
  // every image is re-encoded before it is stored.
  if (mime.startsWith('image/')) return isImage(buffer);
  if (mime === 'application/pdf') return ascii(buffer, 0, 1024).includes('%PDF-');
  if (mime === 'video/mp4' || mime === 'video/quicktime') return isIsoMedia(buffer);
  if (mime === 'video/webm') return startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3]);
  if (mime === 'video/x-msvideo') return ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 11) === 'AVI';
  return false;
};
