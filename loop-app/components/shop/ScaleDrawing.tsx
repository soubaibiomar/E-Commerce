import type { Size } from '@/lib/shop/sheet';

// ISO/IEC 7810 ID-1, the size of every bank card.
const CARD = { width: 85.6, height: 53.98 };

/** Both shapes share one unit, 1 = 1 mm, so the proportion is real. */
export default function ScaleDrawing({ name, size }: { name: string; size: Size }) {
  const gap = Math.max(size.width, CARD.width) * 0.16;
  const inner = size.width + gap + CARD.width;
  const high = Math.max(size.height, CARD.height);
  const font = Math.max(inner, high * 0.9) * 0.055;
  const pad = font * 2.4;
  const mm = (n: number) => `${Number(n.toFixed(2))} mm`;
  const floor = pad + high;
  const line = { fill: 'none', stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' as const };
  return (
    <figure className="scale">
      <svg viewBox={`0 0 ${inner + pad * 2.8} ${high + pad * 2.4}`} role="img" aria-label={`${name}, ${mm(size.width)} wide and ${mm(size.height)} high, drawn beside a bank card at the same scale.`}>
        <g transform={`translate(${pad * 2.3},0)`} fontSize={font} fill="currentColor">
          <rect x={0} y={floor - size.height} width={size.width} height={size.height} rx={Math.min(size.width, size.height) * 0.09} {...line} strokeWidth={2.5} />
          <text x={size.width / 2} y={floor + font * 1.5} textAnchor="middle">{mm(size.width)}</text>
          <text x={-font * 0.6} y={floor - size.height / 2} textAnchor="end" dominantBaseline="middle">{mm(size.height)}</text>
          <g transform={`translate(${size.width + gap},${floor - CARD.height})`}>
            <rect width={CARD.width} height={CARD.height} rx={3.18} {...line} strokeWidth={1.5} strokeDasharray="6 5" />
            <rect x={9} y={17} width={12} height={9.5} rx={1.6} {...line} strokeWidth={1.2} />
            <text x={CARD.width / 2} y={CARD.height + font * 1.5} textAnchor="middle">Bank card</text>
          </g>
        </g>
      </svg>
      <figcaption>{size.part ? `Size ${size.part}` : 'Size'} from the product sheet, {mm(size.depth)} deep.</figcaption>
    </figure>
  );
}
