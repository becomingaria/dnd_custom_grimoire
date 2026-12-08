import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Dices, Minus, Plus, Sparkles, X } from "lucide-react"
import DieFace, { DieShape } from "./DieFace"
import RollWork, { RollWorkPlaceholder } from "./RollWork"
import RollingDice, { ROLL_MS } from "./RollingDice"
import { useDiceTray } from "@/context/DiceTrayContext"
import { useConviction } from "@/hooks/useConviction"
import {
    DIE_SIDES,
    isSingleD20,
    poolNotation,
    rollPool,
    type Advantage,
    type DicePool,
    type DieSides,
    type PoolRoll,
} from "@/lib/dice"
import { ADJUST_BONUS, ADJUST_COST, applyDoubles, canAdjustRoll } from "@/lib/conviction"

const MAX_PER_DIE = 50

/** Conviction casting only uses d6s (and d12s for Blood Magic). */
const CONVICTION_DICE: readonly DieSides[] = [6, 12]

export default function DiceRoller() {
    const { convictionEnabled, addHistory } = useDiceTray()
    const conviction = useConviction()
    const [pool, setPool] = useState<DicePool>({})
    const [modifier, setModifier] = useState(0)
    const [advantage, setAdvantage] = useState<Advantage>("normal")
    const [result, setResult] = useState<
        (PoolRoll & { adjusted?: boolean }) | null
    >(null)
    const [adjustError, setAdjustError] = useState<string | null>(null)
    const [rolling, setRolling] = useState<number[] | null>(null)

    const dieCount = DIE_SIDES.reduce((n, s) => n + (pool[s] ?? 0), 0)
    const singleD20 = isSingleD20(pool)
    // Advantage/disadvantage drops a d20: keep a line for it in the sum box.
    const withDropped = singleD20 && advantage !== "normal"
    const pickable = convictionEnabled ? CONVICTION_DICE : DIE_SIDES

    // Turning Conviction on drops any dice it doesn't use from the pool.
    useEffect(() => {
        if (!convictionEnabled) return
        setPool((p) => {
            const kept: DicePool = {}
            for (const s of CONVICTION_DICE) if (p[s]) kept[s] = p[s]
            return Object.keys(kept).length === Object.keys(p).length ? p : kept
        })
        setAdvantage("normal")
    }, [convictionEnabled])

    function change(sides: DieSides, delta: number) {
        setPool((p) => {
            const next = Math.min(MAX_PER_DIE, Math.max(0, (p[sides] ?? 0) + delta))
            const copy = { ...p }
            if (next) copy[sides] = next
            else delete copy[sides]
            return copy
        })
    }

    async function roll() {
        if (!dieCount || rolling) return
        setResult(null)
        setAdjustError(null)
        setRolling(
            DIE_SIDES.flatMap((s) => Array.from({ length: pool[s] ?? 0 }, () => s as number)),
        )
        await new Promise((r) => setTimeout(r, ROLL_MS))
        setRolling(null)
        const plain = rollPool(pool, modifier, singleD20 ? advantage : "normal")
        // Under Conviction, matching pairs count double.
        const r = convictionEnabled ? applyDoubles(plain) : plain
        const pairs = r.dice.filter((d) => d.doubled).length / 2
        setResult(r)
        addHistory({
            label:
                r.notation +
                (singleD20 && advantage !== "normal"
                    ? advantage === "advantage"
                        ? " (adv)"
                        : " (dis)"
                    : "") +
                (pairs ? ` · ${pairs} double${pairs > 1 ? "s" : ""}` : ""),
            detail: r.dice
                .map((d) =>
                    d.dropped ? `(${d.value})` : d.doubled ? `${d.value}×2` : String(d.value),
                )
                .join(", "),
            total: r.total,
        })
    }

    const hasD20 = !!result?.dice.some((d) => d.sides === 20 && !d.dropped)
    const canAdjust =
        convictionEnabled &&
        !!conviction.character &&
        hasD20 &&
        !result?.adjusted &&
        canAdjustRoll(conviction.current)

    async function adjust() {
        if (!result || !canAdjust) return
        try {
            await conviction.save(conviction.current - ADJUST_COST)
        } catch (err) {
            setAdjustError(
                `Couldn't spend Conviction: ${err instanceof Error ? err.message : "network error"}`,
            )
            return
        }
        setAdjustError(null)
        setResult({ ...result, total: result.total + ADJUST_BONUS, adjusted: true })
        addHistory({
            label: `Conviction +${ADJUST_BONUS}`,
            detail: `${result.notation}: ${result.total} → ${result.total + ADJUST_BONUS} (−${ADJUST_COST} Conviction)`,
            total: result.total + ADJUST_BONUS,
        })
    }

    return (
        <div className='space-y-4'>
            {/* Dice picker */}
            <div
                className={`grid gap-2 ${convictionEnabled ? "grid-cols-2" : "grid-cols-4 sm:grid-cols-7"}`}
            >
                {pickable.map((sides) => {
                    const count = pool[sides] ?? 0
                    return (
                        <motion.button
                            key={sides}
                            type='button'
                            onClick={() => change(sides, 1)}
                            whileTap={{ scale: 0.92 }}
                            className={[
                                "relative flex h-16 flex-col items-center justify-center gap-1 rounded-lg border font-cinzel text-xs font-bold transition-colors",
                                count
                                    ? "border-grimoire-primary/60 bg-grimoire-primary/15 text-grimoire-primary-light"
                                    : "border-grimoire-border bg-grimoire-surface text-grimoire-text-muted hover:border-grimoire-primary/40 hover:text-grimoire-text-base",
                            ].join(" ")}
                            aria-label={`Add a d${sides}`}
                        >
                            <DieShape sides={sides} className='h-7 w-7' />
                            <span className='leading-none'>d{sides === 100 ? "%" : sides}</span>
                            {count > 0 && (
                                <span className='absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-grimoire-primary px-1 font-mono text-[10px] text-white'>
                                    {count}
                                </span>
                            )}
                        </motion.button>
                    )
                })}
            </div>

            {/* Pool editor */}
            <div className='flex flex-wrap items-center gap-2'>
                {DIE_SIDES.filter((s) => pool[s]).map((sides) => (
                    <span
                        key={sides}
                        className='flex items-center gap-1 rounded-lg border border-grimoire-border bg-grimoire-surface px-1 py-0.5 font-mono text-sm text-grimoire-text-base'
                    >
                        <StepButton label={`One fewer d${sides}`} onClick={() => change(sides, -1)}>
                            <Minus size={12} />
                        </StepButton>
                        {pool[sides]}d{sides}
                        <StepButton label={`One more d${sides}`} onClick={() => change(sides, 1)}>
                            <Plus size={12} />
                        </StepButton>
                    </span>
                ))}

                <span className='flex items-center gap-1 rounded-lg border border-grimoire-border bg-grimoire-surface px-1 py-0.5 font-mono text-sm text-grimoire-text-base'>
                    <StepButton label='Decrease modifier' onClick={() => setModifier((m) => m - 1)}>
                        <Minus size={12} />
                    </StepButton>
                    <span className='flex min-w-12 flex-col items-center leading-none'>
                        {modifier >= 0 ? `+${modifier}` : modifier}
                        <span className='mt-0.5 font-rajdhani text-[9px] uppercase tracking-wider text-grimoire-text-faint'>
                            modifier
                        </span>
                    </span>
                    <StepButton label='Increase modifier' onClick={() => setModifier((m) => m + 1)}>
                        <Plus size={12} />
                    </StepButton>
                </span>

                {(dieCount > 0 || modifier !== 0) && (
                    <button
                        type='button'
                        onClick={() => {
                            setPool({})
                            setModifier(0)
                            setAdvantage("normal")
                        }}
                        className='flex items-center gap-1 rounded-lg px-2 py-1 font-rajdhani text-xs text-grimoire-text-faint hover:text-grimoire-text-base'
                    >
                        <X size={12} /> Clear
                    </button>
                )}
            </div>

            {singleD20 && (
                <div className='flex gap-1 rounded-lg border border-grimoire-border bg-grimoire-surface p-1 font-rajdhani text-xs'>
                    {(["disadvantage", "normal", "advantage"] as const).map((a) => (
                        <button
                            key={a}
                            type='button'
                            onClick={() => setAdvantage(a)}
                            className={[
                                "flex-1 rounded-md px-2 py-1 capitalize transition-colors",
                                advantage === a
                                    ? "bg-grimoire-primary/20 text-grimoire-primary-light"
                                    : "text-grimoire-text-muted hover:text-grimoire-text-base",
                            ].join(" ")}
                        >
                            {a}
                        </button>
                    ))}
                </div>
            )}

            <motion.button
                type='button'
                onClick={() => void roll()}
                disabled={!dieCount || !!rolling}
                whileTap={{ scale: 0.97 }}
                className='btn-primary flex w-full items-center justify-center gap-2 py-2.5'
            >
                <Dices size={16} />
                {dieCount
                    ? `Roll ${poolNotation(pool, modifier)}`
                    : "Tap dice to add them"}
            </motion.button>

            {/* Result: always the same card, so the tray doesn't jump between
                empty, rolling and rolled. */}
            <div
                className='space-y-3 rounded-xl border border-grimoire-border bg-grimoire-surface/60 p-3'
                aria-live='polite'
            >
                <div className='flex items-baseline justify-between gap-3'>
                    <span className='flex-1 font-rajdhani text-sm text-grimoire-text-muted'>
                        {result ? result.notation : rolling ? "Rolling…" : "No roll yet"}
                    </span>
                    {result ? (
                        <motion.span
                            key={`${result.total}-${result.adjusted}`}
                            initial={{ scale: 1.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className='font-cinzel text-4xl font-bold text-grimoire-text-base text-glow'
                        >
                            {result.total}
                        </motion.span>
                    ) : (
                        <span className='font-cinzel text-4xl font-bold text-grimoire-text-faint/40'>—</span>
                    )}
                    <button
                        type='button'
                        onClick={() => {
                            setResult(null)
                            setAdjustError(null)
                        }}
                        aria-label='Clear result'
                        title='Clear result'
                        disabled={!result}
                        className={`-mr-1 flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-md text-grimoire-text-faint transition-colors hover:bg-grimoire-border/40 hover:text-grimoire-text-base ${result ? "" : "invisible"}`}
                    >
                        <X size={14} />
                    </button>
                </div>

                {/* One row of dice is always reserved. */}
                <div className='flex min-h-[64px] flex-wrap content-start gap-1.5'>
                    {rolling ? (
                        <RollingDice sides={rolling} />
                    ) : result ? (
                        result.dice.map((d, i) => (
                            <DieFace
                                key={i}
                                index={i}
                                sides={d.sides}
                                value={d.value}
                                dropped={d.dropped}
                                doubled={d.doubled}
                                size={result.dice.length > 12 ? "sm" : "md"}
                            />
                        ))
                    ) : (
                        <p className='self-center font-rajdhani text-xs text-grimoire-text-faint'>
                            Tap dice above, then Roll.
                        </p>
                    )}
                </div>

                {/* The sum box is always outlined; the sum fills it once the dice land. */}
                {result && !rolling ? (
                    <RollWork
                        dice={result.dice}
                        modifier={result.modifier}
                        bonus={
                            result.adjusted
                                ? { label: "conviction", value: ADJUST_BONUS }
                                : undefined
                        }
                        total={result.total}
                        droppedLabel='dropped'
                        reserveDropped={withDropped}
                    />
                ) : (
                    <RollWorkPlaceholder withDropped={withDropped} />
                )}

                {result && (
                    <>
                    {convictionEnabled && hasD20 && !result.adjusted && (
                        <button
                            type='button'
                            onClick={() => void adjust()}
                            disabled={!canAdjust || conviction.isSaving}
                            className='flex w-full items-center justify-center gap-2 rounded-lg border border-purple-400/40 bg-purple-500/10 py-2 font-rajdhani text-sm font-semibold text-purple-300 transition-colors hover:bg-purple-500/20 disabled:opacity-40'
                            title={
                                !conviction.character
                                    ? "Pick a character on the Cast tab first"
                                    : `Needs at least ${ADJUST_COST} Conviction`
                            }
                        >
                            <Sparkles size={14} />
                            Spend {ADJUST_COST} Conviction for +{ADJUST_BONUS}
                            {conviction.character &&
                                ` (${conviction.current} left)`}
                        </button>
                    )}
                    {adjustError && (
                        <p role='alert' className='font-rajdhani text-xs text-grimoire-danger'>
                            {adjustError}
                        </p>
                    )}
                    </>
                )}
            </div>
        </div>
    )
}

function StepButton({
    label,
    onClick,
    children,
}: {
    label: string
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <button
            type='button'
            onClick={onClick}
            aria-label={label}
            className='flex h-6 w-6 items-center justify-center rounded text-grimoire-text-muted hover:bg-grimoire-border/40 hover:text-grimoire-text-base'
        >
            {children}
        </button>
    )
}
