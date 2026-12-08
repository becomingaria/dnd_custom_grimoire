import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { motion } from "framer-motion"
import {
    AlertTriangle,
    Droplet,
    Minus,
    Moon,
    Pencil,
    Plus,
    RotateCcw,
    Sparkles,
    Sunrise,
    Wand2,
    X,
} from "lucide-react"
import DieFace from "./DieFace"
import RollWork, { RollWorkPlaceholder } from "./RollWork"
import RollingDice, { ROLL_MS } from "./RollingDice"
import { useDiceTray } from "@/context/DiceTrayContext"
import { useConviction } from "@/hooks/useConviction"
import { useLocalStorage } from "@/hooks/useLocalStorage"
import { useSpells } from "@/hooks/useSpells"
import {
    CASTER_TYPE_LABEL,
    METAMAGIC,
    convictionMax,
    afterRest,
    planCast,
    regainSlot,
    resolveCast,
    rollConviction,
    type CastOutcome,
    type CasterType,
    type ScoredRoll,
} from "@/lib/conviction"

interface CastResult {
    spellName: string
    plan: ReturnType<typeof planCast>
    roll: ScoredRoll
    outcome: CastOutcome
    bloodMagic: boolean
}

/** Character select value for a score typed in by hand. */
const MANUAL = "manual"

interface ManualScore {
    current: number
    max: number
    level: number
    lockedOut: boolean
}

/** Dreamtime discards 1s, 1s–2s or 1s–3s, depending on the circumstances. */
const DREAMTIME_LEVELS = [
    { value: 0, label: "Off" },
    { value: 1, label: "1s" },
    { value: 2, label: "1–2" },
    { value: 3, label: "1–3" },
]
const DREAMTIME_DISCARDS: Record<number, string> = { 1: "1s", 2: "1s and 2s", 3: "1s, 2s and 3s" }

const MANUAL_DEFAULT: ManualScore = { current: 10, max: 10, level: 1, lockedOut: false }

const fieldClass =
    "w-full rounded-lg border border-grimoire-border bg-grimoire-surface px-2.5 py-2 font-rajdhani text-sm text-grimoire-text-base focus:border-grimoire-primary/50 focus:outline-none"
const labelClass =
    "mb-1 block font-rajdhani text-[11px] font-semibold uppercase tracking-widest text-grimoire-text-faint"

