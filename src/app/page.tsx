"use client";

import "@/lib/no-devtools";
import { Renderer } from "@openuidev/react-lang";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Camera, Check, ChevronRight, ImageUp, RotateCcw, Trash2, UserRound, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { kindMeta, kindStyle } from "@/components/blocks";
import type { Kind } from "@/lib/defs";
import { library } from "@/lib/library";
import { samples, type Sample } from "@/lib/samples";
import { demoProfile, DocProvider, hasProfile, profileFields, useStore, type Doc, type Profile, type Status } from "@/lib/store";
import { clock, countdown, cx, daysUntil, fileToDataUrl, money, parseDay, shortDate, toJpeg, todayKey } from "@/lib/util";

type Mode = { mode: "live" | "demo"; provider: string | null };

/** Pulls the header fields out of a (possibly half-streamed) program so the pile can label the paper. */
function readHeader(response: string) {
  const str = `"((?:[^"\\\\]|\\\\.)*)"`;
  const m = new RegExp(`Screen\\(\\s*"(\\w+)"\\s*,\\s*${str}\\s*,\\s*${str}`).exec(response);
  if (!m) return null;
  const un = (s: string) => s.replace(/\\(.)/g, "$1");
  return { kind: m[1] as Kind, title: un(m[2]), from: un(m[3]) };
}

const clean = (text: string) =>
  text
    .replace(/^\s*```[\w-]*\s*\n?/, "")
    .replace(/\n?```\s*$/, "")
    .replace(/\n@@error[\s\S]*$/, "");

function statusOf(doc: Doc): Status {
  if (doc.error) return { label: "Couldn't read", tone: "todo" };
  if (doc.streaming) return { label: "Reading…", tone: "calm" };
  if (doc.status) return doc.status;
  const due = parseDay(doc.meta?.dueDate);
  if (due) {
    const n = daysUntil(due);
    return { label: n < 0 ? `Overdue ${countdown(due)}` : `Due ${shortDate(due)}`, tone: n <= 3 ? "todo" : "soon" };
  }
  return { label: "Ready", tone: "calm" };
}

const toneClass: Record<Status["tone"], string> = {
  todo: "chip-urgent",
  done: "chip-done",
  soon: "chip-accent",
  calm: "chip-plain",
};

