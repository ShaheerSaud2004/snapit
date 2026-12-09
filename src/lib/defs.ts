// Component contracts shared by the server (prompt generation) and the client (rendering).
// No React in here: the route handler imports this file to build the system prompt.
import { defineComponent } from "@openuidev/lang-core";
import { z } from "zod/v4";

const def = <T extends z.ZodObject>(name: string, description: string, props: T) =>
  defineComponent({ name, description, props, component: null });

export const Facts = def(
  "Facts",
  "Compact grid of the key facts read off the paper (account number, period, plate, prescriber...). 2-6 items. Never repeat the amount or due date already shown by PayCard.",
  z.object({
    items: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
);

export const PayCard = def(
  "PayCard",
  "The pay action for anything that asks for money. Shows the amount, who it goes to, a due-date countdown, a slide-to-pay control and a remind-me button.",
  z.object({
    payee: z.string().describe("Who gets paid"),
    amount: z.number().describe("Amount due as a plain number, no currency symbol"),
    dueDate: z.string().describe("Due date as YYYY-MM-DD"),
    currency: z.string().optional().describe("ISO code, default USD"),
    reference: z.string().optional().describe("Account, invoice or citation number to quote when paying"),
    lateFee: z.string().optional().describe("What happens after the due date, e.g. '+$25 late fee'"),
  }),
);

export const Compare = def(
  "Compare",
  "Bar comparison of this amount against earlier ones, with a one-line verdict. Use when the paper prints previous amounts or usage, or when the user's history has earlier bills from the same payee. The LAST point is the current one.",
  z.object({
    verdict: z.string().describe("Headline, e.g. 'Up 48% on last month'"),
    points: z.array(z.object({ label: z.string(), value: z.number() })).describe("Oldest first, current last. 2-6 points."),
    unit: z.string().describe("Prefix or suffix for values: '$' or 'kWh'"),
    reason: z.string().optional().describe("Most likely cause, if the paper shows one"),
  }),
);

export const LineItems = def(
  "LineItems",
  "Itemised breakdown of charges. Flag any line that looks unusual, new, or worth questioning.",
  z.object({
    title: z.string(),
    items: z.array(
      z.object({
        label: z.string(),
        amount: z.number(),
        flag: z.string().optional().describe("Short reason this line deserves a second look"),
      }),
    ),
  }),
);

export const Deadline = def(
  "Deadline",
  "A date the user must not miss that is NOT a payment (appeal window, return-by date, event date). Has an add-to-calendar button.",
  z.object({
    label: z.string(),
    date: z.string().describe("YYYY-MM-DD"),
    note: z.string().optional(),
  }),
);

export const Letter = def(
  "Letter",
  "A fully drafted, ready-to-send letter or email the user can edit, copy or send. Write the complete body using facts from the paper and the user's profile; never leave [placeholders].",
  z.object({
    recipient: z.string().describe("Who it is addressed to"),
    subject: z.string(),
    body: z.string().describe("Full letter text with \\n line breaks"),
    sendTo: z.string().optional().describe("Email address or postal address to send it to, if printed on the paper"),
  }),
);

export const Checklist = def(
  "Checklist",
  "Tappable checklist: evidence to gather, things to bring, steps to complete.",
  z.object({
    title: z.string(),
    items: z.array(z.object({ label: z.string(), detail: z.string().optional() })),
  }),
);

export const DoseSchedule = def(
  "DoseSchedule",
  "Daily medication timeline with tap-to-mark-taken doses and a reminders switch. Turn label directions ('twice daily with food') into concrete clock times.",
  z.object({
    medication: z.string(),
    strength: z.string().describe("e.g. '500 mg capsule'"),
    directions: z.string().describe("Plain-language directions from the label"),
    doses: z
      .array(
        z.object({
          time: z.string().describe("24h HH:MM"),
          label: z.string().describe("e.g. 'With breakfast'"),
          amount: z.string().describe("e.g. '1 capsule'"),
        }),
      )
      .describe("One entry per dose in a day, in time order"),
    days: z.number().optional().describe("Length of the course in days, if it is a fixed course"),
  }),
);

export const Refill = def(
  "Refill",
  "Supply tracker: how many doses are left, when it runs out, refills remaining, and a call-the-pharmacy button.",
  z.object({
    quantity: z.number().describe("Units dispensed"),
    perDay: z.number().describe("Units taken per day"),
    filledOn: z.string().describe("Fill date YYYY-MM-DD"),
    refillsLeft: z.number().optional(),
    pharmacy: z.string().optional(),
    phone: z.string().optional(),
  }),
);

export const Alert = def(
  "Alert",
  "A short caution or tip the user should not miss: label warnings, scam signals, fee traps, things that look wrong.",
  z.object({
    tone: z.enum(["info", "warn", "danger"]),
    title: z.string(),
    body: z.string(),
  }),
);

export const FilledForm = def(
  "FilledForm",
  "The paper form rebuilt as an editable form with every field already filled in. Fill from the user's profile wherever possible. source says where each value came from: 'profile' (from the saved profile), 'paper' (printed on the form), 'ask' (only the user can answer; leave value empty. Never pre-answer a consent, permission, volunteering or yes/no choice for them).",
  z.object({
    title: z.string(),
    fields: z.array(
      z.object({
        label: z.string(),
        value: z.string(),
        source: z.enum(["profile", "paper", "ask"]),
        kind: z.enum(["text", "date", "phone", "choice", "yesno"]).optional(),
        options: z.array(z.string()).optional().describe("Choices when kind is 'choice'"),
      }),
    ),
  }),
);

export const Signature = def(
  "Signature",
  "Finger/mouse signature pad with a finish button. Put it last on anything that needs signing.",
  z.object({
    signer: z.string().describe("Name of the person signing, from the profile"),
    statement: z.string().describe("What they are agreeing to, one sentence"),
  }),
);

export const Contact = def(
  "Contact",
  "Who to call or email about this paper, with one-tap call and email.",
  z.object({
    name: z.string(),
    role: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().optional(),
    hours: z.string().optional(),
  }),
);

export const Note = def(
  "Note",
  "One or two sentences of plain explanation. Use sparingly; prefer an interactive component.",
  z.object({ text: z.string() }),
);

const leaf = z.union([
  Facts.ref,
  PayCard.ref,
  Compare.ref,
  LineItems.ref,
  Deadline.ref,
  Letter.ref,
  Checklist.ref,
  DoseSchedule.ref,
  Refill.ref,
  Alert.ref,
  FilledForm.ref,
  Signature.ref,
  Contact.ref,
  Note.ref,
]);

export const Path = def(
  "Path",
  "One option inside Paths. Its children are the screen for that choice.",
  z.object({
    label: z.string().describe("Short, e.g. 'Pay $65'"),
    hint: z.string().describe("The trade-off in a few words, e.g. 'Done in 10 seconds'"),
    children: z.array(leaf),
  }),
);

export const Paths = def(
  "Paths",
  "A fork in the road: 2-3 mutually exclusive ways to deal with the paper (pay vs contest, accept vs decline). The user taps one and sees that Path's children. Put the option you recommend first.",
  z.object({
    question: z.string().describe("e.g. 'How do you want to handle this?'"),
    paths: z.array(Path.ref),
    advice: z.string().optional().describe("One honest sentence on which path looks better and why"),
  }),
);

export const Screen = def(
  "Screen",
  "Root of every response: the screen for dealing with one piece of paper.",
  z.object({
    kind: z.enum(["bill", "ticket", "prescription", "form", "other"]),
    title: z.string().describe("What the paper is, 2-5 words, e.g. 'Electric bill'"),
    from: z.string().describe("Who sent it"),
    summary: z.string().describe("One sentence: what it wants from the user and by when"),
    children: z.array(z.union([...leaf.options, Paths.ref])),
  }),
);

export const defs = [
  Screen,
  Paths,
  Path,
  PayCard,
  Compare,
  LineItems,
  Facts,
  Deadline,
  Letter,
  Checklist,
  DoseSchedule,
  Refill,
  Alert,
  FilledForm,
  Signature,
  Contact,
  Note,
];

export const ROOT = "Screen";

export type Kind = "bill" | "ticket" | "prescription" | "form" | "other";
