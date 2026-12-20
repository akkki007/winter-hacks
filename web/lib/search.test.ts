import { describe, expect, it } from "vitest";

import { excerpt, fold, isEmpty, matches, parseQuery, splitMarks, touches } from "./search";

describe("parseQuery", () => {
  it("is empty for blank input", () => {
    expect(isEmpty(parseQuery("   "))).toBe(true);
  });

  it("expands romanised Hindi and English to the Devanagari in her quotes", () => {
    const [group] = parseQuery("Paani").groups;
    expect(group).toContain("पानी");
    expect(group).toContain("water");
    expect(parseQuery("water").groups[0]).toContain("पानी");
  });

  it("does not expand a short fragment into unrelated words", () => {
    expect(parseQuery("pan").groups[0]).toEqual(["pan"]);
  });

  it("expands a long enough prefix while the word is still being typed", () => {
    expect(parseQuery("turm").groups[0]).toContain("हल्दी");
  });
});

describe("matches", () => {
  it("finds a Hindi quote from an English word", () => {
    expect(matches(["पानी डाल कर के पकाओगे"], parseQuery("water"))).toBe(true);
  });

  it("needs every typed word to be found", () => {
    expect(matches(["Add water"], parseQuery("water oil"))).toBe(false);
    expect(matches(["Add water", "Heat the oil"], parseQuery("water oil"))).toBe(true);
  });

  it("ignores case and the nukta", () => {
    expect(matches(["प्याज़ काट लो"], parseQuery("pyaz"))).toBe(true);
    expect(matches(["Add Yogurt"], parseQuery("yogurt"))).toBe(true);
  });

  it("matches a timestamp", () => {
    expect(matches(["0:27"], parseQuery("0:27"))).toBe(true);
  });

  it("never matches an empty query", () => {
    expect(matches(["anything"], parseQuery(""))).toBe(false);
  });
});

describe("touches", () => {
  it("is true when any typed word appears in that one text", () => {
    expect(touches("Heat the oil", parseQuery("water oil"))).toBe(true);
    expect(touches("Heat the ghee", parseQuery("water oil"))).toBe(false);
  });
});

describe("excerpt", () => {
  const cue = "At 26.5s, the pan shows a mixture of meat and green liquid. At 27.9s, a hand adds water.";

  it("starts shortly before a late match, at a word", () => {
    const cut = excerpt(cue, parseQuery("water"));
    expect(cut.startsWith("…")).toBe(true);
    expect(cut).toContain("water");
    expect(cut.length).toBeLessThan(cue.length);
    expect(cut.slice(1, 2)).not.toBe(" ");
  });

  it("leaves text alone when the match is near the start", () => {
    expect(excerpt("Add water to the pan", parseQuery("water"))).toBe("Add water to the pan");
  });

  it("leaves text alone when nothing matches", () => {
    expect(excerpt(cue, parseQuery("ghee"))).toBe(cue);
  });
});

describe("splitMarks", () => {
  it("marks the matching run in a Hindi quote", () => {
    expect(splitMarks("जब पानी सुख गया", parseQuery("paani"))).toEqual([
      { text: "जब ", hit: false },
      { text: "पानी", hit: true },
      { text: " सुख गया", hit: false },
    ]);
  });

  it("keeps the nukta inside the marked run", () => {
    const pieces = splitMarks("प्याज़ डालो", parseQuery("onion"));
    expect(pieces[0]).toEqual({ text: "प्याज़".normalize("NFC"), hit: true });
    expect(fold(pieces[0].text)).toBe("प्याज");
  });

  it("keeps the original casing", () => {
    expect(splitMarks("Add Water now", parseQuery("water"))).toEqual([
      { text: "Add ", hit: false },
      { text: "Water", hit: true },
      { text: " now", hit: false },
    ]);
  });

  it("returns the text unmarked for an empty query", () => {
    expect(splitMarks("Heat oil", parseQuery(""))).toEqual([{ text: "Heat oil", hit: false }]);
  });
});
