import type { jsPDF } from "jspdf";

import type { Recipe } from "./api";
import { formatMinutes, isByEye } from "./recipe";

/**
 * A recipe as a PDF, laid out like the printed reference recipe: a rule under
 * the header, title and meta on the left with the photo on the right, a bullet
 * list of ingredients, numbered preparation, a boxed tips panel.
 *
 * Built in the browser so the cook's own quantities never leave the device,
 * and so it works for the offline sample. Text is real text, not an image.
 * The standard PDF fonts are Latin only, so the Hindi quotes stay on the web
 * page; the printed recipe carries the English the way the reference does.
 */

export type PdfPhoto = { dataUrl: string; width: number; height: number; format: "JPEG" | "PNG" };

export type PdfInput = {
  recipe: Recipe;
  photo: PdfPhoto | null;
  /** True when the cook's quantities are laid over the original. */
  personalised: boolean;
  /** Indexes of ingredients whose amount is the cook's own. */
  mine: number[];
};

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const CONTENT_W = PAGE_W - 2 * M;
const BOTTOM = PAGE_H - M;

type Seg = { text: string; style: "normal" | "bold" | "italic" };

/** Standard PDF fonts cannot draw most Unicode, so keep to what they can. */
export function latin(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function pdfFileName(recipe: Recipe, personalised: boolean): string {
  const slug =
    latin(recipe.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "recipe";
  return `${slug}${personalised ? "-my-version" : ""}.pdf`;
}

export async function loadPhoto(url: string | null | undefined): Promise<PdfPhoto | null> {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    const format = blob.type === "image/png" ? "PNG" : blob.type === "image/jpeg" ? "JPEG" : null;
    if (!format) return null;

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("unreadable image"));
      image.src = dataUrl;
    });
    return { dataUrl, ...size, format };
  } catch {
    return null; // a recipe without its picture is still worth saving
  }
}

class Page {
  y = M;
  constructor(readonly doc: jsPDF) {}

  ensure(height: number) {
    if (this.y + height > BOTTOM) {
      this.doc.addPage();
      this.y = M;
    }
  }

  rule(weight: number, gray = 0) {
    this.doc.setDrawColor(gray);
    this.doc.setLineWidth(weight);
    this.doc.line(M, this.y, PAGE_W - M, this.y);
  }

  /**
   * Wrapped text made of bold, italic and plain runs on the same line, which
   * is how an ingredient reads: "1 small head of **cabbage**, thinly sliced".
   * Returns the y after the last line. With `dry`, measures without drawing.
   */
  rich(segs: Seg[], x: number, maxW: number, size: number, lineH: number, dry = false): number {
    const { doc } = this;
    doc.setFontSize(size);
    doc.setFont("helvetica", "normal");
    const spaceW = doc.getTextWidth(" ");

    let cursor = x;
    let y = this.y;
    let pendingSpace = false;
    let first = true;

    for (const seg of segs) {
      for (const token of seg.text.split(/(\s+)/)) {
        if (token === "") continue;
        if (/^\s+$/.test(token)) {
          pendingSpace = true;
          continue;
        }
        doc.setFont("helvetica", seg.style);
        const width = doc.getTextWidth(token);
        const gap = pendingSpace && cursor > x ? spaceW : 0;

        if (cursor > x && cursor + gap + width > x + maxW) {
          y += lineH;
          cursor = x;
        } else {
          cursor += gap;
        }

        if (!dry) {
          if (y + 1 > BOTTOM) {
            doc.addPage();
            y = M;
          }
          doc.setTextColor(0, 0, 0);
          doc.text(token, cursor, y + (first ? lineH * 0.78 : lineH * 0.78));
        }
        first = false;
        cursor += width;
        pendingSpace = false;
      }
    }
    return y + lineH;
  }

  square(x: number, y: number, size = 1.5) {
    this.doc.setFillColor(0, 0, 0);
    this.doc.rect(x, y, size, size, "F");
  }
}

function ingredientSegments(recipe: Recipe, index: number, mine: Set<number>): Seg[] {
  const item = recipe.ingredients[index];
  const name = latin(item.name) || "ingredient";
  const note = item.note ? latin(item.note) : "";
  const tail: Seg[] = note ? [{ text: `, ${note}`, style: "normal" }] : [];

  if (isByEye(item)) {
    return [
      { text: name, style: "bold" },
      { text: ", by eye", style: "italic" },
      ...tail,
    ];
  }
  return [
    { text: `${latin(item.amount ?? "")} `, style: "normal" },
    { text: name, style: "bold" },
    ...tail,
    ...(mine.has(index) ? [{ text: " *", style: "normal" as const }] : []),
  ];
}

