/**
 * Multi-Game Slot OCR Engine (BGMI & ScarFall 2.0)
 * Preprocesses the cropped slot badge:
 *  - BGMI ('white-on-dark'): bright white HUD digits on dark card
 *  - ScarFall 2.0 ('dark-on-light'): dark digits on bright white/light-grey tab
 *  - 'auto': infers polarity from crop edge luminance
 * Uses border-line stripping, connected-component speck removal, tight digit
 * bounding-box normalization (~64px digit height on white paper), and
 * adaptive Otsu / PSM fallback passes for reliable 1-25 slot recognition.
 */
window.BgmiOcrEngine = (function () {
  let digitWorker = null;
  let digitInitPromise = null;
  let currentPsm = '7';
  let isRecognizing = false;

  const cropCanvas = document.createElement('canvas');
  const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });

  const cleanCanvas = document.createElement('canvas');
  const cleanCtx = cleanCanvas.getContext('2d', { willReadFrequently: true });

  const procCanvas = document.createElement('canvas');
  const procCtx = procCanvas.getContext('2d', { willReadFrequently: true });

  const fallbackCanvas = document.createElement('canvas');
  const fallbackCtx = fallbackCanvas.getContext('2d', { willReadFrequently: true });

  async function ensureWorker(onProgress) {
    if (digitWorker) return digitWorker;
    if (digitInitPromise) return digitInitPromise;

    digitInitPromise = (async () => {
      if (typeof Tesseract === 'undefined') {
        throw new Error('Tesseract.js library failed to load');
      }
      const w = await Tesseract.createWorker('eng', 1, {
        workerPath: '/vendor/tesseract/worker.min.js',
        corePath: '/vendor/tesseract-core',
        langPath: '/tessdata',
        workerBlobURL: false,
        logger: (m) => {
          if (onProgress && m && m.status) onProgress(m);
        }
      });

      await w.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: '7',
        classify_bln_numeric_mode: '1'
      });
      currentPsm = '7';

      digitWorker = w;
      return digitWorker;
    })();

    try {
      return await digitInitPromise;
    } catch (err) {
      digitInitPromise = null;
      throw err;
    }
  }

  function inferPolarityFromRing(lums, sw, sh) {
    let sum = 0;
    let count = 0;
    const marginX = Math.max(1, Math.min(3, Math.floor(sw * 0.14)));
    const marginY = Math.max(1, Math.min(3, Math.floor(sh * 0.14)));

    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const isRing = x < marginX || x >= sw - marginX || y < marginY || y >= sh - marginY;
        if (!isRing) continue;
        sum += lums[y * sw + x];
        count += 1;
      }
    }

    const avgLum = count > 0 ? sum / count : 100;
    return avgLum >= 135 ? 'dark-on-light' : 'white-on-dark';
  }

  function computeOtsuThreshold(lums) {
    const hist = new Int32Array(256);
    const total = lums.length;
    for (let i = 0; i < total; i += 1) {
      const bin = Math.max(0, Math.min(255, Math.round(lums[i])));
      hist[bin] += 1;
    }

    let sum = 0;
    for (let t = 0; t < 256; t += 1) sum += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let threshold = 128;

    for (let t = 0; t < 256; t += 1) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;

      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const betweenVar = wB * wF * (mB - mF) * (mB - mF);
      if (betweenVar > maxVar) {
        maxVar = betweenVar;
        threshold = t;
      }
    }

    return threshold;
  }

  /**
   * Extract connected components and remove:
   *  1) Elongated HUD frame/border bars hugging the crop edges
   *  2) Tiny isolated noise specks that poison single/double-digit OCR
   * Returns kept component union bounding box + foreground pixel count.
   */
  function cleanComponentsAndGetBounds(mask, sw, sh) {
    const total = sw * sh;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    const components = [];

    for (let start = 0; start < total; start += 1) {
      if (mask[start] !== 1 || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      const pixels = [];
      let minX = sw;
      let maxX = -1;
      let minY = sh;
      let maxY = -1;

      while (head < tail) {
        const idx = queue[head++];
        pixels.push(idx);
        const x = idx % sw;
        const y = (idx - x) / sw;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (x > 0) {
          const n = idx - 1;
          if (mask[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (x + 1 < sw) {
          const n = idx + 1;
          if (mask[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y > 0) {
          const n = idx - sw;
          if (mask[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y + 1 < sh) {
          const n = idx + sw;
          if (mask[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
        }
      }

      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const touchesLeft = minX === 0;
      const touchesRight = maxX === sw - 1;
      const touchesTop = minY === 0;
      const touchesBottom = maxY === sh - 1;

      const thinEdgeMaxX = Math.max(2, Math.floor(sw * 0.1));
      const thinEdgeMaxY = Math.max(2, Math.floor(sh * 0.1));

      // Only strip true border bars/frames (spanning >= 80% of an axis while thin, or full outer frame)
      const isVerticalBar = (touchesLeft || touchesRight) && w <= thinEdgeMaxX && h >= Math.floor(sh * 0.82);
      const isHorizontalBar = (touchesTop || touchesBottom) && h <= thinEdgeMaxY && w >= Math.floor(sw * 0.72);
      const isOuterFrame = touchesLeft && touchesRight && touchesTop && touchesBottom && pixels.length < total * 0.45;

      if (isVerticalBar || isHorizontalBar || isOuterFrame) {
        for (let i = 0; i < pixels.length; i += 1) mask[pixels[i]] = 0;
        continue;
      }

      components.push({ pixels, area: pixels.length, minX, maxX, minY, maxY, w, h });
    }

    if (!components.length) {
      return { fgPixels: 0, box: null };
    }

    // Find dominant digit component area (preferring reasonably tall strokes)
    let refArea = 0;
    for (let i = 0; i < components.length; i += 1) {
      const c = components[i];
      if (c.h >= Math.max(4, Math.floor(sh * 0.2)) && c.area > refArea) {
        refArea = c.area;
      }
    }
    if (refArea === 0) {
      for (let i = 0; i < components.length; i += 1) {
        if (components[i].area > refArea) refArea = components[i].area;
      }
    }

    const minAreaKeep = Math.max(4, Math.floor(refArea * 0.08));
    const minHeightKeep = Math.max(4, Math.floor(sh * 0.18));

    let fgPixels = 0;
    let bx0 = sw;
    let by0 = sh;
    let bx1 = -1;
    let by1 = -1;

    for (let i = 0; i < components.length; i += 1) {
      const c = components[i];
      const keep = c.area >= minAreaKeep && c.h >= minHeightKeep;
      if (!keep) {
        for (let j = 0; j < c.pixels.length; j += 1) mask[c.pixels[j]] = 0;
        continue;
      }
      fgPixels += c.area;
      if (c.minX < bx0) bx0 = c.minX;
      if (c.minY < by0) by0 = c.minY;
      if (c.maxX > bx1) bx1 = c.maxX;
      if (c.maxY > by1) by1 = c.maxY;
    }

    if (fgPixels === 0 || bx1 < bx0 || by1 < by0) {
      return { fgPixels: 0, box: null };
    }

    return {
      fgPixels,
      box: { x: bx0, y: by0, w: bx1 - bx0 + 1, h: by1 - by0 + 1 }
    };
  }

  function buildBinaryCanvas(lums, spreads, sw, sh, polarity, mode, whiteThreshold, darkThreshold, targetCanvas, targetCtx) {
    const totalPixels = sw * sh;
    const mask = new Uint8Array(totalPixels);

    if (mode === 'otsu') {
      const otsu = computeOtsuThreshold(lums);
      if (polarity === 'dark-on-light') {
        const thresh = Math.min(185, Math.max(70, otsu));
        for (let p = 0; p < totalPixels; p += 1) {
          mask[p] = (lums[p] <= thresh && spreads[p] <= 125) ? 1 : 0;
        }
      } else {
        const thresh = Math.max(105, Math.min(225, otsu));
        for (let p = 0; p < totalPixels; p += 1) {
          mask[p] = (lums[p] >= thresh && spreads[p] <= 125) ? 1 : 0;
        }
      }
    } else {
      for (let p = 0; p < totalPixels; p += 1) {
        if (polarity === 'dark-on-light') {
          mask[p] = (lums[p] <= darkThreshold && spreads[p] <= 95) ? 1 : 0;
        } else {
          mask[p] = (lums[p] >= whiteThreshold && spreads[p] <= 95) ? 1 : 0;
        }
      }
    }

    const cleaned = cleanComponentsAndGetBounds(mask, sw, sh);
    const fgRatio = cleaned.fgPixels / Math.max(1, totalPixels);

    if (cleanCanvas.width !== sw || cleanCanvas.height !== sh) {
      cleanCanvas.width = sw;
      cleanCanvas.height = sh;
    }

    const outImg = cleanCtx.createImageData(sw, sh);
    const outData = outImg.data;
    for (let p = 0; p < totalPixels; p += 1) {
      const i = p * 4;
      const v = mask[p] === 1 ? 0 : 255;
      outData[i] = v;
      outData[i + 1] = v;
      outData[i + 2] = v;
      outData[i + 3] = 255;
    }
    cleanCtx.putImageData(outImg, 0, 0);

    const pad = 22;
    const box = cleaned.box || { x: 0, y: 0, w: sw, h: sh };
    const desiredDigitH = 64;
    const scale = Math.max(2, Math.min(6, Math.round(desiredDigitH / Math.max(8, box.h))));
    const drawW = Math.max(24, box.w * scale);
    const drawH = Math.max(24, box.h * scale);
    const targetW = drawW + pad * 2;
    const targetH = drawH + pad * 2;

    if (targetCanvas.width !== targetW || targetCanvas.height !== targetH) {
      targetCanvas.width = targetW;
      targetCanvas.height = targetH;
    }

    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(0, 0, targetW, targetH);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(cleanCanvas, box.x, box.y, box.w, box.h, pad, pad, drawW, drawH);

    return {
      canvas: targetCanvas,
      fgRatio,
      whiteRatio: fgRatio,
      polarity,
      hasDigits: Boolean(cleaned.box) && fgRatio >= 0.008 && fgRatio <= 0.72
    };
  }

  function extractCropMetrics(sourceElement, box) {
    const srcW = sourceElement.videoWidth || sourceElement.naturalWidth || sourceElement.width;
    const srcH = sourceElement.videoHeight || sourceElement.naturalHeight || sourceElement.height;
    if (!srcW || !srcH) return null;

    const sx = Math.max(0, Math.floor(box.x * srcW));
    const sy = Math.max(0, Math.floor(box.y * srcH));
    const sw = Math.max(8, Math.min(srcW - sx, Math.floor(box.width * srcW)));
    const sh = Math.max(8, Math.min(srcH - sy, Math.floor(box.height * srcH)));

    if (cropCanvas.width !== sw || cropCanvas.height !== sh) {
      cropCanvas.width = sw;
      cropCanvas.height = sh;
    }

    cropCtx.clearRect(0, 0, sw, sh);
    cropCtx.drawImage(sourceElement, sx, sy, sw, sh, 0, 0, sw, sh);

    const imgData = cropCtx.getImageData(0, 0, sw, sh);
    const data = imgData.data;
    const totalPixels = sw * sh;
    const lums = new Float32Array(totalPixels);
    const spreads = new Uint8Array(totalPixels);

    let minLum = 255;
    let maxLum = 0;

    for (let p = 0; p < totalPixels; p += 1) {
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lums[p] = lum;
      spreads[p] = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }

    return { sw, sh, lums, spreads, minLum, maxLum };
  }

  function preprocess(sourceElement, box, optionsOrThreshold = {}, scaleArg = 3) {
    const opts = typeof optionsOrThreshold === 'number'
      ? { whiteThreshold: optionsOrThreshold, scale: scaleArg }
      : (optionsOrThreshold || {});

    const whiteThreshold = opts.whiteThreshold ?? 190;
    const darkThreshold = opts.darkThreshold ?? 130;
    const requestedPolarity = opts.polarity || 'white-on-dark';

    const metrics = extractCropMetrics(sourceElement, box);
    if (!metrics) return null;

    const resolvedPolarity = requestedPolarity === 'auto'
      ? inferPolarityFromRing(metrics.lums, metrics.sw, metrics.sh)
      : requestedPolarity;

    let res = buildBinaryCanvas(
      metrics.lums,
      metrics.spreads,
      metrics.sw,
      metrics.sh,
      resolvedPolarity,
      'threshold',
      whiteThreshold,
      darkThreshold,
      procCanvas,
      procCtx
    );

    // If fixed threshold finds nothing or solid blob and crop has contrast, auto-fallback to Otsu preview
    if (!res.hasDigits && (metrics.maxLum - metrics.minLum) >= 35) {
      res = buildBinaryCanvas(
        metrics.lums,
        metrics.spreads,
        metrics.sw,
        metrics.sh,
        resolvedPolarity,
        'otsu',
        whiteThreshold,
        darkThreshold,
        procCanvas,
        procCtx
      );
    }

    return res;
  }

  function parseSlotCandidate(result, minSlot, maxSlot) {
    const rawText = (result && result.data && result.data.text ? result.data.text : '').replace(/\D+/g, '');
    const confidence = Math.round((result && result.data && result.data.confidence) || 0);
    let slot = null;

    if (rawText.length >= 1 && rawText.length <= 2) {
      const num = Number(rawText);
      if (Number.isInteger(num) && num >= minSlot && num <= maxSlot) {
        slot = num;
      }
    }
    return { slot, confidence, rawText };
  }

  async function runPass(worker, canvas, psm, minSlot, maxSlot) {
    if (currentPsm !== psm) {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      currentPsm = psm;
    }
    const result = await worker.recognize(canvas);
    return parseSlotCandidate(result, minSlot, maxSlot);
  }

  async function recognize(sourceElement, ocrBox, options = {}) {
    if (isRecognizing) return null;
    isRecognizing = true;
    const start = performance.now();

    try {
      const minSlot = options.minSlot ?? 1;
      const maxSlot = options.maxSlot ?? 25;
      const minConfidence = options.minConfidence ?? 40;
      const whiteThreshold = options.whiteThreshold ?? 190;
      const darkThreshold = options.darkThreshold ?? 130;
      const requestedPolarity = options.polarity || 'white-on-dark';

      const metrics = extractCropMetrics(sourceElement, ocrBox);
      if (!metrics) {
        return {
          slot: null,
          confidence: 0,
          rawText: '',
          elapsedMs: 0,
          whiteRatio: 0,
          polarity: requestedPolarity,
          canvas: null
        };
      }

      const resolvedPolarity = requestedPolarity === 'auto'
        ? inferPolarityFromRing(metrics.lums, metrics.sw, metrics.sh)
        : requestedPolarity;

      const primary = buildBinaryCanvas(
        metrics.lums,
        metrics.spreads,
        metrics.sw,
        metrics.sh,
        resolvedPolarity,
        'threshold',
        whiteThreshold,
        darkThreshold,
        procCanvas,
        procCtx
      );

      const hasContrast = (metrics.maxLum - metrics.minLum) >= 32;
      const otsuPrep = hasContrast
        ? buildBinaryCanvas(
          metrics.lums,
          metrics.spreads,
          metrics.sw,
          metrics.sh,
          resolvedPolarity,
          'otsu',
          whiteThreshold,
          darkThreshold,
          fallbackCanvas,
          fallbackCtx
        )
        : null;

      if (!primary.hasDigits && (!otsuPrep || !otsuPrep.hasDigits)) {
        return {
          slot: null,
          confidence: 0,
          rawText: '',
          elapsedMs: Math.round(performance.now() - start),
          whiteRatio: primary.fgRatio,
          polarity: resolvedPolarity,
          canvas: primary.canvas
        };
      }

      const w = await ensureWorker(options.onProgress);
      let best = { slot: null, confidence: 0, rawText: '', canvas: primary.canvas, fgRatio: primary.fgRatio };

      const accept = (cand, prepObj) => {
        if (cand.slot !== null && cand.confidence >= minConfidence) {
          return true;
        }
        if (cand.slot !== null && cand.confidence > best.confidence) {
          best = { ...cand, canvas: prepObj.canvas, fgRatio: prepObj.fgRatio };
        } else if (!best.rawText && cand.rawText) {
          best = { ...best, rawText: cand.rawText, confidence: Math.max(best.confidence, cand.confidence) };
        }
        return false;
      };

      // Pass 1: Primary threshold + PSM 8 (single word - best for isolated 1-25 slot numbers)
      if (primary.hasDigits) {
        const c1 = await runPass(w, primary.canvas, '8', minSlot, maxSlot);
        if (accept(c1, primary) && c1.confidence >= 70) {
          return {
            slot: c1.slot,
            confidence: c1.confidence,
            rawText: c1.rawText,
            elapsedMs: Math.round(performance.now() - start),
            whiteRatio: primary.fgRatio,
            polarity: resolvedPolarity,
            canvas: primary.canvas
          };
        }

        // Pass 2: Primary threshold + PSM 7 (single text line)
        const c2 = await runPass(w, primary.canvas, '7', minSlot, maxSlot);
        if (accept(c2, primary) && c2.confidence >= 70) {
          return {
            slot: c2.slot,
            confidence: c2.confidence,
            rawText: c2.rawText,
            elapsedMs: Math.round(performance.now() - start),
            whiteRatio: primary.fgRatio,
            polarity: resolvedPolarity,
            canvas: primary.canvas
          };
        }
      }

      // Pass 3: Adaptive Otsu threshold + PSM 8 & 7 (rescues dimmed/anti-aliased strokes like "11")
      if (otsuPrep && otsuPrep.hasDigits) {
        const c3 = await runPass(w, otsuPrep.canvas, '8', minSlot, maxSlot);
        if (accept(c3, otsuPrep) && c3.confidence >= 70) {
          return {
            slot: c3.slot,
            confidence: c3.confidence,
            rawText: c3.rawText,
            elapsedMs: Math.round(performance.now() - start),
            whiteRatio: otsuPrep.fgRatio,
            polarity: resolvedPolarity,
            canvas: otsuPrep.canvas
          };
        }

        const c4 = await runPass(w, otsuPrep.canvas, '7', minSlot, maxSlot);
        if (accept(c4, otsuPrep) && c4.confidence >= 70) {
          return {
            slot: c4.slot,
            confidence: c4.confidence,
            rawText: c4.rawText,
            elapsedMs: Math.round(performance.now() - start),
            whiteRatio: otsuPrep.fgRatio,
            polarity: resolvedPolarity,
            canvas: otsuPrep.canvas
          };
        }
      }

      return {
        slot: best.confidence >= minConfidence ? best.slot : null,
        confidence: best.confidence,
        rawText: best.rawText,
        elapsedMs: Math.round(performance.now() - start),
        whiteRatio: best.fgRatio,
        polarity: resolvedPolarity,
        canvas: best.canvas
      };
    } finally {
      isRecognizing = false;
    }
  }

  return {
    ensureWorker,
    preprocess,
    recognize
  };
})();
