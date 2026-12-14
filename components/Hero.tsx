"use client";

import { motion, type Variants } from "motion/react";
import Link from "next/link";
import { Fragment } from "react";
import { CountUp, EASE } from "./motion";

const WORDS: { t: string; em?: boolean }[] = [
  { t: "Components" },
  { t: "you" },
  { t: "won't", em: true },
  { t: "find" },
  { t: "anywhere" },
  { t: "else" },
];

const group: Variants = { show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } };
const item: Variants = {
  hide: { opacity: 0, y: 18, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.8, ease: EASE } },
};
const word: Variants = {
  hide: { y: "105%", rotate: 4 },
  show: { y: "0%", rotate: 0, transition: { type: "spring", stiffness: 180, damping: 22, mass: 0.9 } },
};

/** Landing hero: tag, then the headline word by word out of a mask, then copy and buttons. */
export function Hero({ count }: { count: number }) {
  return (
    <motion.section className="hero" variants={group} initial="hide" animate="show">
      <motion.div variants={item}>
        <Link href="/components" className="hero-tag">
          <span className="dot" /> <CountUp value={count} duration={0.9} /> free components, MIT <span aria-hidden>→</span>
        </Link>
      </motion.div>
      <motion.h1 variants={{ show: { transition: { staggerChildren: 0.06 } } }} aria-label="Components you won't find anywhere else">
        {WORDS.map((w, i) => (
          <Fragment key={i}>
            <span className="hero-word" aria-hidden>
              <motion.span variants={word} style={{ display: "inline-block" }}>
                {w.em ? <em>{w.t}</em> : w.t}
              </motion.span>
            </span>
            {i < WORDS.length - 1 ? " " : null}
          </Fragment>
        ))}
      </motion.h1>
      <motion.p variants={item}>
        Liquids, shaders, springs and odd little interactions, pulled out of real sites I designed and built. Copy the file or
        add it with one command.
      </motion.p>
      <motion.div className="hero-cta" variants={item}>
        <Link href="/components" className="pill pill-blue pill-lg">
          Browse components <span className="pill-arrow" aria-hidden>→</span>
        </Link>
        <Link href="/docs" className="pill pill-light pill-lg">
          How to install
        </Link>
      </motion.div>
    </motion.section>
  );
}
