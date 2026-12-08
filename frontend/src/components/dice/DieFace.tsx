import { motion } from "framer-motion"

interface DieFaceProps {
    sides: number
    value: number
    /** Shown dimmed and struck through (advantage loser, Dreamtime discard). */
    dropped?: boolean
    /** Highlighted as part of a Conviction double. */
    doubled?: boolean
    /** Stagger index for the roll-in animation. */
    index?: number
    size?: "sm" | "md"
}

type Pt = readonly [number, number]

/** n points on a circle around (50, 50), the first at `startDeg` (−90 = top). */
function ring(n: number, r: number, startDeg = -90): Pt[] {
    return Array.from({ length: n }, (_, i) => {
        const a = ((startDeg + (360 / n) * i) * Math.PI) / 180
        return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as const
    })
}

const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")

interface Shape {
    /** Silhouette. */
    outline: readonly Pt[]
    /** Front face, drawn a little brighter; the number sits on it. */
    face?: readonly Pt[]
    /** Remaining visible edges. */
    edges?: readonly (readonly [Pt, Pt])[]
    /** Vertical centre of the number, as a % of the box height. */
    textY: number
}

/** Each die as seen looking straight at one face (viewBox 0 0 100 100). */
const SHAPES: Record<number, Shape> = (() => {
    // d4: tetrahedron
    const d4: Shape = { outline: [[50, 6], [95, 88], [5, 88]], textY: 63 }

    // d6: cube
    const d6: Shape = {
        outline: [[9, 9], [91, 9], [91, 91], [9, 91]],
        face: [[21, 21], [79, 21], [79, 79], [21, 79]],
        textY: 50,
    }

    // d8: octahedron, hexagon silhouette with the front triangle on alternate corners
    const hex = ring(6, 46)
    const d8: Shape = { outline: hex, face: [hex[0], hex[2], hex[4]], textY: 56 }

    // d10 (and d100): pentagonal trapezohedron, a kite with its front facet
    const d10Face: Pt[] = [[50, 4], [76, 60], [50, 74], [24, 60]]
    const d10: Shape = {
        outline: [[50, 4], [96, 57], [50, 96], [4, 57]],
        face: d10Face,
        edges: [
            [[24, 60], [4, 57]],
            [[76, 60], [96, 57]],
            [[50, 74], [50, 96]],
        ],
        textY: 52,
    }

    // d12: dodecahedron, decagon silhouette, pentagon face with a spoke per corner
    const dec = ring(10, 46)
    const pent = ring(5, 27)
    const d12: Shape = {
        outline: dec,
        face: pent,
        edges: pent.map((p, i) => [p, dec[i * 2]] as const),
        textY: 52,
    }

    // d20: icosahedron, hexagon silhouette, centre triangle joined to the rim
    const tri = ring(3, 30) // top, lower right, lower left
    const [t, r, l] = tri
    const [hT, hTR, hBR, hB, hBL, hTL] = hex
    const d20: Shape = {
        outline: hex,
        face: tri,
        edges: [
            [t, hTL], [t, hT], [t, hTR],
            [r, hTR], [r, hBR], [r, hB],
            [l, hB], [l, hBL], [l, hTL],
        ],
        textY: 55,
    }

    return { 4: d4, 6: d6, 8: d8, 10: d10, 12: d12, 20: d20, 100: d10 }
})()

/** The die's polyhedron as an outline drawing, coloured with currentColor. */
export function DieShape({ sides, className = "" }: { sides: number; className?: string }) {
    const shape = SHAPES[sides] ?? SHAPES[6]
    return (
        <svg
            viewBox='0 0 100 100'
            className={`overflow-visible ${className}`}
            aria-hidden='true'
        >
            <polygon
                points={pts(shape.outline)}
                fill='currentColor'
                fillOpacity={0.1}
                stroke='currentColor'
                strokeOpacity={0.75}
                strokeWidth={4}
                strokeLinejoin='round'
            />
            {shape.edges?.map(([a, b], i) => (
                <line
                    key={i}
                    x1={a[0]}
                    y1={a[1]}
                    x2={b[0]}
                    y2={b[1]}
                    stroke='currentColor'
                    strokeOpacity={0.4}
                    strokeWidth={2.5}
                    strokeLinecap='round'
                />
            ))}
            {shape.face && (
                <polygon
                    points={pts(shape.face)}
                    fill='currentColor'
                    fillOpacity={0.12}
                    stroke='currentColor'
                    strokeOpacity={0.5}
                    strokeWidth={2.5}
                    strokeLinejoin='round'
                />
            )}
        </svg>
    )
}

/** One rolled die, drawn as its polyhedron with the value on the front face. */
export default function DieFace({
    sides,
    value,
    dropped,
    doubled,
    index = 0,
    size = "md",
}: DieFaceProps) {
    const isCrit = sides === 20 && !dropped && (value === 20 || value === 1)
    const shape = SHAPES[sides] ?? SHAPES[6]
    const digits = String(value).length

    // Shape colour (via currentColor) and number colour.
    const [tone, number] = dropped
        ? ["text-grimoire-text-faint opacity-60", "text-grimoire-text-faint line-through"]
        : doubled
          ? ["text-grimoire-accent", "text-grimoire-accent-light"]
          : isCrit
            ? value === 20
                ? ["text-emerald-400", "text-emerald-300"]
                : ["text-grimoire-danger", "text-grimoire-danger"]
            : ["text-grimoire-primary-light", "text-grimoire-text-base"]

    const box = size === "sm" ? "h-10 w-10" : "h-[52px] w-[52px]"
    const font =
        size === "sm"
            ? digits >= 3 ? "text-[9px]" : digits === 2 ? "text-[11px]" : "text-sm"
            : digits >= 3 ? "text-[11px]" : digits === 2 ? "text-sm" : "text-base"

    return (
        <motion.div
            // Lands where the tumbling die was: fully visible, settling from a
            // slight tilt (no fade or grow, so nothing pops in).
            initial={{ rotate: index % 2 ? 14 : -14, y: -3 }}
            animate={{ rotate: 0, y: 0 }}
            transition={{
                type: "spring",
                stiffness: 380,
                damping: 14,
                delay: Math.min(index, 12) * 0.02,
            }}
            className={`flex flex-col items-center font-mono leading-none ${tone}`}
            title={`d${sides}: ${value}${doubled ? " (doubled)" : ""}${dropped ? " (not counted)" : ""}`}
        >
            <div className={`relative ${box}`}>
                <DieShape sides={sides} className='absolute inset-0 h-full w-full' />
                <span
                    className={`absolute inset-x-0 -translate-y-1/2 text-center font-bold ${font} ${number}`}
                    style={{ top: `${shape.textY}%`, textShadow: "0 1px 2px rgba(0,0,0,0.9)" }}
                >
                    {value}
                </span>
            </div>
            <span className='mt-0.5 text-[9px] text-grimoire-text-faint'>
                {doubled ? "×2" : sides === 100 ? "d%" : `d${sides}`}
            </span>
        </motion.div>
    )
}
