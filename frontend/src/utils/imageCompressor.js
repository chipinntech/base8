/**
 * Fast client-side image compression using HTML5 Canvas.
 * Downscales large smartphone / DSLR photos (5MB-20MB) to optimized web dimensions (~80KB-180KB).
 * Preserves aspect ratio, reduces memory footprint, and accelerates load times on Ghana mobile networks.
 */

export async function compressImage(fileOrBlob, options = {}) {
  const {
    maxWidth = 1200,
    maxHeight = 1200,
    quality = 0.82,
    mimeType = 'image/jpeg',
  } = options;

  if (!fileOrBlob) {
    throw new Error('No file provided for compression');
  }

  const originalSize = fileOrBlob.size || 0;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (e) => {
      const img = new Image();

      img.onerror = () => reject(new Error('Failed to decode image data'));
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        // Proportional resize within bounds
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          // Fallback to original data URL if 2d context fails
          return resolve({
            dataUrl: e.target.result,
            originalSize,
            compressedSize: originalSize,
            reductionRatio: '0%',
            width,
            height,
          });
        }

        // Smooth bicubic resampling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Draw image onto canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to compressed format
        const compressedDataUrl = canvas.toDataURL(mimeType, quality);

        // Calculate approximate byte size of base64
        const stringLength = compressedDataUrl.length - 'data:image/jpeg;base64,'.length;
        const compressedSize = Math.round((stringLength * 3) / 4);
        const savedPercent =
          originalSize > 0
            ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
            : 0;

        resolve({
          dataUrl: compressedDataUrl,
          originalSize,
          compressedSize,
          reductionRatio: `${savedPercent}%`,
          width,
          height,
        });
      };

      img.src = e.target.result;
    };

    reader.readAsDataURL(fileOrBlob);
  });
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}
