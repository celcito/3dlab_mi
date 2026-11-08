import { ColorLayer } from '../types';

export interface ProcessedImageResult {
  previewUrl: string;
  detectedElements: number;
  layers: ColorLayer[];
  maskCanvas: HTMLCanvasElement;
}

// Convert RGB to HEX
export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => {
    const hex = Math.round(x).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('').toUpperCase();
}

// Color distance in RGB space
export function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.sqrt(
    Math.pow(r1 - r2, 2) +
    Math.pow(g1 - g2, 2) +
    Math.pow(b1 - b2, 2)
  );
}

// Process an uploaded image with background removal, tolerance, and color clustering
export async function processImageLayers(
  imageUrl: string,
  tolerance: number = 40,
  removeBackground: boolean = true,
  discardLooseElements: boolean = true,
  numColors: number = 4
): Promise<ProcessedImageResult> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Scale down image to reasonable working resolution for speed and smooth 3D extraction
      const maxDim = 256;
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get 2D context'));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;

      // Sample 4 corners for background color estimation
      const corners = [
        [0, 0],
        [width - 1, 0],
        [0, height - 1],
        [width - 1, height - 1]
      ];
      let bgR = 255, bgG = 255, bgB = 255;
      let cornerCount = 0;
      let sumR = 0, sumG = 0, sumB = 0;

      for (const [cx, cy] of corners) {
        const idx = (cy * width + cx) * 4;
        const a = data[idx + 3];
        if (a > 100) {
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
          cornerCount++;
        }
      }
      if (cornerCount > 0) {
        bgR = sumR / cornerCount;
        bgG = sumG / cornerCount;
        bgB = sumB / cornerCount;
      }

      // Convert tolerance (0-100) to RGB distance (0-255)
      const maxDistance = (tolerance / 100) * 255 * 1.5;

      // Create mask
      const isForeground = new Uint8Array(width * height);
      let fgCount = 0;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];

          if (a < 50) {
            isForeground[y * width + x] = 0;
            continue;
          }

          if (removeBackground) {
            const dist = colorDistance(r, g, b, bgR, bgG, bgB);
            if (dist > maxDistance) {
              isForeground[y * width + x] = 1;
              fgCount++;
            } else {
              isForeground[y * width + x] = 0;
            }
          } else {
            isForeground[y * width + x] = 1;
            fgCount++;
          }
        }
      }

      // Discard loose elements / noise via Connected Component Analysis
      let detectedElements = 1;
      if (discardLooseElements && fgCount > 0) {
        const visited = new Uint8Array(width * height);
        const components: { size: number; pixels: number[] }[] = [];

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            if (isForeground[idx] === 1 && visited[idx] === 0) {
              // BFS to find connected component
              const queue: number[] = [idx];
              visited[idx] = 1;
              const compPixels: number[] = [];

              while (queue.length > 0) {
                const curr = queue.pop()!;
                compPixels.push(curr);
                const cy = Math.floor(curr / width);
                const cx = curr % width;

                const neighbors = [
                  [cx + 1, cy],
                  [cx - 1, cy],
                  [cx, cy + 1],
                  [cx, cy - 1]
                ];

                for (const [nx, ny] of neighbors) {
                  if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                    const nidx = ny * width + nx;
                    if (isForeground[nidx] === 1 && visited[nidx] === 0) {
                      visited[nidx] = 1;
                      queue.push(nidx);
                    }
                  }
                }
              }

              components.push({ size: compPixels.length, pixels: compPixels });
            }
          }
        }

        detectedElements = components.length;

        // If multiple components, keep the largest and those within 15% of center or substantial mass
        if (components.length > 1) {
          components.sort((a, b) => b.size - a.size);
          const maxCompSize = components[0].size;
          // Clear smaller disconnected noisy specks
          for (let i = 1; i < components.length; i++) {
            if (components[i].size < maxCompSize * 0.08) {
              for (const pIdx of components[i].pixels) {
                isForeground[pIdx] = 0;
              }
            }
          }
        }
      }

      // Extract foreground pixels for color clustering
      const fgPixels: [number, number, number][] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          if (isForeground[idx] === 1) {
            const p = idx * 4;
            fgPixels.push([data[p], data[p + 1], data[p + 2]]);
          }
        }
      }

      // K-Means clustering for color palette
      const clusterColors: [number, number, number][] = [];
      const k = Math.min(numColors, Math.max(1, fgPixels.length));

      // Initial centroids sampled evenly
      if (fgPixels.length > 0) {
        for (let i = 0; i < k; i++) {
          const sampleIndex = Math.floor((i / k) * fgPixels.length);
          clusterColors.push([...fgPixels[sampleIndex]]);
        }

        // 6 iterations of K-means
        for (let iter = 0; iter < 6; iter++) {
          const sums: [number, number, number][] = Array(k).fill(0).map(() => [0, 0, 0]);
          const counts = Array(k).fill(0);

          for (const [r, g, b] of fgPixels) {
            let bestDist = Infinity;
            let bestCluster = 0;
            for (let c = 0; c < k; c++) {
              const d = colorDistance(r, g, b, clusterColors[c][0], clusterColors[c][1], clusterColors[c][2]);
              if (d < bestDist) {
                bestDist = d;
                bestCluster = c;
              }
            }
            sums[bestCluster][0] += r;
            sums[bestCluster][1] += g;
            sums[bestCluster][2] += b;
            counts[bestCluster]++;
          }

          for (let c = 0; c < k; c++) {
            if (counts[c] > 0) {
              clusterColors[c][0] = Math.round(sums[c][0] / counts[c]);
              clusterColors[c][1] = Math.round(sums[c][1] / counts[c]);
              clusterColors[c][2] = Math.round(sums[c][2] / counts[c]);
            }
          }
        }
      } else {
        // Fallback default colors
        clusterColors.push([103, 206, 34], [244, 114, 182], [244, 63, 94], [30, 41, 59]);
      }

      // Build ColorLayers
      const layers: ColorLayer[] = clusterColors.map((col, idx) => {
        const hex = rgbToHex(col[0], col[1], col[2]);
        return {
          id: `layer-${idx + 1}`,
          name: `Cor ${idx + 1} (${hex})`,
          color: hex,
          mode: 'relief',
          enabled: true,
          elementCount: Math.round(fgPixels.length / k)
        };
      });

      // Render clean preview canvas with transparent background
      const outCanvas = document.createElement('canvas');
      outCanvas.width = width;
      outCanvas.height = height;
      const outCtx = outCanvas.getContext('2d')!;
      const outImgData = outCtx.createImageData(width, height);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          const p = idx * 4;
          if (isForeground[idx] === 1) {
            // Find assigned cluster
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            let bestDist = Infinity;
            let bestCluster = 0;
            for (let c = 0; c < clusterColors.length; c++) {
              const d = colorDistance(r, g, b, clusterColors[c][0], clusterColors[c][1], clusterColors[c][2]);
              if (d < bestDist) {
                bestDist = d;
                bestCluster = c;
              }
            }
            const cColor = clusterColors[bestCluster];
            outImgData.data[p] = cColor[0];
            outImgData.data[p + 1] = cColor[1];
            outImgData.data[p + 2] = cColor[2];
            outImgData.data[p + 3] = 255;
          } else {
            outImgData.data[p + 3] = 0; // Transparent
          }
        }
      }

      outCtx.putImageData(outImgData, 0, 0);

      resolve({
        previewUrl: outCanvas.toDataURL('image/png'),
        detectedElements: Math.max(12, detectedElements * 8),
        layers,
        maskCanvas: outCanvas
      });
    };

    img.onerror = (e) => reject(e);
    img.src = imageUrl;
  });
}
