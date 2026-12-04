/** @param {string} [profile] */
export function propImageFilter(profile) {
  if (profile === "chest-wood") return "saturate(0.56) contrast(1.08) brightness(0.89)";
  if (profile === "potion-health") return "saturate(1.27) contrast(1.13)";
  return "none";
}

/** @param {CanvasImageSource} source @param {CanvasRenderingContext2D} context @param {number} size @param {boolean} pixel @param {string} [profile] */
export function drawPropImage(source, context, size, pixel, profile) {
  context.clearRect(0, 0, size, size);
  context.imageSmoothingEnabled = !pixel;
  context.filter = propImageFilter(profile);
  context.drawImage(source, 0, 0, size, size);
  context.filter = "none";
  if (pixel) context.putImageData(pixelate(context.getImageData(0, 0, size, size)), 0, 0);
}

/** @param {ImageData} image */
export function pixelate(image) {
  const { data, width, height } = image;
  const alpha = data.filter((_, index) => index % 4 === 3);
  for (let n = 0; n < alpha.length; n++) {
    const x = n % width, y = Math.floor(n / width), i = n * 4;
    if (alpha[n] < 128) {
      data.fill(0, i, i + 4);
      continue;
    }
    const edge = x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
      [n - 1, n + 1, n - width, n + width].some(index => alpha[index] < 128);
    const shade = edge ? 0.77 : 1.04;
    // Channel ramps keep cool metal, warm wood and saturated gems distinct.
    data[i] = Math.round((data[i] * shade + 5) / 19) * 19;
    data[i+1] = Math.round(data[i+1] * shade / 21) * 21;
    data[i+2] = Math.round((data[i+2] * shade + 4) / 23) * 23;
    data[i+3] = 255;
  }
  return image;
}
