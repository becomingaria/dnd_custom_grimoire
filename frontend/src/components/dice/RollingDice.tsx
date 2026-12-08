import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { DieShape } from "./DieFace"

/** How long the dice tumble before the result shows. */
export const ROLL_MS = 700

/** Shown at most; the rest are summarised as "+N more". */
const MAX_SHOWN = 24

const randomFace = (sides: number) => 1 + Math.floor(Math.random() * sides)

/** Dice tumbling with flickering faces while a roll is in the air. */
export default function RollingDice({ sides, count }: { sides: number[] | number; count?: number }) {
    const list = Array.isArray(sides) ? sides : Array.from({ length: count ?? 1 }, () => sides)
    const shown = list.slice(0, MAX_SHOWN)
    const [faces, setFaces] = useState(() => shown.map(randomFace))

    useEffect(() => {
        const id = setInterval(() => setFaces(shown.map(randomFace)), 70)
        return () => clearInterval(id)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.join(",")])

    const small = list.length > 12
    return (
        <div className='flex flex-wrap items-start gap-1.5' aria-label='Rolling'>
            {shown.map((s, i) => (
                // Same footprint as a DieFace (shape + caption), so nothing moves when the result lands.
                <div key={i} className='flex flex-col items-center font-mono leading-none'>
                    <motion.div
                        className={`relative text-grimoire-primary-light ${small ? "h-10 w-10" : "h-[52px] w-[52px]"}`}
                        animate={{
                            rotate: [0, -25, 20, -12, 8, 0],
                            y: [0, -6, 2, -3, 0],
                        }}
                        transition={{ duration: 0.45, repeat: Infinity, delay: (i % 6) * 0.05 }}
                    >
                        <DieShape sides={s} className='absolute inset-0 h-full w-full' />
                        <span className='absolute inset-0 flex items-center justify-center text-sm font-bold text-grimoire-text-base/80'>
                            {faces[i] ?? ""}
                        </span>
                    </motion.div>
                    <span className='mt-0.5 text-[9px] text-grimoire-text-faint'>{s === 100 ? "d%" : `d${s}`}</span>
                </div>
            ))}
            {list.length > MAX_SHOWN && (
                <span className='font-mono text-xs text-grimoire-text-faint'>+{list.length - MAX_SHOWN} more</span>
            )}
        </div>
    )
}
