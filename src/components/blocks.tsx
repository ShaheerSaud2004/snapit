"use client";

// The renderers behind every component the model is allowed to use.
// Props arrive partially while the answer streams, so everything here tolerates missing values.

import { useIsStreaming } from "@openuidev/react-lang";
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  CalendarPlus,
  Car,
  Check,
  ClipboardCheck,
  Copy,
  Eraser,
  FileText,
  Info,
  Mail,
  PenLine,
  Phone,
  Pill,
  Printer,
  Receipt,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Undo2,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Kind } from "@/lib/defs";
import { useDoc, useDocState } from "@/lib/store";
import { clock, countdown, cx, daysUntil, downloadCalendar, money, parseDay, shortDate, today, todayKey } from "@/lib/util";

type P<T> = { props: Partial<T>; renderNode: (value: unknown) => React.ReactNode; statementId?: string };

export const kindMeta: Record<Kind, { label: string; icon: typeof Receipt; accent: string; soft: string }> = {
  bill: { label: "Bill", icon: Receipt, accent: "#0B6B4F", soft: "#DDF0E7" },
  ticket: { label: "Ticket", icon: Car, accent: "#C2410C", soft: "#FCE6D8" },
  prescription: { label: "Prescription", icon: Pill, accent: "#2548C9", soft: "#E1E8FD" },
  form: { label: "Form", icon: PenLine, accent: "#6D3FD6", soft: "#EBE3FC" },
  other: { label: "Paper", icon: FileText, accent: "#3F3B35", soft: "#ECE7DC" },
};

export const kindStyle = (kind?: Kind) => {
  const k = kindMeta[kind ?? "other"] ?? kindMeta.other;
  return { "--accent": k.accent, "--accent-soft": k.soft } as React.CSSProperties;
};

/* ---------- shared pieces ---------- */

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={cx("card", className)}
    >
      {children}
    </motion.section>
  );
}

const Eyebrow = ({ children }: { children: React.ReactNode }) => <p className="eyebrow">{children}</p>;

function Btn({
  children,
  onClick,
  href,
  primary,
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  primary?: boolean;
  className?: string;
}) {
  const cls = cx("btn", primary ? "btn-primary" : "btn-quiet", className);
  if (href)
    return (
      <a href={href} className={cls} onClick={onClick}>
        {children}
      </a>
    );
  return (
    <button type="button" className={cls} onClick={onClick}>
      {children}
    </button>
  );
}

function useFlash(ms = 1800): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return [on, () => setOn(true)];
}

function DueChip({ date, done }: { date: Date | null; done?: boolean }) {
  if (done) return <span className="chip chip-done">Paid</span>;
  if (!date) return null;
  const n = daysUntil(date);
  return (
    <span className={cx("chip", n <= 3 ? "chip-urgent" : "chip-accent")}>
      {n < 0 ? `Overdue · ${countdown(date)}` : `Due ${shortDate(date)} · ${countdown(date)}`}
    </span>
  );
}

/* ---------- Screen ---------- */

type ScreenProps = { kind: Kind; title: string; from: string; summary: string; children: unknown[] };

export function ScreenBlock({ props, renderNode }: P<ScreenProps>) {
  const streaming = useIsStreaming();
  const meta = kindMeta[props.kind ?? "other"] ?? kindMeta.other;
  const Icon = meta.icon;
  const children = (props.children ?? []).filter(Boolean);

  return (
    <div style={kindStyle(props.kind)} className="flex flex-col gap-4">
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="px-1 pb-1">
        <div className="flex items-center gap-2">
          <span className="chip chip-accent">
            <Icon size={14} strokeWidth={2.2} /> {meta.label}
          </span>
          {props.from ? <span className="text-sm text-muted">from {props.from}</span> : null}
        </div>
        <h1 className="mt-3 font-serif text-[2.6rem] leading-[1.02] tracking-tight text-ink sm:text-5xl">
          {props.title ?? <span className="text-muted/50">Reading…</span>}
        </h1>
        {props.summary ? <p className="mt-3 max-w-xl text-[1.05rem] leading-relaxed text-ink/75">{props.summary}</p> : null}
      </motion.header>

      {renderNode(children)}

      {streaming ? (
        <div className="card flex items-center gap-3 !py-4 text-sm text-muted" aria-live="polite">
          <span className="dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          Building the rest of your screen
        </div>
      ) : null}
    </div>
  );
}

/* ---------- PayCard ---------- */

type PayProps = { payee: string; amount: number; dueDate: string; currency: string; reference: string; lateFee: string };

