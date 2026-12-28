/** A refusal the person can understand. */
export class PictureError extends Error {}

/**
 * A photo as a JPEG small enough to be stored with the data: cut to a square of `side`, or whole
 * with its longest side at `longest`. Drawing it again also drops the place where it was taken.
 */
export async function toJpeg(file: Blob, size: { side: number } | { longest: number }, maxLength: number): Promise<string> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new PictureError('Cette image ne peut pas être lue. Choisissez une photo JPEG ou PNG.');
  }
  const { width, height } = picture;
  const square = 'side' in size;
  const cut = square ? Math.min(width, height) : 0;
  const scale = square ? 1 : Math.min(1, size.longest / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = square ? size.side : Math.round(width * scale);
  canvas.height = square ? size.side : Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new PictureError("Ce navigateur ne peut pas préparer l'image.");
  // A transparent logo would turn black in a JPEG.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  if (square) context.drawImage(picture, (width - cut) / 2, (height - cut) / 2, cut, cut, 0, 0, canvas.width, canvas.height);
  else context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= maxLength) return data;
  }
  throw new PictureError('Cette image est trop lourde. Choisissez-en une autre.');
}
