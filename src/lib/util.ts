export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function money(amount: number, currency = "USD") {
  if (!Number.isFinite(amount)) return "";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

/** Parses YYYY-MM-DD as a local date (new Date("2026-12-22") would be UTC and can slip a day). */
export function parseDay(value?: string | null): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function today() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function daysUntil(date: Date) {
  return Math.round((date.getTime() - today().getTime()) / 86_400_000);
}

export function shortDate(date: Date) {
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

export function countdown(date: Date) {
  const n = daysUntil(date);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  if (n < 0) return `${-n} days ago`;
  return `in ${n} days`;
}

export function clock(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  if (!m) return hhmm ?? "";
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/* ---------- calendar files ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
const icsDay = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export type CalEvent = {
  title: string;
  note?: string;
  day: Date;
  /** "HH:MM" for a timed event; omit for all-day */
  time?: string;
  /** repeat daily this many times */
  repeatDays?: number;
  /** minutes before to alert */
  alarm?: number;
};

export function downloadCalendar(filename: string, events: CalEvent[]) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Snap-it//EN"];
  events.forEach((e, i) => {
    lines.push("BEGIN:VEVENT", `UID:${Date.now()}-${i}@snapit`, `DTSTAMP:${icsDay(new Date())}T000000Z`);
    if (e.time) {
      const [h, m] = e.time.split(":").map(Number);
      lines.push(`DTSTART:${icsDay(e.day)}T${pad(h)}${pad(m)}00`, "DURATION:PT10M");
    } else {
      const next = new Date(e.day);
      next.setDate(next.getDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${icsDay(e.day)}`, `DTEND;VALUE=DATE:${icsDay(next)}`);
    }
    if (e.repeatDays && e.repeatDays > 1) lines.push(`RRULE:FREQ=DAILY;COUNT=${e.repeatDays}`);
    lines.push(`SUMMARY:${icsText(e.title)}`);
    if (e.note) lines.push(`DESCRIPTION:${icsText(e.note)}`);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:-PT${e.alarm ?? 0}M`, "END:VALARM");
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- photos ---------- */

/** Loads any image source and returns a JPEG data URL no larger than `max` on its long edge. */
export function toJpeg(src: string, max = 1568, quality = 0.86): Promise<{ dataUrl: string; ratio: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 1000;
      const scale = Math.min(1, max / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Could not read that image."));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve({ dataUrl: canvas.toDataURL("image/jpeg", quality), ratio: w / h });
    };
    img.onerror = () => reject(new Error("That file is not a photo I can open."));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}
