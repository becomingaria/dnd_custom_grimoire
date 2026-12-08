export interface WorkDie {
    sides: number
    value: number
    /** Part of a matching pair: counts twice. */
    doubled?: boolean
    /** Not counted (advantage loser, Dreamtime 1s and 2s). */
    dropped?: boolean
}

interface RollWorkProps {
    dice: WorkDie[]
    modifier?: number
    /** Extra flat bonus with its own label, e.g. Conviction +10. */
    bonus?: { label: string; value: number }
    total: number
    /** Word for dice that don't count ("dropped", "discarded"). */
    droppedLabel?: string
    /** Keep the dropped-dice line's room even when nothing was dropped. */
    reserveDropped?: boolean
}

const BOX = "space-y-1 rounded-lg border border-grimoire-border/50 bg-grimoire-bg/40 px-2.5 py-2"
// Fixed line heights, so the empty outline and the filled box are the same size.
const LINE = "flex min-h-[22px] flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-xs"
const DROPPED_LINE = "min-h-[17px] font-mono text-[11px] text-grimoire-text-faint"

/**
 * The sum box's empty outline, shown before the dice land so it doesn't pop in.
 * `withDropped` also keeps room for the dropped-dice line.
 */
export function RollWorkPlaceholder({ withDropped }: { withDropped?: boolean }) {
    return (
        <div className={BOX} aria-hidden='true'>
            <p className={LINE} />
            {withDropped && <p className={DROPPED_LINE} />}
        </div>
    )
}

type Term =
    | { kind: "pair"; value: number; points: number }
    | { kind: "single"; value: number; points: number }

/**
 * The arithmetic behind a roll, one term per pair or single die:
 *   (5+5)×2 = 20  +  4  +  3  = 27
 */
export default function RollWork({
    dice,
    modifier = 0,
    bonus,
    total,
    droppedLabel = "not counted",
    reserveDropped,
}: RollWorkProps) {
    const terms: Term[] = []

    // Pairs first, largest first: group doubled dice by die type and face.
    const doubled = new Map<string, WorkDie[]>()
    for (const d of dice) {
        if (d.dropped || !d.doubled) continue
        const key = `${d.sides}:${d.value}`
        doubled.set(key, [...(doubled.get(key) ?? []), d])
    }
    const pairGroups = [...doubled.values()].sort((a, b) => b[0].value - a[0].value)
    for (const group of pairGroups) {
        for (let i = 0; i + 1 < group.length; i += 2) {
            terms.push({ kind: "pair", value: group[i].value, points: group[i].value * 4 })
        }
        // A doubled die without a partner shouldn't happen; count it as a double anyway.
        if (group.length % 2) {
            const v = group[group.length - 1].value
            terms.push({ kind: "single", value: v, points: v * 2 })
        }
    }

    const singles = dice
        .filter((d) => !d.dropped && !d.doubled)
        .map((d) => d.value)
        .sort((a, b) => b - a)
    for (const v of singles) terms.push({ kind: "single", value: v, points: v })

    const dropped = dice.filter((d) => d.dropped).map((d) => d.value)

    const pieces: React.ReactNode[] = terms.map((t, i) =>
        t.kind === "pair" ? (
            <span
                key={i}
                className='inline-flex items-center gap-1 rounded-md border border-grimoire-accent/50 bg-grimoire-accent/10 px-1.5 py-0.5 text-grimoire-accent-light'
                title={`Pair of ${t.value}s: (${t.value} + ${t.value}) × 2`}
            >
                ({t.value}+{t.value})×2
                <span className='text-grimoire-text-faint'>=</span>
                <strong>{t.points}</strong>
            </span>
        ) : (
            <span key={i} className='text-grimoire-text-base'>
                {t.points}
            </span>
        ),
    )
    if (pieces.length === 0) pieces.push(<span key='none' className='text-grimoire-text-faint'>0</span>)
    if (modifier) {
        pieces.push(
            <span key='mod' className='text-grimoire-text-muted' title='Modifier'>
                {Math.abs(modifier)}
                <span className='ml-0.5 font-rajdhani text-[10px] uppercase tracking-wider text-grimoire-text-faint'>mod</span>
            </span>,
        )
    }
    if (bonus) {
        pieces.push(
            <span key='bonus' className='text-purple-300' title={bonus.label}>
                {bonus.value}
                <span className='ml-0.5 font-rajdhani text-[10px] uppercase tracking-wider text-purple-300/70'>{bonus.label}</span>
            </span>,
        )
    }

    return (
        <div className={BOX}>
            <p className={LINE}>
                {pieces.map((p, i) => (
                    <span key={i} className='inline-flex items-center gap-1.5'>
                        {i > 0 && (
                            <span className='text-grimoire-text-faint'>
                                {modifier < 0 && i === terms.length ? "−" : "+"}
                            </span>
                        )}
                        {p}
                    </span>
                ))}
                <span className='text-grimoire-text-faint'>=</span>
                <strong className='text-sm text-grimoire-text-base'>{total}</strong>
            </p>
            {dropped.length === 0 && reserveDropped && <p className={DROPPED_LINE} />}
            {dropped.length > 0 && (
                <p className={DROPPED_LINE}>
                    {droppedLabel}: <span className='line-through'>{dropped.join(", ")}</span>
                </p>
            )}
        </div>
    )
}
