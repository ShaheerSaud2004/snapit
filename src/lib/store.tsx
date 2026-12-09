"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Kind } from "./defs";

export type Tone = "todo" | "done" | "soon" | "calm";
export type Status = { label: string; tone: Tone };

export type Doc = {
  id: string;
  createdAt: number;
  /** data URL of the photo, or the URL of a sample paper */
  image: string;
  ratio: number;
  sampleId?: string;
  response: string;
  streaming: boolean;
  error?: string;
  kind?: Kind;
  title?: string;
  from?: string;
  status?: Status;
  /** what the paper asked for, kept so later papers can be compared against it */
  meta?: { payee?: string; amount?: number; dueDate?: string; /** what the due date is for, when the paper says */ dueLabel?: string; /** dose times (HH:MM) for a medicine */ doses?: string[] };
  /** per-component UI state: paid, ticked, typed, signed */
  state: Record<string, unknown>;
};

export type Profile = Record<string, string>;

export const profileFields: { key: string; label: string; group: string }[] = [
  { key: "name", label: "Your name", group: "You" },
  { key: "phone", label: "Phone", group: "You" },
  { key: "email", label: "Email", group: "You" },
  { key: "address", label: "Address", group: "You" },
  { key: "vehicle", label: "Vehicle", group: "You" },
  { key: "plate", label: "Licence plate", group: "You" },
  { key: "child", label: "Child's name", group: "Family" },
  { key: "childBorn", label: "Child's date of birth", group: "Family" },
  { key: "childSchool", label: "School, grade and teacher", group: "Family" },
  { key: "emergency", label: "Emergency contact", group: "Family" },
  { key: "emergencyPhone", label: "Emergency contact phone", group: "Family" },
  { key: "medical", label: "Allergies and medical notes", group: "Family" },
  { key: "doctor", label: "Doctor", group: "Family" },
];

export const demoProfile: Profile = {
  name: "Maya Rahman",
  phone: "(503) 555-0142",
  email: "maya.rahman@example.com",
  address: "14 Alder Court, Apt 3B, Portland, OR 97214",
  vehicle: "2019 Honda Civic, gray",
  plate: "7KLM 204 (Oregon)",
  child: "Zayd Rahman",
  childBorn: "2017-04-09",
  childSchool: "Lincoln Elementary, 4th grade, Ms. Okafor",
  emergency: "Idris Rahman (uncle)",
  emergencyPhone: "(503) 555-0177",
  medical: "Zayd: peanut allergy, carries an EpiPen",
  doctor: "Dr. Lena Park, (503) 555-0190",
};

/** True once the person has told Snap-it anything about themselves. */
export const hasProfile = (p: Profile) => Object.values(p).some((v) => v?.trim());

const DOCS_KEY = "snapit.docs.v1";
const PROFILE_KEY = "snapit.profile.v1";
const MAX_DOCS = 12;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useStore() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [profile, setProfile] = useState<Profile>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // A paper that was still streaming when the tab closed can never finish.
    const saved = read<Doc[]>(DOCS_KEY, []).filter((d) => !d.streaming && d.response);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDocs(saved);
    setProfile(read<Profile>(PROFILE_KEY, {}));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const keep = docs.filter((d) => !d.streaming).slice(0, MAX_DOCS);
    try {
      localStorage.setItem(DOCS_KEY, JSON.stringify(keep));
    } catch {
      // Storage is full of photos: keep the newest few.
      try {
        localStorage.setItem(DOCS_KEY, JSON.stringify(keep.slice(0, 4)));
      } catch {}
    }
  }, [docs, ready]);

  useEffect(() => {
    if (ready) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }, [profile, ready]);

  const patch = useCallback((id: string, fn: (d: Doc) => Doc) => {
    setDocs((all) => all.map((d) => (d.id === id ? fn(d) : d)));
  }, []);
  const add = useCallback((doc: Doc) => setDocs((all) => [doc, ...all]), []);
  const remove = useCallback((id: string) => setDocs((all) => all.filter((d) => d.id !== id)), []);

  return { docs, profile, setProfile, ready, patch, add, remove };
}

/* ---------- per-paper context used by the generated components ---------- */

type DocApi = {
  doc: Doc;
  get: <T>(key: string, fallback: T) => T;
  set: (key: string, value: unknown) => void;
  setStatus: (status: Status | undefined) => void;
  setMeta: (meta: Doc["meta"]) => void;
};

const DocContext = createContext<DocApi | null>(null);

export function DocProvider({
  doc,
  patch,
  children,
}: {
  doc: Doc;
  patch: (id: string, fn: (d: Doc) => Doc) => void;
  children: React.ReactNode;
}) {
  const ref = useRef(doc);
  ref.current = doc;
  const id = doc.id;

  const api = useMemo<DocApi>(
    () => ({
      doc,
      get: (key, fallback) => (key in doc.state ? (doc.state[key] as typeof fallback) : fallback),
      set: (key, value) => patch(id, (d) => ({ ...d, state: { ...d.state, [key]: value } })),
      setStatus: (status) =>
        patch(id, (d) => (d.status?.label === status?.label && d.status?.tone === status?.tone ? d : { ...d, status })),
      setMeta: (meta) =>
        patch(id, (d) => {
          // A paper can carry several dates: the pile tracks the soonest one.
          const later = meta?.dueDate && d.meta?.dueDate && meta.dueDate > d.meta.dueDate;
          const next = later ? { ...meta, ...d.meta } : { ...d.meta, ...meta };
          return JSON.stringify(d.meta) === JSON.stringify(next) ? d : { ...d, meta: next };
        }),
    }),
    [doc, id, patch],
  );
  return <DocContext.Provider value={api}>{children}</DocContext.Provider>;
}

export function useDoc() {
  const ctx = useContext(DocContext);
  if (!ctx) throw new Error("Generated components must render inside a DocProvider");
  return ctx;
}

/** Component state that survives reloads, stored on the paper it belongs to. */
export function useDocState<T>(key: string, initial: T): [T, (value: T) => void] {
  const { get, set } = useDoc();
  return [get(key, initial), (value: T) => set(key, value)];
}