export default function App() {
  const store = useStore();
  const { docs, profile, patch, add, remove } = store;
  const [openId, setOpenId] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const aborts = useRef(new Map<string, AbortController>());
  const open = docs.find((d) => d.id === openId) ?? null;

  useEffect(() => {
    fetch("/api/snap")
      .then((r) => r.json())
      .then(setMode)
      .catch(() => setMode({ mode: "demo", provider: null }));
  }, []);

  const run = useCallback(
    async (doc: Doc, sendImage: string | null) => {
      const controller = new AbortController();
      aborts.current.set(doc.id, controller);
      const fail = (message: string) => patch(doc.id, (d) => ({ ...d, streaming: false, error: message }));
      try {
        const history = docs
          .filter((d) => !d.streaming && !d.error && d.id !== doc.id)
          .slice(0, 8)
          .map((d) => ({ kind: d.kind, title: d.title, from: d.from, snapped: new Date(d.createdAt).toISOString().slice(0, 10), ...d.meta }));
        const res = await fetch("/api/snap", {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json" },
          // The sample papers belong to a made-up household, so they are read with its details until you add your own.
          body: JSON.stringify({ image: sendImage, sampleId: doc.sampleId, profile: doc.sampleId && !hasProfile(profile) ? demoProfile : profile, history, today: todayKey() }),
        });
        if (!res.ok || !res.body) {
          const info = await res.json().catch(() => null);
          return fail(info?.message ?? "Something went wrong reading that photo.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          const snapshot = text;
          patch(doc.id, (d) => ({ ...d, response: clean(snapshot), ...readHeader(snapshot) }));
        }
        const err = /\n@@error (.*)$/.exec(text)?.[1];
        const header = readHeader(text);
        if (err || !header)
          return fail(err ?? "I couldn't turn that photo into a screen. Try a sharper, straight-on photo of the whole page.");
        patch(doc.id, (d) => ({ ...d, streaming: false, response: clean(text), ...header }));
      } catch (e) {
        if ((e as Error).name !== "AbortError") fail("The connection dropped while reading. Try again.");
      } finally {
        aborts.current.delete(doc.id);
      }
    },
    [docs, patch, profile],
  );

  const start = useCallback(
    (doc: Omit<Doc, "id" | "createdAt" | "response" | "streaming" | "state">, sendImage: string | null) => {
      const full: Doc = { ...doc, id: crypto.randomUUID(), createdAt: Date.now(), response: "", streaming: true, state: {} };
      add(full);
      setOpenId(full.id);
      window.scrollTo({ top: 0 });
      void run(full, sendImage);
    },
    [add, run],
  );

  const snapSample = useCallback(
    async (sample: Sample) => {
      // With a real model behind the app the sample is read like any other photo.
      const send = mode?.mode === "live" ? (await toJpeg(sample.src)).dataUrl : null;
      start({ image: sample.src, ratio: sample.ratio, sampleId: sample.id, kind: sample.kind }, send);
    },
    [mode, start],
  );

  const snapFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) return setNotice("That is not a photo. Try a JPG, PNG or HEIC from your camera.");
      try {
        const raw = await fileToDataUrl(file);
        const [send, keep] = await Promise.all([toJpeg(raw, 1568, 0.86), toJpeg(raw, 1000, 0.72)]);
        start({ image: keep.dataUrl, ratio: keep.ratio }, send.dataUrl);
      } catch (e) {
        setNotice((e as Error).message);
      }
    },
    [start],
  );

  // Drop or paste a photo anywhere.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (file) void snapFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [snapFile]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const close = () => {
    setOpenId(null);
    window.scrollTo({ top: 0 });
  };

  const retry = (doc: Doc) => {
    aborts.current.get(doc.id)?.abort();
    remove(doc.id);
    const sample = samples.find((s) => s.id === doc.sampleId);
    if (sample) void snapSample(sample);
    else start({ image: doc.image, ratio: doc.ratio }, doc.image);
  };

  return (
    <div
      className="min-h-screen"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void snapFile(e.dataTransfer.files?.[0]);
      }}
    >
      <header className="no-print sticky top-0 z-30 border-b border-line/60 bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          {open ? (
            <button type="button" onClick={close} className="icon-btn" aria-label="Back to your pile">
              <ArrowLeft size={18} />
            </button>
          ) : null}
          <button type="button" onClick={close} className="flex items-baseline gap-2">
            <span className="font-serif text-3xl leading-none tracking-tight">
              Snap<span className="italic text-[#C2410C]">-it</span>
            </span>
          </button>
          <div className="flex-1" />
          {mode ? (
            <span className="chip chip-plain hidden sm:inline-flex" title={mode.mode === "demo" ? "No model key found. The four sample papers replay recorded answers." : `Photos are read by ${mode.provider}`}>
              <Zap size={13} /> {mode.mode === "live" ? `Live · ${mode.provider}` : "Demo mode"}
            </span>
          ) : null}
          <button type="button" onClick={() => setShowProfile(true)} className="btn btn-quiet !py-2 !pl-2 !pr-3.5">
            <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-semibold text-white">
              {(profile.name || "?").trim().charAt(0).toUpperCase()}
            </span>
            <span className="hidden sm:inline">{profile.name?.split(" ")[0] || "Profile"}</span>
          </button>
        </div>
      </header>

      {/* Keyed swap with an entrance only: an exit animation here would wait on the pile's own list animations. */}
      {open ? (
        <motion.div key={open.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
          <DocView doc={open} patch={patch} onRetry={() => retry(open)} onBack={close} />
        </motion.div>
      ) : (
        <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
          <Home docs={docs} ready={store.ready} needsProfile={store.ready && !hasProfile(profile)} onProfile={() => setShowProfile(true)} onFile={snapFile} onSample={snapSample} onOpen={setOpenId} onRemove={remove} />
        </motion.div>
      )}

      <AnimatePresence>
        {dragging ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[2rem] border-4 border-dashed border-ink bg-paper/90"
          >
            <p className="font-serif text-5xl">Drop the photo</p>
          </motion.div>
        ) : null}
        {notice ? (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-2xl bg-ink px-5 py-4 text-sm text-white shadow-xl"
          >
            {notice}
          </motion.div>
        ) : null}
        {showProfile ? <ProfileSheet profile={profile} onChange={store.setProfile} onClose={() => setShowProfile(false)} /> : null}
      </AnimatePresence>
    </div>
  );
}

