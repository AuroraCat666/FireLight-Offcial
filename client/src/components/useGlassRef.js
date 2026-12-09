import { useEffect, useRef } from 'react';

const svgNamespace = 'http://www.w3.org/2000/svg';
let nextFilterId = 0;

function svgElement(name, attributes) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function displacementMap(width, height, radius, band, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(width, 320);
  canvas.height = Math.min(height, 216);
  const context = canvas.getContext('2d');
  const image = context.createImageData(canvas.width, canvas.height);
  const halfWidth = width / 2;
  const halfHeight = height / 2;

  for (let row = 0; row < canvas.height; row++) {
    const y = (row + 0.5) * height / canvas.height - halfHeight;
    const edgeY = Math.abs(y) - halfHeight + radius;
    for (let column = 0; column < canvas.width; column++) {
      const x = (column + 0.5) * width / canvas.width - halfWidth;
      const edgeX = Math.abs(x) - halfWidth + radius;
      const cornerX = Math.max(edgeX, 0);
      const cornerY = Math.max(edgeY, 0);
      const cornerLength = Math.hypot(cornerX, cornerY);
      const depth = radius - cornerLength - Math.min(Math.max(edgeX, edgeY), 0);
      const index = (row * canvas.width + column) * 4;
      image.data[index] = 128;
      image.data[index + 1] = 128;
      image.data[index + 3] = 255;
      if (depth <= 0 || depth >= band) continue;

      // Refract along the rounded rectangle normal. The surface meets the flat
      // center with zero slope. Taper the outer pixel to keep sampling inside.
      const t = depth / band;
      const incident = Math.atan(2.4 * (1 - t) ** 2);
      const refracted = Math.asin(Math.sin(incident) / 1.48);
      const shift = Math.min(scale / 2, band * 0.78 * Math.tan(incident - refracted));
      const strength = 255 * shift * Math.min(depth / 2.5, 1) / scale;
      const normalX = Math.sign(x) * (cornerLength ? cornerX / cornerLength : +(edgeX > edgeY));
      const normalY = Math.sign(y) * (cornerLength ? cornerY / cornerLength : +(edgeY >= edgeX));
      image.data[index] = 128 - normalX * strength;
      image.data[index + 1] = 128 - normalY * strength;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export default function useGlassRef() {
  const ref = useRef(null);

  useEffect(() => {
    const target = ref.current;
    if (!target || !/Chrome\/\d/.test(navigator.userAgent) ||
      !CSS.supports('backdrop-filter', 'url("#glass")')) return;

    const id = 'firelight-lens-' + ++nextFilterId;
    const filter = svgElement('filter', {
      id, x: '0%', y: '0%', width: '100%', height: '100%',
      'color-interpolation-filters': 'sRGB',
    });
    const map = svgElement('feImage', {
      x: '0%', y: '0%', width: '100%', height: '100%',
      preserveAspectRatio: 'none', result: 'edge-map',
    });
    const displacement = svgElement('feDisplacementMap', {
      in: 'SourceGraphic', in2: 'edge-map', xChannelSelector: 'R', yChannelSelector: 'G',
    });
    filter.append(map, displacement);
    const svg = svgElement('svg', { class: 'firelight-optics', 'aria-hidden': 'true', width: 0, height: 0 });
    svg.append(filter);
    document.body.append(svg);
    const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
    const observer = new ResizeObserver(updateFilter);

    function updateFilter() {
      const width = target.offsetWidth;
      const height = target.offsetHeight;
      if (!width || !height || reducedTransparency.matches) {
        target.style.removeProperty('--lens-refraction');
        return;
      }

      const radius = Math.min(parseFloat(getComputedStyle(target).borderTopRightRadius) || 0, width / 2, height / 2);
      const edge = Math.min(20, Math.max(8, radius * 0.65), width / 4, height / 3);
      const scale = Math.min(22, edge * 1.25);
      map.setAttribute('href', displacementMap(width, height, radius, edge, scale));
      displacement.setAttribute('scale', scale);
      target.style.setProperty('--lens-refraction', 'url("#' + id + '")');
    }

    observer.observe(target);
    reducedTransparency.addEventListener('change', updateFilter);
    return () => {
      observer.disconnect();
      reducedTransparency.removeEventListener('change', updateFilter);
      target.style.removeProperty('--lens-refraction');
      svg.remove();
    };
  }, []);

  return ref;
}
