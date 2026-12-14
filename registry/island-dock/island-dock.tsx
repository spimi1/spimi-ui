"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";

/**
 * IslandDock: a frosted-glass pill that morphs (Dynamic Island style) into
 * whichever panel you open. Small at rest, it grows into a full bar on hover or
 * focus, and into a panel when an item is picked. The box morphs through
 * Motion's `layout` on one tuned spring; everything inside is choreographed so
 * the content never fights the frame.
 */

export type IslandDockItem = {
  /** unique id, also the value of `open` while this panel is shown */
  id: string;
  /** icon for the bar button (an inline svg works best, ~17px) */
  icon: ReactNode;
  /** accessible label and tooltip */
  label: string;
  /** content the island morphs into; wrap rows in <IslandDockPop> for a staggered entrance */
  panel: ReactNode;
  /** "start": always visible on the left; "end" (default): appears on the right when the bar expands */
  side?: "start" | "end";
  /** small dot on the button (e.g. unread) */
  badge?: boolean;
};

export type IslandDockProps = {
  /** the buttons and the panels they open */
  items: IslandDockItem[];
  /** centre of the expanded bar */
  title?: ReactNode;
  /** centre of the resting pill; defaults to `title` */
  rest?: ReactNode;
  /** id of the open panel (controlled); `null` closes */
  open?: string | null;
  /** initial open panel (uncontrolled) */
  defaultOpen?: string | null;
  /** called with the id of the panel being opened, or `null` */
  onOpenChange?: (id: string | null) => void;
  /** force the expanded bar (e.g. for an attention state); hover/focus/open expand it anyway */
  expanded?: boolean;
  /** width of the panel area in px (shrinks to the viewport on small screens) */
  panelWidth?: number;
  /** close on Escape and on a click outside */
  dismissible?: boolean;
  /** island material (any CSS colour; translucent values frost what is behind) */
  tint?: string;
  /** badge, focus ring and pressed-button highlight colour */
  accent?: string;
  /** corner radius in px; 23 makes the resting bar a full pill */
  radius?: number;
  className?: string;
  style?: CSSProperties;
};

/*
 * The island's shape spring. Shorter (0.5 s) covers a ~95 px expansion in a few
 * frames and reads as a jump; longer with a touch of bounce reads as unfolding.
 */
const SPRING = { type: "spring" as const, bounce: 0.2, duration: 0.62 };

/** Item "pop" in panels: a little more bounce, it is a physical spring-out. */
const POP_SPRING = { type: "spring" as const, bounce: 0.24, duration: 0.42 };

/*
 * Panel content entrance: the same spring family as the box, only shorter, so
 * content and edges settle together (a tween freezes the content while the
 * frame still moves and reads as a jerk).
 */
const CONTENT_FADE = { type: "spring" as const, bounce: 0, duration: 0.32 };

/*
 * Content exit: short and spring-free. While leaving content still occupies
 * layout the island cannot shrink, so a longer exit makes the box stand still
 * and then snap.
 */
const CONTENT_EXIT = { duration: 0.12, ease: [0.4, 0, 1, 1] as const };

/*
 * Bar content entrance in two beats: elements join the layout at once (so the
 * island starts growing in the same frame) but only become visible after a
 * delay, when the shape is nearly there, so labels don't seem to teleport.
 */
const CONTENT_POP = { type: "spring" as const, bounce: 0.42, duration: 0.44, delay: 0.14 };

const INSTANT = { duration: 0 };

function stagger(reduce: boolean | null): Variants {
  return {
    hidden: {},
    visible: { transition: reduce ? INSTANT : { staggerChildren: 0.055, delayChildren: 0.03 } },
  };
}

/*
 * No `filter: blur()` in the pop: blur is not a compositor property, and with
 * the island resizing at the same time every frame would re-rasterise the
 * layer. opacity, scale and y stay on the GPU.
 */
function popItem(reduce: boolean | null): Variants {
  return reduce
    ? { hidden: { opacity: 0 }, visible: { opacity: 1 } }
    : { hidden: { opacity: 0, scale: 0.82, y: 8 }, visible: { opacity: 1, scale: 1, y: 0, transition: POP_SPRING } };
}