export default function ConvictionCaster() {
    const { castRequest, characterId, setCharacterId, addHistory } = useDiceTray()
    const c = useConviction()
    const { data: spells = [] } = useSpells()
    const [manual, setManual] = useLocalStorage<ManualScore>("grimoire:dice:manualConviction", MANUAL_DEFAULT)
    const [rolling, setRolling] = useState<{ sides: number; count: number } | null>(null)

    // A score typed in by hand, or the chosen character's.
    const manualMode = characterId === MANUAL || c.characters.length === 0
    const score = manualMode
        ? {
              ready: true,
              current: manual.current,
              max: manual.max,
              level: manual.level,
              lockedOut: manual.lockedOut && manual.current <= 0,
              casterType: "full" as CasterType,
              isSaving: false,
              save: async (next: number, opts: { lockedOut?: boolean } = {}) =>
                  setManual((m) => ({
                      ...m,
                      current: next,
                      lockedOut: next > 0 ? false : (opts.lockedOut ?? m.lockedOut),
                  })),
          }
        : {
              ready: !!c.character,
              current: c.current,
              max: c.max,
              level: c.character?.level ?? 1,
              lockedOut: c.lockedOut,
              casterType: c.casterType,
              isSaving: c.isSaving,
              save: c.save,
          }

    const spellsByName = useMemo(
        () => new Map(spells.map((sp) => [sp.name.trim().toLowerCase(), sp])),
        [spells],
    )

    const [spellName, setSpellName] = useState("")
    const [spellLevel, setSpellLevel] = useState(1)
    const [casterOverride, setCasterOverride] = useState<CasterType | "">("")
    const [notPrepared, setNotPrepared] = useState(false)
    const [notOnList, setNotOnList] = useState(false)
    const [metamagic, setMetamagic] = useState("")
    const [empowered, setEmpowered] = useState(false)
    const [extraDice, setExtraDice] = useState(0)
    /** Dreamtime: discard faces up to this value (0 = off). */
    const [dreamtime, setDreamtime] = useState(0)
    const [bloodMagic, setBloodMagic] = useState(false)
    const [result, setResult] = useState<CastResult | null>(null)
    const [regainLevel, setRegainLevel] = useState(1)
    const [notice, setNotice] = useState<string | null>(null)
    const [editingScore, setEditingScore] = useState<string | null>(null)
    const [saveError, setSaveError] = useState<string | null>(null)

    /** Saves the score; on failure shows why and returns false. */
    async function persist(next: number, opts?: { lockedOut?: boolean }) {
        setSaveError(null)
        try {
            await score.save(next, opts)
            return true
        } catch (err) {
            setSaveError(
                `Couldn't save Conviction (${err instanceof Error ? err.message : "network error"}). The roll above still stands — set the score by hand once you're back online.`,
            )
            return false
        }
    }

    // "Cast" buttons elsewhere in the app pre-fill this form.
    useEffect(() => {
        if (!castRequest) return
        setSpellName(castRequest.spellName ?? "")
        setSpellLevel(castRequest.spellLevel)
        setNotPrepared(false)
        setNotOnList(false)
        setMetamagic("")
        setEmpowered(false)
        setExtraDice(0)
        setResult(null)
    }, [castRequest])

    const matchedSpell = spellsByName.get(spellName.trim().toLowerCase())

    /** Typing a spell from the grimoire fills in its level. */
    function changeSpellName(name: string) {
        setSpellName(name)
        const match = spellsByName.get(name.trim().toLowerCase())
        if (match) setSpellLevel(match.level)
    }

    const casterType = casterOverride || score.casterType
    const plan = useMemo(
        () =>
            planCast({
                spellLevel,
                casterType,
                characterLevel: score.level,
                notPrepared,
                notOnSpellList: notOnList,
                metamagic: [metamagic, empowered ? "empowered" : ""].filter(Boolean),
                extraDice,
                bloodMagic,
            }),
        [spellLevel, casterType, score.level, notPrepared, notOnList, metamagic, empowered, extraDice, bloodMagic],
    )

    const blockedByLockout = score.lockedOut && !bloodMagic

    async function cast() {
        if (!score.ready || plan.count === 0 || blockedByLockout || rolling) return
        setResult(null)
        setNotice(null)
        setRolling({ sides: plan.dieSides, count: plan.count })
        await new Promise((r) => setTimeout(r, ROLL_MS))
        setRolling(null)

        const roll = rollConviction(plan, dreamtime)
        const outcome = resolveCast(score.current, roll.total, { bloodMagic })
        setResult({ spellName: spellName.trim() || `Level ${spellLevel} spell`, plan, roll, outcome, bloodMagic })
        setNotice(null)

        if (!bloodMagic) {
            await persist(outcome.after, {
                lockedOut: outcome.negative?.lockedOut || score.lockedOut,
            })
        }
        const extra = [
            outcome.reachedZero && `lost ${outcome.reachedZero.hpLoss} HP`,
            outcome.negative?.lockedOut && "locked out",
            outcome.negative && `wild magic ${outcome.negative.wildMagic.roll}`,
        ].filter(Boolean)
        addHistory({
            label: `Cast ${spellName.trim() || `level ${spellLevel} spell`}`,
            detail: `${plan.count}d${plan.dieSides}: ${roll.dice.map((d) => (d.doubled ? `${d.value}×2` : d.discarded ? `(${d.value})` : d.value)).join(", ")}${bloodMagic ? " · Blood Magic (HP)" : ` · ${outcome.before} → ${outcome.after}`}${extra.length ? ` · ${extra.join(", ")}` : ""}`,
            total: roll.total,
        })
    }

    async function rest(kind: "long" | "short") {
        const next = afterRest(score.current, score.max)
        if (!(await persist(next))) return
        setNotice(`${kind === "long" ? "Long" : "Short"} rest: ${score.current} → ${next}`)
        addHistory({ label: `${kind === "long" ? "Long" : "Short"} rest`, detail: `Conviction ${score.current} → ${next}`, total: next })
    }

    async function regain() {
        const { roll, after } = regainSlot(score.current, score.max, regainLevel)
        if (!(await persist(after))) return
        setNotice(`Regained a level ${regainLevel} slot: rolled ${roll.total} → ${after}`)
        addHistory({ label: `Regain level ${regainLevel} slot`, detail: `${regainLevel}d6 = ${roll.total} · ${score.current} → ${after}`, total: `+${roll.total}` })
    }

    async function setScore() {
        const n = Number(editingScore)
        if (!Number.isFinite(n)) return
        if (await persist(Math.round(n))) setEditingScore(null)
    }

    const pct = score.max ? Math.max(0, Math.min(100, (score.current / score.max) * 100)) : 0

    return (
        <div className='space-y-4'>
            {/* Character + meter */}
            <div className='space-y-2'>
                <label className={labelClass} htmlFor='cv-character'>Whose Conviction</label>
                <select
                    id='cv-character'
                    value={manualMode ? MANUAL : (c.character?.characterId ?? "")}
                    onChange={(e) => setCharacterId(e.target.value || null)}
                    className={fieldClass}
                >
                    {!manualMode && !c.character && <option value=''>Choose a character…</option>}
                    {c.characters.map((ch) => (
                        <option key={ch.characterId} value={ch.characterId}>
                            {ch.name} — {ch.class} {ch.level}
                        </option>
                    ))}
                    <option value={MANUAL}>Enter a score by hand</option>
                </select>
                {c.characters.length === 0 && (
                    <p className='font-rajdhani text-[11px] text-grimoire-text-faint'>
                        <Link to='/characters' className='text-grimoire-primary-light underline'>
                            Create a character
                        </Link>{" "}
                        to track their Conviction between sessions.
                    </p>
                )}

                {score.ready && (
                    <div className='rounded-lg border border-grimoire-border bg-grimoire-surface/60 p-3'>
                        <div className='flex items-baseline justify-between gap-2'>
                            <span className='font-rajdhani text-xs uppercase tracking-widest text-grimoire-text-faint'>
                                Conviction
                            </span>
                            {editingScore === null ? (
                                <button
                                    type='button'
                                    onClick={() => setEditingScore(String(score.current))}
                                    className='group flex items-baseline gap-1.5 font-mono'
                                    title='Set the score by hand'
                                >
                                    <span className={`text-2xl font-bold ${score.current < 0 ? "text-grimoire-danger" : "text-purple-300"}`}>
                                        {score.current}
                                    </span>
                                    <span className='text-sm text-grimoire-text-faint'>/ {score.max}</span>
                                    <Pencil size={11} className='text-grimoire-text-faint opacity-0 group-hover:opacity-100' />
                                </button>
                            ) : (
                                <span className='flex items-center gap-1'>
                                    <input
                                        type='number'
                                        value={editingScore}
                                        onChange={(e) => setEditingScore(e.target.value)}
                                        onKeyDown={(e) => e.key === "Enter" && void setScore()}
                                        className='w-20 rounded border border-grimoire-border bg-grimoire-bg px-2 py-1 font-mono text-sm text-grimoire-text-base'
                                        autoFocus
                                        aria-label='Conviction score'
                                    />
                                    <button type='button' onClick={() => void setScore()} className='rounded px-2 py-1 font-rajdhani text-xs text-grimoire-primary-light'>
                                        Save
                                    </button>
                                </span>
                            )}
                        </div>
                        <div className='mt-2 h-2 overflow-hidden rounded-full bg-grimoire-border/60'>
                            <motion.div
                                className='h-full rounded-full bg-gradient-to-r from-purple-600 to-purple-300'
                                animate={{ width: `${pct}%` }}
                                transition={{ type: "spring", stiffness: 120, damping: 20 }}
                            />
                        </div>
                        {score.lockedOut && (
                            <p className='mt-2 flex items-start gap-1.5 font-rajdhani text-xs text-grimoire-danger'>
                                <AlertTriangle size={13} className='mt-0.5 shrink-0' />
                                Locked out: no Conviction casting until the score rises above 0.
                            </p>
                        )}
                        {manualMode && (
                            <div className='mt-2 flex flex-wrap items-center gap-3 font-rajdhani text-xs text-grimoire-text-muted'>
                                <NumberField
                                    label='Max'
                                    value={manual.max}
                                    min={1}
                                    onChange={(max) => setManual((m) => ({ ...m, max }))}
                                />
                                <NumberField
                                    label='Level'
                                    value={manual.level}
                                    min={1}
                                    max={20}
                                    onChange={(level) => setManual((m) => ({ ...m, level }))}
                                />
                                <button
                                    type='button'
                                    onClick={() => {
                                        const max = convictionMax(manual.level, casterType)
                                        setManual((m) => ({ ...m, max, current: max, lockedOut: false }))
                                    }}
                                    className='text-grimoire-primary-light underline-offset-2 hover:underline'
                                >
                                    Reset to 10 × level
                                </button>
                            </div>
                        )}
                        {!manualMode && c.character && !c.character.totalConviction && (
                            <p className='mt-1 font-rajdhani text-[11px] text-grimoire-text-faint'>
                                Maximum is 10 × level{casterType === "warlock" ? " (Warlocks cap at 100)" : ""}. Set “Total Conviction” on the character to override.
                            </p>
                        )}
                    </div>
                )}
            </div>

            {score.ready && (
                <>
                    {/* Cast form */}
                    <div className='grid grid-cols-3 gap-2'>
                        <div className='col-span-2'>
                            <label className={labelClass} htmlFor='cv-spell'>Spell</label>
                            <input
                                id='cv-spell'
                                list='cv-spell-list'
                                value={spellName}
                                onChange={(e) => changeSpellName(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && void cast()}
                                placeholder='Type a spell, e.g. Fireball'
                                autoComplete='off'
                                className={fieldClass}
                            />
                            <datalist id='cv-spell-list'>
                                {spells.map((sp) => (
                                    <option key={sp.spellId} value={sp.name}>
                                        {sp.level === 0 ? "Cantrip" : `Level ${sp.level}`}
                                    </option>
                                ))}
                            </datalist>
                        </div>
                        <div>
                            <label className={labelClass} htmlFor='cv-level'>Level</label>
                            <select id='cv-level' value={spellLevel} onChange={(e) => setSpellLevel(Number(e.target.value))} className={fieldClass}>
                                <option value={0}>Cantrip</option>
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                                    <option key={l} value={l}>{l}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {matchedSpell && (
                        <p className='-mt-2 font-rajdhani text-xs text-emerald-400'>
                            From your grimoire: {matchedSpell.level === 0 ? "cantrip" : `level ${matchedSpell.level}`}
                            {spellLevel !== matchedSpell.level && ` (cast at level ${spellLevel})`}
                        </p>
                    )}

                    <div>
                        <label className={labelClass} htmlFor='cv-caster'>Caster type</label>
                        <select id='cv-caster' value={casterOverride} onChange={(e) => setCasterOverride(e.target.value as CasterType | "")} className={fieldClass}>
                            <option value=''>{manualMode ? "Default" : "Auto"} — {CASTER_TYPE_LABEL[score.casterType]}</option>
                            {(Object.keys(CASTER_TYPE_LABEL) as CasterType[]).map((t) => (
                                <option key={t} value={t}>{CASTER_TYPE_LABEL[t]}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <p className={labelClass}>Added dice</p>
                        <div className='flex flex-wrap items-center gap-1.5'>
                            <Toggle on={notPrepared} onClick={() => setNotPrepared((v) => !v)}>Not prepared +1d6</Toggle>
                            <Toggle on={notOnList} onClick={() => setNotOnList((v) => !v)}>Not on my list +1d6</Toggle>
                            <span className='flex items-center gap-1 rounded border border-grimoire-border/60 bg-grimoire-surface px-1 font-rajdhani text-xs text-grimoire-text-muted'>
                                <button type='button' aria-label='One fewer extra d6' onClick={() => setExtraDice((n) => Math.max(0, n - 1))} className='flex h-6 w-6 items-center justify-center rounded hover:text-grimoire-text-base'>
                                    <Minus size={11} />
                                </button>
                                <span className={extraDice ? "text-grimoire-primary-light" : ""}>Extra (GM) +{extraDice}d6</span>
                                <button type='button' aria-label='One more extra d6' onClick={() => setExtraDice((n) => Math.min(40, n + 1))} className='flex h-6 w-6 items-center justify-center rounded hover:text-grimoire-text-base'>
                                    <Plus size={11} />
                                </button>
                            </span>
                        </div>
                    </div>

                    <div>
                        <p className={labelClass}>Metamagic</p>
                        <div className='flex flex-wrap gap-1.5'>
                            {METAMAGIC.map((m) => {
                                const on = m.stacks ? empowered : metamagic === m.id
                                return (
                                    <Toggle
                                        key={m.id}
                                        on={on}
                                        title={m.summary}
                                        onClick={() =>
                                            m.stacks
                                                ? setEmpowered((v) => !v)
                                                : setMetamagic((v) => (v === m.id ? "" : m.id))
                                        }
                                    >
                                        {m.name.replace(/ Spell$/, "")} +{m.dice(plan.castLevel)}d6
                                    </Toggle>
                                )
                            })}
                        </div>
                        {(metamagic || empowered) && (
                            <p className='mt-1 font-rajdhani text-xs text-grimoire-text-faint'>
                                {[metamagic && METAMAGIC.find((m) => m.id === metamagic)?.summary, empowered && METAMAGIC.find((m) => m.stacks)?.summary]
                                    .filter(Boolean)
                                    .join(" ")}
                            </p>
                        )}
                    </div>

                    <div>
                        <p className={labelClass}>Casting</p>
                        <div className='flex flex-wrap gap-1.5'>
                            <span className='flex items-center gap-0.5 rounded border border-grimoire-border/60 bg-grimoire-surface p-0.5 font-rajdhani text-xs text-grimoire-text-muted'>
                                <span className='flex items-center gap-1 px-1.5'>
                                    <Moon size={12} /> Dreamtime
                                </span>
                                {DREAMTIME_LEVELS.map(({ value, label }) => (
                                    <button
                                        key={value}
                                        type='button'
                                        aria-pressed={dreamtime === value}
                                        onClick={() => setDreamtime(value)}
                                        title={value ? `Discard ${DREAMTIME_DISCARDS[value]}` : "No Dreamtime"}
                                        className={`rounded px-2 py-0.5 transition-colors ${
                                            dreamtime === value
                                                ? "bg-grimoire-primary/20 text-grimoire-primary-light"
                                                : "hover:text-grimoire-text-base"
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </span>
                            <Toggle on={bloodMagic} onClick={() => setBloodMagic((v) => !v)} icon={<Droplet size={12} />} danger>Blood Magic</Toggle>
                        </div>
                    </div>

                    {/* Plan + cast */}
                    <div className='rounded-lg border border-grimoire-border/60 bg-grimoire-surface/40 px-3 py-2 font-rajdhani text-sm text-grimoire-text-muted'>
                        {plan.count === 0 ? (
                            "Cantrips don't cost Conviction."
                        ) : (
                            <>
                                Roll <span className='font-mono text-grimoire-text-base'>{plan.count}d{plan.dieSides}</span>
                                {plan.doubles ? " · doubles count" : " · no doubles below level 2"}
                                {bloodMagic && " · paid in hit points"}
                                {dreamtime > 0 && ` · ${DREAMTIME_DISCARDS[dreamtime]} discarded`}
                                <span className='block text-xs text-grimoire-text-faint'>{plan.breakdown.join(" · ")}</span>
                            </>
                        )}
                    </div>

                    <motion.button
                        type='button'
                        onClick={() => void cast()}
                        disabled={plan.count === 0 || blockedByLockout || score.isSaving || !!rolling}
                        whileTap={{ scale: 0.97 }}
                        className='flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-700 to-grimoire-primary py-2.5 font-rajdhani font-semibold text-white transition-opacity disabled:opacity-40'
                    >
                        <Wand2 size={16} />
                        {blockedByLockout ? "Locked out" : `Cast${spellName.trim() ? ` ${spellName.trim()}` : ""}`}
                    </motion.button>

                    <CastResultCard result={result} rolling={rolling} dreamtime={dreamtime > 0} onClear={() => setResult(null)} />

                    {/* Recovery */}
                    <div className='flex flex-wrap items-center gap-1.5 border-t border-grimoire-border/60 pt-3'>
                        <ActionChip onClick={() => void rest("long")} icon={<Sunrise size={12} />}>Long rest</ActionChip>
                        {casterType === "warlock" && (
                            <ActionChip onClick={() => void rest("short")} icon={<RotateCcw size={12} />}>Short rest</ActionChip>
                        )}
                        <span className='flex items-center gap-1'>
                            <ActionChip onClick={() => void regain()} icon={<Sparkles size={12} />}>Regain slot</ActionChip>
                            <select value={regainLevel} onChange={(e) => setRegainLevel(Number(e.target.value))} className='rounded border border-grimoire-border bg-grimoire-surface px-1.5 py-1 font-rajdhani text-xs text-grimoire-text-base' aria-label='Slot level to regain'>
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                                    <option key={l} value={l}>Lv {l}</option>
                                ))}
                            </select>
                        </span>
                    </div>
                    {notice && <p className='font-rajdhani text-xs text-emerald-400'>{notice}</p>}
                    {saveError && (
                        <p role='alert' className='rounded-lg border border-grimoire-danger/30 bg-grimoire-danger/10 px-3 py-2 font-rajdhani text-xs text-grimoire-danger'>
                            {saveError}
                        </p>
                    )}
                </>
            )}
        </div>
    )
}

/**
 * Always the same card (empty, rolling, rolled), so the tray keeps its size
 * when the dice land. Consequence warnings are added below when they happen.
 */
function CastResultCard({
    result,
    rolling,
    dreamtime,
    onClear,
}: {
    result: CastResult | null
    rolling: { sides: number; count: number } | null
    /** Reserve the "Dreamtime discards" line too. */
    dreamtime: boolean
    onClear: () => void
}) {
    if (!result || rolling) {
        return (
            <div className='space-y-3 rounded-xl border border-purple-400/30 bg-purple-500/5 p-3'>
                <div className='flex items-baseline justify-between gap-3'>
                    <span className='flex-1 font-rajdhani text-sm text-grimoire-text-muted'>
                        {rolling ? `Rolling ${rolling.count}d${rolling.sides}…` : "Nothing cast yet"}
                    </span>
                    <span className='font-cinzel text-3xl font-bold text-grimoire-text-faint/40'>—</span>
                    <span className='-mr-1 h-7 w-7 shrink-0' />
                </div>
                <div className='flex min-h-[64px] flex-wrap content-start gap-1.5'>
                    {rolling ? (
                        <RollingDice sides={rolling.sides} count={rolling.count} />
                    ) : (
                        <p className='self-center font-rajdhani text-xs text-grimoire-text-faint'>
                            Pick a spell and options, then Cast.
                        </p>
                    )}
                </div>
                <RollWorkPlaceholder withDropped={dreamtime} />
                <p className='font-rajdhani text-sm'>&nbsp;</p>
            </div>
        )
    }

    const { roll, outcome, plan } = result
    return (
        <div className='space-y-3 rounded-xl border border-purple-400/30 bg-purple-500/5 p-3' aria-live='polite'>
            <div className='flex items-baseline justify-between gap-3'>
                <span className='flex-1 font-rajdhani text-sm text-grimoire-text-muted'>
                    {result.spellName} · {plan.count}d{plan.dieSides}
                    {roll.pairs > 0 && ` · ${roll.pairs} double${roll.pairs > 1 ? "s" : ""}!`}
                </span>
                <span className='font-cinzel text-3xl font-bold text-purple-200'>{roll.total ? `−${roll.total}` : "0"}</span>
                <button
                    type='button'
                    onClick={onClear}
                    aria-label='Clear result'
                    title='Clear result'
                    className='-mr-1 flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-md text-grimoire-text-faint transition-colors hover:bg-grimoire-border/40 hover:text-grimoire-text-base'
                >
                    <X size={14} />
                </button>
            </div>
            <div className='flex min-h-[64px] flex-wrap content-start gap-1.5'>
                {roll.dice.map((d, i) => (
                    <DieFace key={i} index={i} sides={plan.dieSides} value={d.value} doubled={d.doubled} dropped={d.discarded} size={roll.dice.length > 12 ? "sm" : "md"} />
                ))}
            </div>
            <RollWork
                dice={roll.dice.map((d) => ({ sides: plan.dieSides, value: d.value, doubled: d.doubled, dropped: d.discarded }))}
                total={roll.total}
                droppedLabel='Dreamtime discards'
                reserveDropped={dreamtime}
            />
            <p className='font-rajdhani text-sm text-grimoire-text-base'>
                {result.bloodMagic ? (
                    <>Lose <strong>{outcome.hpCost} HP</strong> after the spell takes effect. Conviction unchanged.</>
                ) : (
                    <>Conviction {outcome.before} → <strong className={outcome.after < 0 ? "text-grimoire-danger" : ""}>{outcome.after}</strong></>
                )}
            </p>

            {outcome.reachedZero && (
                <Consequence title='Reached 0 Conviction'>
                    Reduce your current hit points by <strong>{outcome.reachedZero.hpLoss}</strong> (rolled 1d10), to a minimum of 1.
                </Consequence>
            )}
            {outcome.negative && (
                <>
                    <Consequence title={`Negative Conviction — d100: ${outcome.negative.d100}`}>
                        {outcome.negative.lockedOut
                            ? `${outcome.negative.d100} ≤ ${-outcome.after}: you can cast no more Conviction spells until your score rises above 0.`
                            : `${outcome.negative.d100} > ${-outcome.after}: you can keep casting — for now.`}
                    </Consequence>
                    <Consequence title={`Wild Magic — d20: ${outcome.negative.wildMagic.roll}`} severe>
                        {outcome.negative.wildMagic.effect}
                    </Consequence>
                </>
            )}
        </div>
    )
}

function Consequence({ title, severe, children }: { title: string; severe?: boolean; children: React.ReactNode }) {
    return (
        <div className={`rounded-lg border px-3 py-2 ${severe ? "border-grimoire-danger/40 bg-grimoire-danger/10" : "border-amber-500/40 bg-amber-500/10"}`}>
            <p className={`flex items-center gap-1.5 font-rajdhani text-xs font-semibold uppercase tracking-wider ${severe ? "text-grimoire-danger" : "text-amber-300"}`}>
                <AlertTriangle size={12} /> {title}
            </p>
            <p className='mt-0.5 font-rajdhani text-sm text-grimoire-text-base'>{children}</p>
        </div>
    )
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (n: number) => void }) {
    return (
        <label className='flex items-center gap-1.5'>
            {label}
            <input
                type='number'
                value={value}
                min={min}
                max={max}
                onChange={(e) => {
                    const n = Math.round(Number(e.target.value))
                    if (!Number.isFinite(n)) return
                    onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)))
                }}
                className='w-16 rounded border border-grimoire-border bg-grimoire-bg px-1.5 py-0.5 font-mono text-xs text-grimoire-text-base'
            />
        </label>
    )
}

function Toggle({ on, onClick, icon, danger, title, children }: { on: boolean; onClick: () => void; icon?: React.ReactNode; danger?: boolean; title?: string; children: React.ReactNode }) {
    return (
        <button
            type='button'
            role='switch'
            aria-checked={on}
            title={title}
            onClick={onClick}
            className={[
                "flex items-center gap-1 rounded border px-2.5 py-1 font-rajdhani text-xs font-medium transition-colors",
                on
                    ? danger
                        ? "border-grimoire-danger/50 bg-grimoire-danger/15 text-grimoire-danger"
                        : "border-grimoire-primary/50 bg-grimoire-primary/15 text-grimoire-primary-light"
                    : "border-grimoire-border/60 bg-grimoire-surface text-grimoire-text-muted hover:text-grimoire-text-base",
            ].join(" ")}
        >
            {icon}
            {children}
        </button>
    )
}

function ActionChip({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <button type='button' onClick={onClick} className='flex items-center gap-1 rounded-lg border border-grimoire-border px-2.5 py-1 font-rajdhani text-xs text-grimoire-text-muted transition-colors hover:border-grimoire-primary/40 hover:text-grimoire-text-base'>
            {icon}
            {children}
        </button>
    )
}
