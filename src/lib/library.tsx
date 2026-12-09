"use client";

import { createLibrary, defineComponent, type ComponentRenderer } from "@openuidev/react-lang";
import {
  AlertBlock,
  ChecklistBlock,
  CompareBlock,
  ContactBlock,
  DeadlineBlock,
  DoseBlock,
  FactsBlock,
  FormBlock,
  LetterBlock,
  LineItemsBlock,
  NoteBlock,
  PathBlock,
  PathsBlock,
  PayBlock,
  RefillBlock,
  ScreenBlock,
  SignatureBlock,
} from "@/components/blocks";
import { defs, ROOT } from "./defs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderers: Record<string, ComponentRenderer<any>> = {
  Screen: ScreenBlock,
  Paths: PathsBlock,
  Path: PathBlock,
  PayCard: PayBlock,
  Compare: CompareBlock,
  LineItems: LineItemsBlock,
  Facts: FactsBlock,
  Deadline: DeadlineBlock,
  Letter: LetterBlock,
  Checklist: ChecklistBlock,
  DoseSchedule: DoseBlock,
  Refill: RefillBlock,
  Alert: AlertBlock,
  FilledForm: FormBlock,
  Signature: SignatureBlock,
  Contact: ContactBlock,
  Note: NoteBlock,
};

// Same contracts the server prompt was generated from, now with a renderer attached to each.
export const library = createLibrary({
  root: ROOT,
  components: defs.map((d) =>
    defineComponent({ name: d.name, description: d.description, props: d.props, component: renderers[d.name] }),
  ),
});