/** Wrap rows of a panel to have them spring in one after another. */
export function IslandDockPop({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div variants={popItem(reduce)} className={className} style={style}>
      {children}
    </motion.div>
  );
}

const CSS = `
.sid-root{position:relative;display:inline-flex;align-items:flex-start;justify-content:center;font-family:inherit;
--sid-material:rgba(11,11,14,.72);--sid-solid:#0b0b0e;--sid-fg:#f4f4f7;--sid-fg-soft:rgba(244,244,247,.56);
--sid-border:rgba(255,255,255,.09);--sid-hover:rgba(255,255,255,.07);--sid-active:rgba(255,255,255,.12);--sid-accent:#f4f4f7}
.sid-island{position:relative;overflow:hidden;will-change:transform;transform:translateZ(0);backface-visibility:hidden;
width:max-content;max-width:min(560px,calc(100vw - 20px));border:1px solid var(--sid-border);background:var(--sid-material);
-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);color:var(--sid-fg);
box-shadow:0 1px 0 rgba(255,255,255,.08) inset,0 18px 50px -18px rgba(0,0,0,.72),0 2px 10px -3px rgba(0,0,0,.55)}
.sid-bar{display:flex;align-items:center;gap:6px;height:46px;padding:0 8px}
.sid-island[data-rest="true"] .sid-bar{gap:4px}
.sid-side{display:flex;flex:1 1 0;align-items:center;gap:4px}
.sid-end{justify-content:flex-end}
.sid-center{display:flex;flex:none;justify-content:center;min-width:0}
.sid-actions{display:flex;align-items:center;gap:4px}
.sid-title{display:inline-flex;align-items:center;max-width:220px;height:34px;padding:0 12px;overflow:hidden;white-space:nowrap;
font-size:13.5px;font-weight:640;letter-spacing:-.01em}
.sid-rest{display:inline-flex;align-items:center;gap:8px;max-width:220px;padding:0 4px;overflow:hidden;white-space:nowrap;font-size:13px;font-weight:620;letter-spacing:-.01em}
.sid-btn{position:relative;display:inline-grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:999px;
color:var(--sid-fg);background:transparent;font:inherit;cursor:pointer;
transition:background-color 160ms cubic-bezier(.16,1,.3,1),transform 300ms cubic-bezier(.34,1.4,.5,1)}
.sid-btn:hover{background:var(--sid-hover)}
.sid-btn:active{transform:scale(.95)}
.sid-btn[aria-expanded="true"]{background:color-mix(in srgb,var(--sid-accent) 16%,transparent)}
.sid-btn:focus-visible{outline:2px solid var(--sid-accent);outline-offset:2px}
.sid-btn svg{width:17px;height:17px}
.sid-badge{position:absolute;top:7px;right:8px;width:7px;height:7px;border-radius:50%;background:var(--sid-accent);box-shadow:0 0 0 2px var(--sid-solid)}
.sid-panel{overflow:hidden}
.sid-panel-inner{width:min(var(--sid-pw),calc(100vw - 24px));padding:2px 8px 10px;contain:paint}
@media (prefers-reduced-transparency:reduce){.sid-island{background:var(--sid-solid);backdrop-filter:none;-webkit-backdrop-filter:none}}
@media (prefers-contrast:more){.sid-island{background:var(--sid-solid);backdrop-filter:none;-webkit-backdrop-filter:none;border-color:rgba(255,255,255,.42)}}
@media (prefers-reduced-motion:reduce){.sid-btn{transition-duration:.01ms}}
`;

