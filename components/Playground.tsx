"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { track } from "@/lib/site";
import type { Control } from "@/lib/types";
import { Live } from "./Live";

type Value = string | number | boolean;
type Values = Record<string, Value>;

const initial = (controls: Control[]): Values =>
  Object.fromEntries(controls.map((c) => [c.prop, c.default]));

/** Component page stage with knobs: change a prop, watch the demo follow, copy the JSX. */
export function Playground({
  slug,
  name,
  controls,
  theme = "light",
  head,
}: {
  slug: string;
  name: string;
  controls: Control[];
  theme?: "light" | "dark";
  /** Title block pinned to the stage's top-left corner. */
  head?: ReactNode;
}) {
  const [values, setValues] = useState<Values>(() => initial(controls));
  const [replay, setReplay] = useState(0);
  const [epoch, setEpoch] = useState(0); // bumps when a remount-only prop settles
  const [copied, setCopied] = useState(false);
  const tracked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  // the floating header turns solid once the stage has scrolled away under it
  const hero = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) delete document.body.dataset.cpPast;
        else document.body.dataset.cpPast = "";
      },
      { rootMargin: "-80px 0px 0px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      delete document.body.dataset.cpPast;
    };
  }, []);

  const changed = controls.some((c) => values[c.prop] !== c.default);

  const set = (c: Control, v: Value) => {
    setValues((s) => ({ ...s, [c.prop]: v }));
    if (!tracked.current) {
      tracked.current = true;
      track("playground", { slug });
    }
    if (c.remount) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setEpoch((e) => e + 1), 260);
    }
  };

  const reset = () => {
    setValues(initial(controls));
    setEpoch((e) => e + 1);
  };

  const jsx = useMemo(() => {
    const attrs = controls
      .filter((c) => values[c.prop] !== c.default)
      .map((c) => {
        const v = values[c.prop];
        if (typeof v === "string") return `${c.prop}=${JSON.stringify(v)}`;
        if (v === true) return c.prop;
        return `${c.prop}={${v}}`;
      });
    if (!attrs.length) return `<${name} />`;
    return attrs.join(" ").length < 46
      ? `<${name} ${attrs.join(" ")} />`
      : `<${name}\n  ${attrs.join("\n  ")}\n/>`;
  }, [controls, values, name]);

  const soloHref = changed
    ? `/p/${slug}?props=${encodeURIComponent(JSON.stringify(Object.fromEntries(controls.filter((c) => values[c.prop] !== c.default).map((c) => [c.prop, values[c.prop]]))))}`
    : `/p/${slug}`;

  const copy = async () => {
    await navigator.clipboard.writeText(jsx);
    setCopied(true);
    setTimeout(() => setCopied(false), 1300);
    track("copy", { slug });
  };

  const hasControls = controls.length > 0;

  return (
    <section
      ref={hero}
      className="cp-hero"
      data-theme={theme}
      data-controls={hasControls}
    >
      <div className="stage" data-theme={theme}>
        <Live slug={slug} eager replay={`${replay}:${epoch}`} props={values} />
      </div>
      {head && <div className="cp-title">{head}</div>}
      <div className="stage-tools">
        <button className="icon-btn" onClick={() => setReplay((r) => r + 1)}>
          ↻ Replay
        </button>
        <a
          className="icon-btn"
          href={soloHref}
          target="_blank"
          rel="noreferrer"
        >
          ⤢ Full screen
        </a>
      </div>

      {hasControls && (
        <aside className="knobs" aria-label="Customize">
          <div className="knobs-head">
            <b>Customize</b>
            <AnimatePresence>
              {changed && (
                <motion.button
                  className="knobs-reset"
                  onClick={reset}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                >
                  Reset
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          <div className="knobs-list">
            {controls.map((c) => (
              <Knob
                key={c.prop}
                c={c}
                value={values[c.prop]}
                onChange={(v) => set(c, v)}
              />
            ))}
          </div>
          <div className="knobs-code">
            <pre>{jsx}</pre>
            <button className="copy" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </aside>
      )}
    </section>
  );
}

function Knob({
  c,
  value,
  onChange,
}: {
  c: Control;
  value: Value;
  onChange: (v: Value) => void;
}) {
  const label =
    c.label ??
    c.prop.replace(/([A-Z])/g, " $1").replace(/^./, (x) => x.toUpperCase());
  const id = `k-${c.prop}`;

  if (c.type === "number") {
    const v = Number(value);
    const pct = ((v - c.min) / (c.max - c.min)) * 100;
    return (
      <label className="knob" htmlFor={id}>
        <span className="knob-top">
          <span>{label}</span>
          <output>
            {Number.isInteger(c.step ?? 1) ? v : v.toFixed(decimals(c.step))}
          </output>
        </span>
        <input
          id={id}
          type="range"
          min={c.min}
          max={c.max}
          step={c.step ?? 1}
          value={v}
          style={{ "--p": `${pct}%` } as React.CSSProperties}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
    );
  }

  if (c.type === "boolean") {
    const on = Boolean(value);
    return (
      <div className="knob knob-row">
        <span>{label}</span>
        <button
          className="switch"
          role="switch"
          aria-checked={on}
          aria-label={label}
          onClick={() => onChange(!on)}
        >
          <motion.i
            layout
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
          />
        </button>
      </div>
    );
  }

  if (c.type === "color") {
    const v = String(value);
    return (
      <label className="knob knob-row" htmlFor={id}>
        <span>{label}</span>
        <span className="swatch-wrap">
          <code>{v.toLowerCase()}</code>
          <span className="swatch" style={{ background: v }}>
            <input
              id={id}
              type="color"
              value={toHex(v)}
              onChange={(e) => onChange(e.target.value)}
              aria-label={label}
            />
          </span>
        </span>
      </label>
    );
  }

  if (c.type === "select") {
    return (
      <Select
        label={label}
        value={String(value)}
        options={c.options}
        onChange={onChange}
      />
    );
  }

  return (
    <label className="knob" htmlFor={id}>
      <span className="knob-top">
        <span>{label}</span>
      </span>
      <input
        id={id}
        className="knob-text"
        type="text"
        value={String(value)}
        maxLength={c.maxLength ?? 60}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Segmented control for a few options, our own dropdown for more (native selects can't be styled). */
function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", close);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("pointerdown", close);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  if (options.length <= 3 && options.join("").length < 22) {
    return (
      <div className="knob">
        <span className="knob-top">
          <span>{label}</span>
        </span>
        <div className="seg" role="radiogroup" aria-label={label}>
          {options.map((o) => (
            <button
              key={o}
              role="radio"
              aria-checked={o === value}
              onClick={() => onChange(o)}
            >
              {o === value && (
                <motion.i
                  layoutId={`seg-${label}`}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span>{o}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="knob" ref={box}>
      <span className="knob-top">
        <span>{label}</span>
      </span>
      <button
        className="dd"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{value}</span>
        <svg viewBox="0 0 12 12" aria-hidden>
          <path
            d="m3 4.5 3 3 3-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            className="dd-list"
            role="listbox"
            aria-label={label}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
          >
            {options.map((o) => (
              <li key={o}>
                <button
                  role="option"
                  aria-selected={o === value}
                  onClick={() => {
                    onChange(o);
                    setOpen(false);
                  }}
                >
                  {o}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

const decimals = (step = 1) =>
  Math.min(3, (String(step).split(".")[1] ?? "").length);

function toHex(c: string) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c))
    return "#" + [...c.slice(1)].map((x) => x + x).join("");
  return "#000000";
}
