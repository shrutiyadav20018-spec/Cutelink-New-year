// Client-side image optimisation: fixes orientation, downsizes, re-encodes to JPEG.
// Keeps uploads small (~150–450 KB) so cards open fast on mobile data.
export async function optimizeImage(file, maxSide = 1600, quality = 0.84) {
  if (!/^image\//.test(file.type)) throw new Error('Please choose an image file.');
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('This image format is not supported by your browser.'));
      img.src = URL.createObjectURL(file);
    });
  }
  const sw = source.width, sh = source.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.round(sw * scale), h = Math.round(sh * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  source.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  if (!blob) throw new Error('Could not process this image.');
  return { blob, w, h };
}