export function IslandDock({
  items,
  title,
  rest,
  open: openProp,
  defaultOpen = null,
  onOpenChange,
  expanded: forceExpanded = false,
  panelWidth = 340,
  dismissible = true,
  tint,
  accent,
  radius = 22,
  className,
  style,
}: IslandDockProps) {
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [inner, setInner] = useState<string | null>(defaultOpen);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : inner;
  const active = items.find((it) => it.id === open) ?? null;

  // small at rest; unfolds on pointer, keyboard focus, an open panel, or forceExpanded
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const expanded = hovered || focused || active !== null || forceExpanded;

  const setOpen = useCallback(
    (id: string | null) => {
      if (!controlled) setInner(id);
      onOpenChange?.(id);
    },
    [controlled, onOpenChange],
  );
  const toggle = (id: string) => setOpen(open === id ? null : id);

  useEffect(() => {
    if (!dismissible || !active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [dismissible, active, setOpen]);

  const transition = reduce ? INSTANT : SPRING;
  const pop = reduce ? INSTANT : CONTENT_POP;
  const fadeIn = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.82 };
  const fadeOut = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, transition: CONTENT_EXIT };
  const start = items.filter((it) => it.side === "start");
  const end = items.filter((it) => it.side !== "start");

  const button = (it: IslandDockItem) => (
    <button
      key={it.id}
      type="button"
      className="sid-btn"
      onClick={() => toggle(it.id)}
      aria-expanded={open === it.id}
      aria-label={it.label}
      title={it.label}
    >
      {it.icon}
      {it.badge ? <span className="sid-badge" aria-hidden="true" /> : null}
    </button>
  );

  return (
    <motion.div
      ref={rootRef}
      /*
       * layoutRoot: children measure their offsets relative to the dock, not the
       * window, so moving the dock itself (scroll, a parent transform) is never
       * mistaken for the island moving and "animated back".
       */
      layoutRoot
      className={`sid-root${className ? ` ${className}` : ""}`}
      style={{
        ["--sid-pw" as string]: `${panelWidth}px`,
        ...(tint ? { ["--sid-material" as string]: tint, ["--sid-solid" as string]: tint } : null),
        ...(accent ? { ["--sid-accent" as string]: accent } : null),
        ...style,
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        // focus moving BETWEEN the island's own buttons must not collapse it
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <style href="spimi-island-dock" precedence="default">
        {CSS}
      </style>
      <motion.div
        layout
        className="sid-island"
        /* The radius must be a number in style, not only in CSS: Motion corrects
           corners during a scale morph only when it knows their value. */
        style={{ borderRadius: radius }}
        data-rest={expanded ? "false" : "true"}
        initial={reduce ? false : { opacity: 0, y: -14, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={transition}
      >
        {/*
          `layout` on the bar and its columns is scale correction: the morph scales
          the box, so content without its own `layout` gets squashed. A `layout`
          child gets the inverse scale and keeps its shape.
        */}
        <motion.div layout className="sid-bar" transition={transition}>
          <motion.div layout className="sid-side" transition={transition}>
            {start.map(button)}
          </motion.div>

          <motion.div layout className="sid-center" transition={transition}>
            {/*
              AnimatePresence instead of a bare ternary, which would swap the nodes
              in one frame. popLayout pulls the leaving node out of layout at once,
              so the bar has one width target.
            */}
            <AnimatePresence initial={false} mode="popLayout">
              {expanded ? (
                <motion.span key="open" className="sid-title" initial={fadeIn} animate={{ opacity: 1, scale: 1 }} exit={fadeOut} transition={pop}>
                  {title}
                </motion.span>
              ) : (
                <motion.span key="rest" className="sid-rest" initial={fadeIn} animate={{ opacity: 1, scale: 1 }} exit={fadeOut} transition={pop}>
                  {rest ?? title}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>

          <motion.div layout className="sid-side sid-end" transition={transition}>
            <AnimatePresence initial={false} mode="popLayout">
              {expanded && end.length ? (
                <motion.span
                  key="actions"
                  className="sid-actions"
                  initial={fadeIn}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={fadeOut}
                  /* a beat after the centre: two things popping in the same
                     millisecond read as one flash */
                  transition={reduce ? INSTANT : { ...CONTENT_POP, delay: 0.2 }}
                >
                  {end.map(button)}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </motion.div>

        {/*
          Panels fade in place (popLayout would make a leaving panel slide down
          while the island shrinks). mode="wait": the old panel must be gone before
          the new one enters, otherwise the island swells by both, then shrinks.
        */}
        <AnimatePresence initial={false} mode="wait">
          {active ? (
            <motion.div
              key={active.id}
              className="sid-panel"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, transition: CONTENT_EXIT }}
              transition={reduce ? INSTANT : CONTENT_FADE}
            >
              <motion.div className="sid-panel-inner" variants={stagger(reduce)} initial="hidden" animate="visible">
                {active.panel}
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