export async function buildRecipePdf({ recipe, photo, personalised, mine }: PdfInput): Promise<jsPDF> {
  const { jsPDF: PDF } = await import("jspdf");
  const doc = new PDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const page = new Page(doc);
  const mineSet = new Set(mine);

  doc.setProperties({ title: latin(recipe.title), creator: "Andaaz Se" });

  /* ----- header ----- */
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(0, 0, 0);
  doc.text("Andaaz Se", M, 19);
  page.y = 25;
  page.rule(0.7);

  /* ----- hero: title, summary and meta on the left, photo on the right ----- */
  const heroTop = 34;
  const leftW = 92;
  let photoBottom = heroTop;

  const photoMaxW = 80;
  const photoMaxH = 104;
  let photoW = photoMaxW;
  if (photo) {
    const scale = Math.min(photoMaxW / photo.width, photoMaxH / photo.height);
    photoW = photo.width * scale;
    const photoH = photo.height * scale;
    doc.addImage(photo.dataUrl, photo.format, PAGE_W - M - photoW, heroTop, photoW, photoH);
    photoBottom = heroTop + photoH;
  } else {
    doc.setFillColor(240, 240, 240);
    doc.roundedRect(PAGE_W - M - photoMaxW, heroTop, photoMaxW, 60, 3, 3, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text("No photo from this video", PAGE_W - M - photoMaxW / 2, heroTop + 31, { align: "center" });
    photoBottom = heroTop + 60;
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(30);
  const titleLines = doc.splitTextToSize(latin(recipe.title) || "Recipe", leftW) as string[];
  let ly = heroTop + 12;
  for (const line of titleLines) {
    doc.text(line, M, ly);
    ly += 12;
  }

  if (recipe.description) {
    doc.setFontSize(9.5);
    ly += 4;
    const lines = doc.splitTextToSize(latin(recipe.description), leftW - 4) as string[];
    for (const line of lines) {
      doc.text(line, M, ly);
      ly += 4.8;
    }
  }

  ly += 8;
  const meta: [string, string | null][] = [
    ["PREP", formatMinutes(recipe.prepMinutes)],
    ["COOK", formatMinutes(recipe.cookMinutes)],
    ["SERVINGS", recipe.servings ? String(recipe.servings) : null],
  ];
  const colW = 30;
  meta.forEach(([label, value], i) => {
    const cx = M + i * colW + (i === 0 ? 0 : 4);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(label, cx, ly);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(value ? 0 : 120);
    doc.text(value ?? "Not stated", cx, ly + 5.5);
    doc.setTextColor(0, 0, 0);
    if (i < meta.length - 1) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.line(M + (i + 1) * colW + 1, ly - 4, M + (i + 1) * colW + 1, ly + 8);
    }
  });
  ly += 12;

  page.y = Math.max(ly, photoBottom) + 8;
  page.rule(0.7);
  page.y += 9;

  /* ----- ingredients ----- */
  page.ensure(30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Ingredients", M, page.y + 6);
  page.y += 13;

  recipe.ingredients.forEach((_, index) => {
    const segs = ingredientSegments(recipe, index, mineSet);
    const needed = page.rich(segs, M + 6, CONTENT_W - 6, 10.5, 5.2, true) - page.y;
    page.ensure(needed);
    page.square(M + 1, page.y + 1.9);
    page.y = page.rich(segs, M + 6, CONTENT_W - 6, 10.5, 5.2) + 1.4;
  });

  if (mineSet.size > 0) {
    page.ensure(8);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(90, 90, 90);
    doc.text("* Your own quantity. The video did not state it.", M + 6, page.y + 3.5);
    doc.setTextColor(0, 0, 0);
    page.y += 6;
  }
  page.y += 6;

  /* ----- preparation ----- */
  page.ensure(30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Preparation", M, page.y + 6);
  page.y += 13;

  recipe.steps.forEach((step, index) => {
    const segs: Seg[] = [{ text: latin(step.instruction), style: "normal" }];
    const needed = page.rich(segs, M + 8, CONTENT_W - 8, 10.5, 5.2, true) - page.y;
    page.ensure(needed);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.text(`${index + 1}.`, M + 1, page.y + 5.2 * 0.78);
    page.y = page.rich(segs, M + 8, CONTENT_W - 8, 10.5, 5.2);
    if (step.visualCue) {
      const cue: Seg[] = [
        { text: "Look for: ", style: "bold" },
        { text: latin(step.visualCue), style: "normal" },
      ];
      const h = page.rich(cue, M + 8, CONTENT_W - 8, 9, 4.4, true) - page.y;
      page.ensure(h);
      page.y = page.rich(cue, M + 8, CONTENT_W - 8, 9, 4.4);
    }
    page.y += 1.8;
  });
  page.y += 6;

  /* ----- tips box ----- */
  const tips = recipe.tips ?? [];
  if (tips.length > 0) {
    const inner = M + 5;
    const innerW = CONTENT_W - 10;
    let height = 5 + 8;
    for (const tip of tips) {
      const segs: Seg[] = [{ text: latin(tip.text), style: "normal" }];
      const saved = page.y;
      height += page.rich(segs, inner + 5, innerW - 5, 10, 5, true) - saved + 1.5;
    }
    height += 3;
    page.ensure(height);

    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.3);
    doc.roundedRect(M, page.y, CONTENT_W, height, 3, 3, "S");

    const top = page.y;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text("Tips", inner, top + 9);
    page.y = top + 13;
    for (const tip of tips) {
      const segs: Seg[] = [{ text: latin(tip.text), style: "normal" }];
      page.square(inner + 0.5, page.y + 1.8, 1.4);
      page.y = page.rich(segs, inner + 5, innerW - 5, 10, 5) + 1.5;
    }
    page.y = top + height + 8;
  }

  /* ----- closing block, in the place the reference puts its call to action ----- */
  page.ensure(28);
  page.y += 6;
  page.rule(0.3, 150);
  page.y += 9;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(0, 0, 0);
  doc.text("Cooked by eye, written down.", M, page.y + 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text("Made with Andaaz Se from a family cooking video.", M, page.y + 10);
  doc.setTextColor(0, 0, 0);

  const label = personalised ? "My version" : "Original recipe";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const boxW = Math.max(46, doc.getTextWidth(label) + 14);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(PAGE_W - M - boxW, page.y, boxW, 12);
  doc.text(label, PAGE_W - M - boxW / 2, page.y + 7.6, { align: "center" });

  return doc;
}

export async function downloadRecipePdf(input: PdfInput): Promise<void> {
  const doc = await buildRecipePdf(input);
  doc.save(pdfFileName(input.recipe, input.personalised));
}