/* ---------- home ---------- */

function Home({
  docs,
  ready,
  needsProfile,
  onProfile,
  onFile,
  onSample,
  onOpen,
  onRemove,
}: {
  docs: Doc[];
  ready: boolean;
  needsProfile: boolean;
  onProfile: () => void;
  onFile: (file: File | null | undefined) => void;
  onSample: (sample: Sample) => void;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const tilt = [-5, 3, -2, 5];

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <section className="grid items-center gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:pt-16">
        <div>
          <p className="eyebrow">Life admin, minus the admin</p>
          <h1 className="mt-4 font-serif text-6xl leading-[0.95] tracking-tight sm:text-7xl lg:text-[5.5rem]">
            Snap the paper.
            <br />
            <span className="italic text-[#C2410C]">Get the screen.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-ink/70">
            Bills, tickets, prescriptions, school forms. Photograph it and get the exact screen for dealing with it, already filled in.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => camera.current?.click()} className="btn bg-ink !px-6 !py-4 !text-base text-white shadow-lg shadow-ink/20 hover:bg-black">
              <Camera size={20} /> Take a photo
            </button>
            <button type="button" onClick={() => upload.current?.click()} className="btn btn-quiet !px-6 !py-4 !text-base">
              <ImageUp size={20} /> Upload one
            </button>
          </div>
          <p className="mt-3 text-sm text-muted">You can also drop or paste a photo anywhere on this page.</p>
          {needsProfile ? (
            <button type="button" onClick={onProfile} className="card mt-6 flex w-full max-w-md items-center gap-3 !p-4 text-left transition hover:shadow-md">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-white">
                <UserRound size={18} />
              </span>
              <span>
                <span className="block font-medium">Tell Snap-it who you are, once</span>
                <span className="block text-sm text-muted">Forms fill themselves and letters go out in your name. Stays on this device.</span>
              </span>
            </button>
          ) : null}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={upload} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
        </div>

        <div>
          <div className="desk relative overflow-hidden rounded-[2.25rem] p-6 pb-5 shadow-2xl shadow-ink/25 sm:p-8 sm:pb-6">
            <p className="text-center text-sm font-medium text-white/70">No paper handy? Tap one of these.</p>
            <div className="mt-6 grid grid-cols-4 items-end gap-3 sm:gap-4">
              {samples.map((sample, i) => (
                <motion.button
                  key={sample.id}
                  type="button"
                  onClick={() => onSample(sample)}
                  initial="rest"
                  animate="rest"
                  whileHover="hover"
                  whileTap="tap"
                  className="flex h-32 items-end justify-center sm:h-44"
                  aria-label={`Try the sample ${sample.name.toLowerCase()}`}
                >
                  {/* The button is the fixed hit area; only the paper inside it moves. */}
                  <motion.img
                    src={sample.src}
                    alt=""
                    variants={{
                      rest: { y: 0, rotate: tilt[i], scale: 1 },
                      hover: { y: -10, rotate: 0, scale: 1.06 },
                      tap: { y: -4, rotate: 0, scale: 0.98 },
                    }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                    className="max-h-full max-w-full origin-bottom rounded-md bg-white shadow-xl shadow-black/40"
                    style={{ aspectRatio: sample.ratio }}
                  />
                </motion.button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-4 gap-3 sm:gap-4">
              {samples.map((sample) => {
                const meta = kindMeta[sample.kind];
                return (
                  <button key={sample.id} type="button" onClick={() => onSample(sample)} className="flex flex-col items-center gap-1.5 text-center">
                    <span className="grid size-8 place-items-center rounded-full" style={{ background: meta.soft, color: meta.accent }}>
                      <meta.icon size={16} />
                    </span>
                    <span className="text-xs font-medium leading-tight text-white/85">{sample.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <Agenda docs={docs} onOpen={onOpen} />

      <section className="mt-16">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-4xl">Your pile</h2>
          {docs.length ? <span className="text-sm text-muted">{docs.length} paper{docs.length === 1 ? "" : "s"}</span> : null}
        </div>

        {ready && !docs.length ? (
          <div className="mt-5 rounded-[1.75rem] border-2 border-dashed border-ink/15 p-10 text-center">
            <p className="font-serif text-3xl text-ink/70">Nothing here yet</p>
            <p className="mt-2 text-muted">Everything you snap lands here with what it still needs from you.</p>
          </div>
        ) : (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            <AnimatePresence initial={false}>
              {docs.map((doc) => {
                const status = statusOf(doc);
                const meta = kindMeta[doc.kind ?? "other"] ?? kindMeta.other;
                return (
                  <motion.li
                    key={doc.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    style={kindStyle(doc.kind)}
                    className="group card relative flex items-center gap-4 !p-3 !pr-4"
                  >
                    <button type="button" onClick={() => onOpen(doc.id)} className="absolute inset-0 rounded-[1.75rem]" aria-label={`Open ${doc.title ?? "paper"}`} />
                    <div className="desk grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={doc.image} alt="" className="max-h-full max-w-full rounded-[3px] object-contain shadow" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                        <meta.icon size={13} /> {meta.label}
                      </p>
                      <p className="mt-0.5 truncate text-lg font-semibold leading-tight">{doc.title ?? "Reading…"}</p>
                      <p className="truncate text-sm text-muted">{doc.from ?? " "}</p>
                    </div>
                    <span className={cx("chip", toneClass[status.tone])}>{status.label}</span>
                    <button
                      type="button"
                      onClick={() => onRemove(doc.id)}
                      aria-label={`Remove ${doc.title ?? "paper"}`}
                      className="relative z-10 grid size-9 place-items-center rounded-full text-muted opacity-0 transition-opacity hover:bg-paper hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 size={16} />
                    </button>
                    <ChevronRight size={18} className="shrink-0 text-ink/30 group-hover:hidden" />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </section>
      <footer className="no-print mt-16 border-t border-line/70 pt-6 text-sm leading-relaxed text-muted">
        <p className="max-w-2xl">
          Your papers, profile and progress are stored only in this browser. A photo is sent to an AI model once, to be read. Snap-it reads carefully
          but can misread: check amounts and dates against the paper before you pay or send anything. It does not give legal or medical advice.
        </p>
      </footer>
    </main>
  );
}

/* ---------- what needs you ---------- */

type Todo = { doc: Doc; sort: number; when: string; urgent: boolean; action: string; detail?: string; amount?: number; date?: Date };

const minutesOf = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Everything in the pile that still wants something from you, soonest first. */
function todosOf(docs: Doc[]): Todo[] {
  const day = todayKey();
  const out: Todo[] = [];
  for (const doc of docs) {
    if (doc.streaming || doc.error) continue;
    const times = doc.meta?.doses;
    if (times?.length) {
      const taken = Object.entries(doc.state).find(([k]) => k.endsWith(".taken"))?.[1] as Record<string, number> | undefined;
      const left = times.map((t, i) => ({ t, i })).filter(({ i }) => !taken?.[`${day}#${i}`]);
      if (left.length) {
        const now = new Date();
        const late = minutesOf(left[0].t) < now.getHours() * 60 + now.getMinutes();
        out.push({
          doc,
          sort: -0.5,
          when: "Today",
          urgent: late,
          action: `${late ? "Dose due since" : "Next dose"} ${clock(left[0].t)}`,
          detail: `${times.length - left.length} of ${times.length} taken today`,
        });
      }
      continue;
    }
    if (doc.status?.tone === "done") continue;
    const due = parseDay(doc.meta?.dueDate);
    if (!due) continue;
    const n = daysUntil(due);
    if (n > 21) continue;
    const amount = doc.meta?.amount;
    const owed = typeof amount === "number" ? money(amount) : "";
    const label = doc.meta?.dueLabel?.replace(/\s+by:?$/i, "");
    const action =
      doc.kind === "ticket" ? `Pay ${owed} or contest`.replace("  ", " ") : doc.kind === "bill" && owed ? `Pay ${owed}` : label || (doc.kind === "form" ? "Fill in, sign and return" : owed ? `Pay ${owed}` : "Deal with it");
    // Same sender, earlier paper: say how this one compares.
    const payee = doc.meta?.payee?.toLowerCase();
    const before = payee
      ? docs.find((d) => d.id !== doc.id && d.createdAt < doc.createdAt && d.meta?.payee?.toLowerCase() === payee && typeof d.meta.amount === "number")
      : undefined;
    const diff = before && typeof amount === "number" ? amount - (before.meta!.amount as number) : 0;
    out.push({
      doc,
      sort: n,
      when: n < 0 ? `Overdue ${countdown(due)}` : n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`,
      urgent: n <= 3,
      action,
      detail: Math.abs(diff) >= 0.01 ? `${money(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than your last one from them` : doc.status?.label,
      amount: doc.kind === "ticket" ? undefined : amount,
      date: due,
    });
  }
  return out.sort((a, b) => a.sort - b.sort);
}

function Agenda({ docs, onOpen }: { docs: Doc[]; onOpen: (id: string) => void }) {
  const todos = todosOf(docs);
  const settled = docs.filter((d) => !d.streaming && !d.error).length;
  if (!settled) return null;
  const owed = todos.reduce((sum, t) => sum + (t.amount ?? 0), 0);

  if (!todos.length)
    return (
      <section className="mt-16">
        <div className="card flex items-center gap-4 !p-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0B6B4F] text-white">
            <Check size={22} />
          </span>
          <div>
            <p className="font-serif text-3xl leading-none">All caught up</p>
            <p className="mt-1 text-sm text-muted">Nothing in your pile needs you right now.</p>
          </div>
        </div>
      </section>
    );

  return (
    <section className="mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-serif text-4xl">
          {todos.length} thing{todos.length === 1 ? "" : "s"} need{todos.length === 1 ? "s" : ""} you
        </h2>
        {owed > 0 ? (
          <span className="text-sm text-muted">
            <span className="font-semibold text-ink">{money(owed)}</span> to pay
          </span>
        ) : null}
      </div>
      <ol className="card mt-5 divide-y divide-line/70 !p-0">
        {todos.map((t) => {
          const meta = kindMeta[t.doc.kind ?? "other"] ?? kindMeta.other;
          return (
            <li key={t.doc.id} style={kindStyle(t.doc.kind)}>
              <button type="button" onClick={() => onOpen(t.doc.id)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-paper/70 sm:px-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
                  {t.date ? (
                    <span className="text-center leading-none">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider">{t.date.toLocaleDateString("en-US", { month: "short" })}</span>
                      <span className="block font-serif text-2xl text-ink">{t.date.getDate()}</span>
                    </span>
                  ) : (
                    <meta.icon size={20} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold leading-tight">{t.action}</span>
                  <span className="block truncate text-sm text-muted">
                    {t.doc.title}
                    {t.detail ? ` · ${t.detail}` : ""}
                  </span>
                </span>
                <span className={cx("chip shrink-0", t.urgent ? "chip-urgent" : "chip-plain")}>{t.when}</span>
                <ChevronRight size={18} className="hidden shrink-0 text-ink/30 sm:block" />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ---------- one paper ---------- */

function DocView({
  doc,
  patch,
  onRetry,
  onBack,
}: {
  doc: Doc;
  patch: (id: string, fn: (d: Doc) => Doc) => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const waiting = doc.streaming && !doc.response;
  const style = useMemo(() => kindStyle(doc.kind), [doc.kind]);
  const stage = doc.error ? "Couldn't read this one" : waiting ? "Reading the paper…" : doc.streaming ? "Building your screen…" : "Read from this photo";

  return (
    <div style={style} className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-12 lg:pt-10">
      <aside className="no-print lg:sticky lg:top-24 lg:self-start">
        <button
          type="button"
          onClick={() => setZoom(true)}
          className="desk relative block w-full overflow-hidden rounded-[2rem] p-5 shadow-xl shadow-ink/20 max-lg:h-44 lg:p-7"
          aria-label="Look at the original photo"
        >
          <motion.div
            initial={{ rotate: -4, y: 30, opacity: 0 }}
            animate={{ rotate: -1.5, y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 160, damping: 18 }}
            className="relative mx-auto overflow-hidden rounded-md bg-white shadow-2xl shadow-black/50 max-lg:w-56"
            style={{ aspectRatio: doc.ratio }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={doc.image} alt="The paper you snapped" className="size-full object-cover" />
            {doc.streaming ? <span className="scan" /> : null}
          </motion.div>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-sm font-medium text-white">
            {doc.streaming ? (
              <span className="dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            ) : null}
            {stage}
          </span>
        </button>
      </aside>

      <main className="mt-6 max-w-2xl lg:mt-0">
        {doc.error ? (
          <div className="card">
            <p className="font-serif text-4xl leading-tight">That one didn’t work</p>
            <p className="mt-3 leading-relaxed text-ink/75">{doc.error}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                <RotateCcw size={16} /> Try again
              </button>
              <button type="button" className="btn btn-quiet" onClick={onBack}>
                Back to your pile
              </button>
            </div>
          </div>
        ) : waiting ? (
          <div className="flex flex-col gap-4" aria-busy>
            <div className="skeleton h-8 w-28 !rounded-full" />
            <div className="skeleton h-14 w-3/4 !rounded-2xl" />
            <div className="skeleton h-5 w-11/12 !rounded-full" />
            <div className="skeleton mt-2 h-56" />
            <div className="skeleton h-40" />
          </div>
        ) : (
          <DocProvider doc={doc} patch={patch}>
            <Renderer response={doc.response} library={library} isStreaming={doc.streaming} onError={(errors) => errors.length && console.warn("[openui]", errors)} />
          </DocProvider>
        )}
      </main>

      <AnimatePresence>
        {zoom ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoom(false)}
            className="no-print fixed inset-0 z-50 grid place-items-center bg-black/80 p-6 backdrop-blur-sm"
            role="dialog"
            aria-label="Original photo"
          >
            <button type="button" className="icon-btn absolute right-5 top-5" aria-label="Close">
              <X size={18} />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img initial={{ scale: 0.92 }} animate={{ scale: 1 }} src={doc.image} alt="The paper you snapped" className="max-h-full max-w-full rounded-lg bg-white shadow-2xl" />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ---------- profile ---------- */

function ProfileSheet({ profile, onChange, onClose }: { profile: Profile; onChange: (p: Profile) => void; onClose: () => void }) {
  const groups = Array.from(new Set(profileFields.map((f) => f.group)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]" />
      <motion.aside
        role="dialog"
        aria-label="Your profile"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-paper shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 p-6 pb-4">
          <div>
            <h2 className="font-serif text-4xl leading-none">What Snap-it knows</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Used to fill in forms, write letters in your name and spot papers that got your details wrong. Kept in this browser only.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close profile">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {groups.map((group) => (
            <fieldset key={group} className="card mt-4 !p-5">
              <legend className="eyebrow float-left mb-2 w-full">{group}</legend>
              {profileFields
                .filter((f) => f.group === group)
                .map((f) => (
                  <label key={f.key} className="mt-3 block clear-both">
                    <span className="text-xs text-muted">{f.label}</span>
                    <input
                      value={profile[f.key] ?? ""}
                      onChange={(e) => onChange({ ...profile, [f.key]: e.target.value })}
                      className="mt-0.5 w-full border-b border-line bg-transparent pb-1 font-medium outline-none focus:border-ink"
                    />
                  </label>
                ))}
            </fieldset>
          ))}
        </div>
        <div className="flex gap-2 border-t border-line p-4">
          <button type="button" className="btn bg-ink text-white flex-1" onClick={onClose}>
            Done
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => onChange(demoProfile)} title="Fill in a made-up household to try things out">
            <UserRound size={16} /> Demo
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => onChange({})}>
            Clear
          </button>
        </div>
      </motion.aside>
    </>
  );
}
