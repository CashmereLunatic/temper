/* Temper — shrinks photos before saving so the app stays small.
   Any image becomes a JPEG at most 1080 pixels wide. */

async function compressImage(file, maxWidth = 1080, quality = 0.82) {
  const picture = await loadPicture(file);
  const scale = Math.min(1, maxWidth / picture.width);
  const width = Math.round(picture.width * scale);
  const height = Math.round(picture.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';               // transparent PNGs get a black background
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(picture, 0, 0, width, height);
  if (picture.close) picture.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Could not shrink that photo.')),
      'image/jpeg',
      quality
    );
  });
}

// Reads the file into something we can draw, keeping the phone's photo rotation.
async function loadPicture(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { /* fall back below */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be opened as a picture.')); };
    img.src = url;
  });
}