function Slide({ label, onDone }: { label: string; onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [max, setMax] = useState(0);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setMax(Math.max(0, el.clientWidth - 64));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fill = useTransform(x, (v) => v + 60);
  const fade = useTransform(x, [0, Math.max(1, max * 0.55)], [1, 0]);

  return (
    <div ref={track} className="relative h-16 select-none overflow-hidden rounded-full bg-ink">
      <motion.div style={{ width: fill }} className="absolute inset-y-0 left-0 rounded-full bg-accent" />
      <motion.span
        style={{ opacity: fade }}
        className="pointer-events-none absolute inset-0 grid place-items-center pl-10 text-[0.95rem] font-medium text-white"
      >
        <span className="shimmer-text">{label}</span>
      </motion.span>
      <motion.button
        type="button"
        aria-label={`${label}. Drag right, or press Enter.`}
        drag="x"
        dragConstraints={{ left: 0, right: max }}
        dragElastic={0}
        dragMomentum={false}
        style={{ x }}
        onDragEnd={() => {
          if (x.get() > max * 0.82) {
            animate(x, max, { duration: 0.15 });
            setTimeout(onDone, 160);
          } else animate(x, 0, { type: "spring", stiffness: 400, damping: 30 });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") onDone();
        }}
        whileTap={{ scale: 0.96 }}
        className="absolute left-1 top-1 grid size-14 cursor-grab touch-none place-items-center rounded-full bg-white text-ink shadow-md active:cursor-grabbing"
      >
        <ArrowRight size={22} />
      </motion.button>
    </div>
  );
}

export function PayBlock({ props, statementId }: P<PayProps>) {
  const key = statementId ?? "pay";
  const { setStatus, setMeta } = useDoc();
  const streaming = useIsStreaming();
  const [paid, setPaid] = useDocState<number | null>(`${key}.paid`, null);
  const [reminded, flashRemind] = useFlash();
  const [copied, flashCopy] = useFlash();
  const due = parseDay(props.dueDate);
  const amount = typeof props.amount === "number" ? props.amount : NaN;
  const amountText = money(amount, props.currency || "USD");
  const [whole, cents] = amountText.split(".");

  useEffect(() => {
    if (!streaming && props.payee && Number.isFinite(amount)) setMeta({ payee: props.payee, amount, dueDate: props.dueDate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming, props.payee, amount, props.dueDate]);

  return (
    <Card className="overflow-hidden !p-0">
      <div className="p-6 pb-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Eyebrow>{paid ? "Paid to" : "Pay"}</Eyebrow>
            <p className="mt-1 text-lg font-medium text-ink">{props.payee ?? "…"}</p>
          </div>
          <DueChip date={due} done={!!paid} />
        </div>
        <p className="mt-5 font-serif text-7xl leading-none tracking-tight text-ink tabular-nums">
          {whole || "—"}
          {cents ? <span className="text-4xl text-ink/45">.{cents}</span> : null}
        </p>
        {props.lateFee && !paid ? (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
            <AlertTriangle size={14} /> {props.lateFee}
          </p>
        ) : null}
      </div>

      <div className="border-t border-line bg-paper/50 p-4">
        <AnimatePresence mode="wait" initial={false}>
          {paid ? (
            <motion.div
              key="paid"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-3 rounded-full bg-accent-soft p-2 pr-4"
            >
              <motion.span
                initial={{ scale: 0, rotate: -40 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 16, delay: 0.05 }}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-white"
              >
                <Check size={24} strokeWidth={3} />
              </motion.span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">Paid {amountText}</p>
                <p className="truncate text-xs text-muted">Demo payment. No money moved.</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost !px-3"
                onClick={() => {
                  setPaid(null);
                  setStatus(undefined);
                }}
              >
                <Undo2 size={15} /> Undo
              </button>
            </motion.div>
          ) : (
            <motion.div key="slide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Slide
                label={`Slide to pay ${amountText}`}
                onDone={() => {
                  setPaid(Date.now());
                  setStatus({ label: "Paid", tone: "done" });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!paid && due ? (
            <Btn
              onClick={() => {
                const day = new Date(due);
                day.setDate(day.getDate() - 2);
                downloadCalendar("pay-reminder.ics", [
                  {
                    title: `Pay ${props.payee}: ${amountText}`,
                    note: `Due ${shortDate(due)}.${props.reference ? ` Reference ${props.reference}.` : ""}`,
                    day: day < today() ? today() : day,
                    time: "09:00",
                  },
                ]);
                flashRemind();
                setStatus({ label: "Reminder set", tone: "calm" });
              }}
            >
              {reminded ? <BellRing size={16} /> : <Bell size={16} />}
              {reminded ? "Added to calendar" : "Remind me 2 days before"}
            </Btn>
          ) : null}
          {props.reference ? (
            <Btn
              onClick={() => {
                void navigator.clipboard?.writeText(props.reference ?? "").catch(() => {});
                flashCopy();
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : `Ref ${props.reference}`}
            </Btn>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/* ---------- Compare ---------- */

type CompareProps = { verdict: string; points: { label: string; value: number }[]; unit: string; reason: string };

export function CompareBlock({ props }: P<CompareProps>) {
  const points = (props.points ?? []).filter((p) => p && typeof p.value === "number");
  const max = Math.max(1, ...points.map((p) => p.value));
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const up = last && prev ? last.value >= prev.value : true;
  const unit = props.unit ?? "";
  const fmt = (v: number) => (unit === "$" ? `$${Math.round(v)}` : `${Math.round(v)}${unit ? ` ${unit}` : ""}`);

  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-2xl", up ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
          {up ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
        </span>
        <div>
          <Eyebrow>Compared with before</Eyebrow>
          <p className="font-serif text-3xl leading-tight text-ink">{props.verdict}</p>
        </div>
      </div>

      <div className="mt-6 flex h-40 items-end gap-2 sm:gap-3">
        {points.map((p, i) => {
          const current = i === points.length - 1;
          return (
            <div key={`${p.label}-${i}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className={cx("text-xs tabular-nums", current ? "font-semibold text-ink" : "text-muted")}>{fmt(p.value)}</span>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(6, (p.value / max) * 100)}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 18, delay: i * 0.07 }}
                className={cx("w-full max-w-16 rounded-t-xl rounded-b-md", current ? "bg-accent" : "bg-ink/10")}
              />
              <span className={cx("text-xs", current ? "font-semibold text-ink" : "text-muted")}>{p.label}</span>
            </div>
          );
        })}
      </div>
      {props.reason ? <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-ink/75">{props.reason}</p> : null}
    </Card>
  );
}

/* ---------- LineItems ---------- */

type LineProps = { title: string; items: { label: string; amount: number; flag?: string }[] };

export function LineItemsBlock({ props }: P<LineProps>) {
  const items = (props.items ?? []).filter((i) => i && i.label);
  const total = items.reduce((sum, i) => sum + (typeof i.amount === "number" ? i.amount : 0), 0);
  return (
    <Card>
      <Eyebrow>{props.title ?? "Breakdown"}</Eyebrow>
      <ul className="mt-3 divide-y divide-line">
        {items.map((item, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="text-ink">{item.label}</p>
              {item.flag ? (
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  <span className="size-1.5 rounded-full bg-amber-500" /> {item.flag}
                </p>
              ) : null}
            </div>
            <span className="shrink-0 tabular-nums text-ink">{typeof item.amount === "number" ? money(item.amount) : ""}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex items-baseline justify-between border-t-2 border-ink pt-3 font-semibold text-ink">
        <span>Total</span>
        <span className="tabular-nums">{money(total)}</span>
      </div>
    </Card>
  );
}

/* ---------- Facts ---------- */

export function FactsBlock({ props }: P<{ items: { label: string; value: string }[] }>) {
  const items = (props.items ?? []).filter((i) => i && i.label);
  return (
    <Card>
      <Eyebrow>From the paper</Eyebrow>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
        {items.map((item, i) => (
          <div key={i} className="min-w-0">
            <dt className="text-xs text-muted">{item.label}</dt>
            <dd className="mt-0.5 break-words font-medium text-ink">{item.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/* ---------- Deadline ---------- */

export function DeadlineBlock({ props }: P<{ label: string; date: string; note: string }>) {
  const { setMeta } = useDoc();
  const streaming = useIsStreaming();
  const date = parseDay(props.date);
  const [added, flash] = useFlash();
  const n = date ? daysUntil(date) : null;

  useEffect(() => {
    if (!streaming && props.date) setMeta({ dueDate: props.date, dueLabel: props.label });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming, props.date]);

  return (
    <Card className="flex items-center gap-4">
      <div className="w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-white text-center shadow-sm">
        <div className="bg-accent py-1 text-[0.65rem] font-semibold uppercase tracking-widest text-white">
          {date ? date.toLocaleDateString("en-US", { month: "short" }) : "—"}
        </div>
        <div className="py-1.5 font-serif text-3xl leading-none text-ink">{date ? date.getDate() : ""}</div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">
          {props.label}{" "}
          {date ? <span className={cx(n !== null && n <= 3 ? "text-red-600" : "text-accent")}>{countdown(date)}</span> : null}
        </p>
        {props.note ? <p className="mt-0.5 text-sm text-muted">{props.note}</p> : null}
      </div>
      {date ? (
        <button
          type="button"
          aria-label="Add to calendar"
          title="Add to calendar"
          className="icon-btn"
          onClick={() => {
            downloadCalendar("deadline.ics", [{ title: props.label ?? "Deadline", note: props.note, day: date, alarm: 24 * 60 }]);
            flash();
          }}
        >
          {added ? <Check size={18} /> : <CalendarPlus size={18} />}
        </button>
      ) : null}
    </Card>
  );
}

/* ---------- Paths ---------- */

type PathProps = { label: string; hint: string; children: unknown[] };
type PathNode = { props?: Partial<PathProps> };

export function PathsBlock({ props, renderNode, statementId }: P<{ question: string; paths: PathNode[]; advice: string }>) {
  const paths = (props.paths ?? []).filter((p) => p && p.props);
  const [picked, setPicked] = useDocState<number>(`${statementId ?? "paths"}.picked`, 0);
  const active = Math.min(picked, Math.max(0, paths.length - 1));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="font-serif text-3xl leading-tight text-ink">{props.question}</p>
        <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, paths.length)}, minmax(0, 1fr))` }}>
          {paths.map((path, i) => {
            const on = i === active;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(i)}
                className={cx(
                  "relative rounded-2xl border-2 p-4 text-left transition-colors",
                  on ? "border-accent bg-accent-soft" : "border-line bg-white hover:border-ink/25",
                )}
              >
                <span
                  className={cx(
                    "mb-3 grid size-6 place-items-center rounded-full border-2 transition-colors",
                    on ? "border-accent bg-accent text-white" : "border-ink/20",
                  )}
                >
                  {on ? <Check size={14} strokeWidth={3} /> : null}
                </span>
                <span className="block text-lg font-semibold leading-tight text-ink">{path.props?.label}</span>
                <span className="mt-1 block text-sm text-muted">{path.props?.hint}</span>
                {i === 0 ? (
                  <span className="absolute right-3 top-3 rounded-full bg-ink px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-white">
                    Suggested
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {props.advice ? (
          <p className="mt-4 flex gap-2.5 text-sm leading-relaxed text-ink/75">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-accent" /> {props.advice}
          </p>
        ) : null}
      </Card>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-4"
        >
          {renderNode((paths[active]?.props?.children ?? []).filter(Boolean))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function PathBlock({ props, renderNode }: P<PathProps>) {
  return <div className="flex flex-col gap-4">{renderNode((props.children ?? []).filter(Boolean))}</div>;
}

/* ---------- Letter ---------- */

export function LetterBlock({ props, statementId }: P<{ recipient: string; subject: string; body: string; sendTo: string }>) {
  const key = statementId ?? "letter";
  const { setStatus } = useDoc();
  const streaming = useIsStreaming();
  const [edited, setEdited] = useDocState<string | null>(`${key}.body`, null);
  const [copied, flash] = useFlash();
  const body = edited ?? props.body ?? "";
  const isEmail = /@/.test(props.sendTo ?? "");
  const mailto = `mailto:${isEmail ? props.sendTo : ""}?subject=${encodeURIComponent(props.subject ?? "")}&body=${encodeURIComponent(body)}`;

  return (
    <Card className="!p-0">
      <div className="flex items-center justify-between gap-3 px-6 pt-5">
        <Eyebrow>Drafted for you</Eyebrow>
        <span className="text-xs text-muted">Tap the text to edit</span>
      </div>
      <div className="letter mx-4 mt-3 rounded-2xl border border-line bg-[#FFFEFA] p-5 shadow-sm">
        <p className="text-xs text-muted">To</p>
        <p className="font-medium text-ink">{props.recipient}</p>
        {props.sendTo ? <p className="text-sm text-muted">{props.sendTo}</p> : null}
        <p className="mt-3 border-y border-line py-2 text-sm font-medium text-ink">{props.subject}</p>
        <textarea
          aria-label="Letter text"
          className="mt-3 block w-full resize-none bg-transparent font-serif text-[1.08rem] leading-relaxed text-ink outline-none"
          style={{ fieldSizing: "content" } as React.CSSProperties}
          rows={Math.max(6, body.split("\n").length + 2)}
          value={body}
          readOnly={streaming}
          onChange={(e) => setEdited(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2 p-4">
        <Btn primary href={mailto} onClick={() => setStatus({ label: "Appeal drafted", tone: "calm" })}>
          <Mail size={16} /> {isEmail ? "Open in Mail" : "Email it"}
        </Btn>
        <Btn
          onClick={() => {
            void navigator.clipboard?.writeText(`${props.subject ?? ""}\n\n${body}`).catch(() => {});
            flash();
            setStatus({ label: "Appeal drafted", tone: "calm" });
          }}
        >
          {copied ? <ClipboardCheck size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}
        </Btn>
        {edited !== null ? (
          <Btn onClick={() => setEdited(null)}>
            <Undo2 size={16} /> Reset
          </Btn>
        ) : null}
      </div>
    </Card>
  );
}

/* ---------- Checklist ---------- */

export function ChecklistBlock({ props, statementId }: P<{ title: string; items: { label: string; detail?: string }[] }>) {
  const items = (props.items ?? []).filter((i) => i && i.label);
  const [done, setDone] = useDocState<number[]>(`${statementId ?? "check"}.done`, []);
  const toggle = (i: number) => setDone(done.includes(i) ? done.filter((d) => d !== i) : [...done, i]);
  const count = items.filter((_, i) => done.includes(i)).length;

  return (
    <Card>
      <div className="flex items-center justify-between">
        <Eyebrow>{props.title ?? "Checklist"}</Eyebrow>
        <span className={cx("chip", count === items.length && items.length ? "chip-done" : "chip-plain")}>
          {count} of {items.length}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((item, i) => {
          const on = done.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(i)}
                className={cx(
                  "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                  on ? "border-transparent bg-accent-soft" : "border-line bg-white hover:border-ink/25",
                )}
              >
                <span
                  className={cx(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-colors",
                    on ? "border-accent bg-accent text-white" : "border-ink/20",
                  )}
                >
                  {on ? (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
                      <Check size={15} strokeWidth={3} />
                    </motion.span>
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className={cx("block font-medium", on ? "text-ink/55 line-through" : "text-ink")}>{item.label}</span>
                  {item.detail ? <span className="mt-0.5 block text-sm text-muted">{item.detail}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------- DoseSchedule ---------- */

type Dose = { time: string; label: string; amount: string };
type DoseProps = { medication: string; strength: string; directions: string; doses: Dose[]; days: number };

export function DoseBlock({ props, statementId }: P<DoseProps>) {
  const key = statementId ?? "dose";
  const { setStatus, setMeta } = useDoc();
  const streaming = useIsStreaming();
  const doses = (props.doses ?? []).filter((d) => d && d.time);
  const doseTimes = doses.map((d) => d.time).join(",");
  useEffect(() => {
    if (!streaming && doseTimes) setMeta({ doses: doseTimes.split(",") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming, doseTimes]);
  const day = todayKey();
  const [taken, setTaken] = useDocState<Record<string, number>>(`${key}.taken`, {});
  const [reminders, setReminders] = useDocState<boolean>(`${key}.reminders`, false);
  const [startedOn] = useState(() => todayKey());
  const [start, setStart] = useDocState<string>(`${key}.start`, startedOn);
  const takenToday = doses.filter((_, i) => taken[`${day}#${i}`]).length;
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const minutes = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  const nextIndex = doses.findIndex((d, i) => !taken[`${day}#${i}`] && minutes(d.time) >= nowMinutes - 90);
  const startDay = parseDay(start) ?? today();
  const dayNumber = Math.max(1, daysUntil(startDay) * -1 + 1);
  const ringSize = 64;
  const r = 27;
  const circumference = 2 * Math.PI * r;
  const progress = doses.length ? takenToday / doses.length : 0;

  return (
    <Card className="!p-0">
      <div className="flex items-center gap-4 p-6 pb-4">
        <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
          <svg width={ringSize} height={ringSize} className="-rotate-90">
            <circle cx={ringSize / 2} cy={ringSize / 2} r={r} fill="none" stroke="var(--accent-soft)" strokeWidth="7" />
            <motion.circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={r}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animate={{ strokeDashoffset: circumference * (1 - progress) }}
              initial={{ strokeDashoffset: circumference }}
              transition={{ type: "spring", stiffness: 90, damping: 18 }}
            />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums text-ink">
            {takenToday}/{doses.length}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <Eyebrow>Today{props.days ? ` · day ${Math.min(dayNumber, props.days)} of ${props.days}` : ""}</Eyebrow>
          <p className="font-serif text-3xl leading-tight text-ink">{props.medication}</p>
          <p className="text-sm text-muted">{props.strength}</p>
        </div>
      </div>

      {props.directions ? <p className="mx-6 rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed text-ink/80">“{props.directions}”</p> : null}

      <ol className="relative mt-4 px-6">
        <span className="absolute bottom-6 left-[2.95rem] top-6 w-px bg-line" aria-hidden />
        {doses.map((dose, i) => {
          const id = `${day}#${i}`;
          const at = taken[id];
          const isNext = i === nextIndex;
          return (
            <li key={i} className="relative flex items-center gap-4 py-2.5">
              <button
                type="button"
                aria-pressed={!!at}
                aria-label={at ? `Undo ${clock(dose.time)} dose` : `Mark ${clock(dose.time)} dose as taken`}
                onClick={() => {
                  const next = { ...taken };
                  if (at) delete next[id];
                  else next[id] = Date.now();
                  setTaken(next);
                  if (start !== startedOn && Object.keys(taken).length === 0) setStart(startedOn);
                }}
                className={cx(
                  "relative z-10 grid size-12 shrink-0 place-items-center rounded-full border-2 transition-colors",
                  at ? "border-accent bg-accent text-white" : isNext ? "border-accent bg-white text-accent" : "border-line bg-white text-muted hover:border-ink/30",
                )}
              >
                {at ? (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 16 }}>
                    <Check size={22} strokeWidth={3} />
                  </motion.span>
                ) : (
                  <Pill size={20} />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cx("text-lg font-semibold tabular-nums", at ? "text-ink/45 line-through" : "text-ink")}>{clock(dose.time)}</p>
                <p className="truncate text-sm text-muted">
                  {dose.amount} · {dose.label}
                </p>
              </div>
              {at ? (
                <span className="chip chip-done">Taken {new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
              ) : isNext ? (
                <span className="chip chip-accent">Next</span>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="mt-3 flex items-center justify-between gap-4 border-t border-line bg-paper/50 px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {reminders ? <BellRing size={20} className="shrink-0 text-accent" /> : <Bell size={20} className="shrink-0 text-muted" />}
          <div className="min-w-0">
            <p className="font-medium text-ink">Remind me at each dose</p>
            <p className="truncate text-sm text-muted">
              {reminders ? "Added to your calendar with alerts" : `${doses.length} alerts a day${props.days ? ` for ${props.days} days` : ""}`}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={reminders}
          aria-label="Remind me at each dose"
          onClick={() => {
            const on = !reminders;
            setReminders(on);
            setStatus(on ? { label: "Reminders on", tone: "done" } : undefined);
            if (on)
              downloadCalendar(
                "dose-reminders.ics",
                doses.map((d) => ({
                  title: `${props.medication}: ${d.amount}`,
                  note: `${d.label}. ${props.directions ?? ""}`,
                  day: today(),
                  time: d.time,
                  repeatDays: props.days ?? 30,
                })),
              );
          }}
          className={cx("relative h-8 w-14 shrink-0 rounded-full transition-colors", reminders ? "bg-accent" : "bg-ink/15")}
        >
          <motion.span
            layout
            transition={{ type: "spring", stiffness: 600, damping: 32 }}
            className={cx("absolute top-1 size-6 rounded-full bg-white shadow", reminders ? "right-1" : "left-1")}
          />
        </button>
      </div>
    </Card>
  );
}

/* ---------- Refill ---------- */

type RefillProps = { quantity: number; perDay: number; filledOn: string; refillsLeft: number; pharmacy: string; phone: string };

export function RefillBlock({ props }: P<RefillProps>) {
  const quantity = props.quantity ?? 0;
  const perDay = props.perDay || 1;
  const filled = parseDay(props.filledOn) ?? today();
  const elapsed = Math.max(0, -daysUntil(filled));
  const left = Math.max(0, quantity - elapsed * perDay);
  const runsOut = new Date(filled);
  runsOut.setDate(runsOut.getDate() + Math.ceil(quantity / perDay));
  const pct = quantity ? (left / quantity) * 100 : 0;
  const noRefills = props.refillsLeft === 0;

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <Eyebrow>Supply</Eyebrow>
        <span className="text-sm text-muted">Runs out {shortDate(runsOut)}</span>
      </div>
      <p className="mt-2 font-serif text-4xl leading-none text-ink">
        {left} <span className="text-xl text-ink/45">of {quantity} left</span>
      </p>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-accent-soft">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 80, damping: 18 }}
          className="h-full rounded-full bg-accent"
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink/75">
          {props.refillsLeft === undefined
            ? null
            : noRefills
              ? "No refills. This is the whole course."
              : `${props.refillsLeft} refill${props.refillsLeft === 1 ? "" : "s"} left.`}
        </p>
        {props.phone ? (
          <Btn href={`tel:${props.phone.replace(/[^\d+]/g, "")}`}>
            <Phone size={16} /> Call {props.pharmacy ?? "pharmacy"}
          </Btn>
        ) : null}
      </div>
    </Card>
  );
}

/* ---------- Alert ---------- */

export function AlertBlock({ props }: P<{ tone: "info" | "warn" | "danger"; title: string; body: string }>) {
  const tone = props.tone ?? "info";
  const styles = {
    info: { wrap: "bg-accent-soft border-transparent", icon: "text-accent", Icon: Info },
    warn: { wrap: "bg-amber-50 border-amber-200", icon: "text-amber-600", Icon: AlertTriangle },
    danger: { wrap: "bg-red-50 border-red-200", icon: "text-red-600", Icon: ShieldAlert },
  }[tone];
  return (
    <motion.aside
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className={cx("flex gap-3.5 rounded-3xl border p-5", styles.wrap)}
      role={tone === "info" ? "note" : "alert"}
    >
      <styles.Icon size={22} className={cx("mt-0.5 shrink-0", styles.icon)} />
      <div>
        <p className="font-semibold text-ink">{props.title}</p>
        <p className="mt-1 text-[0.95rem] leading-relaxed text-ink/75">{props.body}</p>
      </div>
    </motion.aside>
  );
}

/* ---------- FilledForm ---------- */

type Field = { label: string; value: string; source: "profile" | "paper" | "ask"; kind?: string; options?: string[] };

export function FormBlock({ props, statementId }: P<{ title: string; fields: Field[] }>) {
  const key = statementId ?? "form";
  const fields = (props.fields ?? []).filter((f) => f && f.label);
  const [values, setValues] = useDocState<Record<number, string>>(`${key}.values`, {});
  const value = (i: number) => values[i] ?? fields[i]?.value ?? "";
  const set = (i: number, v: string) => setValues({ ...values, [i]: v });
  const filledForYou = fields.filter((f) => f.source !== "ask" && f.value).length;
  const missing = fields.filter((_, i) => !value(i).trim()).length;

  return (
    <Card className="!p-0">
      <div className="flex items-center justify-between gap-3 p-6 pb-2">
        <div>
          <Eyebrow>{props.title ?? "Form"}</Eyebrow>
          <p className="mt-1 font-serif text-3xl leading-tight text-ink">
            {filledForYou} of {fields.length} filled in for you
          </p>
        </div>
        <span className={cx("chip shrink-0", missing ? "chip-urgent" : "chip-done")}>{missing ? `${missing} need you` : "Complete"}</span>
      </div>

      <div className="flex flex-col px-3 pb-3">
        {fields.map((field, i) => {
          const v = value(i);
          const ask = field.source === "ask";
          const options = field.kind === "yesno" ? ["Yes", "No"] : field.kind === "choice" ? (field.options ?? []) : null;
          const empty = !v.trim();
          return (
            <div key={i} className={cx("rounded-2xl px-3 py-3 transition-colors", ask && empty && "bg-amber-50 ring-1 ring-amber-200")}>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={`${key}-${i}`} className="text-sm text-muted">
                  {field.label}
                </label>
                {field.source === "profile" && values[i] === undefined ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-accent">
                    <UserRound size={12} /> From your profile
                  </span>
                ) : field.source === "paper" && values[i] === undefined ? (
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <FileText size={12} /> From the paper
                  </span>
                ) : ask && empty ? (
                  <span className="text-xs font-medium text-amber-700">Your call</span>
                ) : null}
              </div>
              {options ? (
                <div id={`${key}-${i}`} role="radiogroup" aria-label={field.label} className="mt-2 flex flex-wrap gap-2">
                  {options.map((opt) => {
                    const on = v === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => set(i, opt)}
                        className={cx(
                          "rounded-full border-2 px-4 py-2 text-[0.95rem] font-medium transition-colors",
                          on ? "border-accent bg-accent text-white" : "border-line bg-white text-ink hover:border-ink/30",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <input
                  id={`${key}-${i}`}
                  type={field.kind === "date" ? "date" : field.kind === "phone" ? "tel" : "text"}
                  value={v}
                  placeholder="Tap to fill in"
                  onChange={(e) => set(i, e.target.value)}
                  className="mt-1 w-full border-b border-line bg-transparent pb-1 text-lg font-medium text-ink outline-none transition-colors placeholder:font-normal placeholder:text-muted/60 focus:border-accent"
                />
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Signature ---------- */

export function SignatureBlock({ props, statementId }: P<{ signer: string; statement: string }>) {
  const key = statementId ?? "sign";
  const { setStatus } = useDoc();
  const [signed, setSigned] = useDocState<string | null>(`${key}.image`, null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!;
    const rect = c.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * c.width, y: ((e.clientY - rect.top) / rect.height) * c.height };
  };
  const clear = () => {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  if (signed)
    return (
      <Card className="text-center">
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 16 }}
          className="mx-auto grid size-14 place-items-center rounded-full bg-accent text-white"
        >
          <Check size={28} strokeWidth={3} />
        </motion.span>
        <p className="mt-3 font-serif text-3xl text-ink">Signed and ready</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={signed} alt={`Signature of ${props.signer}`} className="mx-auto mt-2 h-20 object-contain" />
        <p className="text-sm text-muted">
          {props.signer} · {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Btn primary onClick={() => window.print()}>
            <Printer size={16} /> Print or save as PDF
          </Btn>
          <Btn
            onClick={() => {
              setSigned(null);
              setStatus(undefined);
            }}
          >
            <Undo2 size={16} /> Sign again
          </Btn>
        </div>
      </Card>
    );

  return (
    <Card>
      <Eyebrow>Sign here</Eyebrow>
      <p className="mt-1 text-[0.95rem] leading-relaxed text-ink/80">{props.statement}</p>
      <div className="relative mt-4 overflow-hidden rounded-2xl border-2 border-dashed border-ink/20 bg-[#FFFEFA]">
        <canvas
          ref={canvas}
          width={900}
          height={300}
          aria-label="Signature pad"
          className="block h-40 w-full cursor-crosshair touch-none"
          onPointerDown={(e) => {
            const ctx = canvas.current!.getContext("2d")!;
            const p = point(e);
            drawing.current = true;
            canvas.current!.setPointerCapture(e.pointerId);
            ctx.lineWidth = 4.5;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = "#1C1B18";
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const ctx = canvas.current!.getContext("2d")!;
            const p = point(e);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            if (!hasInk) setHasInk(true);
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
        <span className="pointer-events-none absolute inset-x-6 bottom-9 border-b border-ink/25" />
        <span className="pointer-events-none absolute bottom-2.5 left-6 text-xs text-muted">✕ {props.signer}</span>
        {!hasInk ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center pb-6 font-serif text-2xl italic text-ink/25">
            Sign with your finger
          </span>
        ) : null}
      </div>
      <div className="mt-4 flex gap-2">
        <Btn
          primary
          className={cx("flex-1", !hasInk && "pointer-events-none opacity-40")}
          onClick={() => {
            if (!hasInk || !canvas.current) return;
            setSigned(canvas.current.toDataURL("image/png"));
            setStatus({ label: "Signed", tone: "done" });
          }}
        >
          <PenLine size={16} /> Sign and finish
        </Btn>
        <Btn onClick={clear}>
          <Eraser size={16} /> Clear
        </Btn>
      </div>
    </Card>
  );
}

/* ---------- Contact / Note ---------- */

export function ContactBlock({ props }: P<{ name: string; role: string; phone: string; email: string; hours: string }>) {
  return (
    <Card className="flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1">
        <Eyebrow>{props.role ?? "Need a human?"}</Eyebrow>
        <p className="mt-0.5 font-medium text-ink">{props.name}</p>
        {props.hours ? <p className="text-sm text-muted">{props.hours}</p> : null}
      </div>
      <div className="flex gap-2">
        {props.phone ? (
          <Btn href={`tel:${props.phone.replace(/[^\d+]/g, "")}`}>
            <Phone size={16} /> {props.phone}
          </Btn>
        ) : null}
        {props.email ? (
          <a href={`mailto:${props.email}`} className="icon-btn" aria-label={`Email ${props.name}`} title={props.email}>
            <Mail size={18} />
          </a>
        ) : null}
      </div>
    </Card>
  );
}

export function NoteBlock({ props }: P<{ text: string }>) {
  return (
    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-1 text-[1.02rem] leading-relaxed text-ink/75">
      {props.text}
    </motion.p>
  );
}
