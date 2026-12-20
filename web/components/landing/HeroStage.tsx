"use client";

import { useEffect, useState } from "react";

import sample from "../../fixtures/sample.json";
import { formatTime, stepStartMs, type JobStatus } from "../../lib/api";
import { BrandMark } from "../Brand";
import { Icon } from "../Icon";
import { Dabba } from "./Dabba";

/*
 * Everything the hero shows comes from the sample recipe: the step times are
 * where its steps land, the captions are three of her quotes with the spans
 * they were pinned to, and the card lists three of its six by-eye amounts.
 * The measures being typed in are what a reader would save in My version.
 */
const JOB = sample as JobStatus;
const EVIDENCE = JOB.evidence ?? [];
const STEPS = JOB.recipe?.steps ?? [];
const CLIP_MS = 58_000;

const STEP_AT = STEPS.map((step) => stepStartMs(step, EVIDENCE) ?? 0);

type Cue = "feel" | "watch";

type Line = {
  stepId: string;
  start: number;
  end: number;
  words: string[];
  cues: Record<number, Cue>;
  english: string;
  gate: { kind: Cue; text: string };
  /** The by-eye ingredient this line is about, and a measure a reader might save for it. */
  row: { name: string; mine: string };
};

const LINES: Line[] = [
  {
    stepId: "s2",
    start: 25520,
    end: 26879,
    words: ["गोश", "को", "खूब", "गुन", "करके"],
    cues: { 2: "feel" },
    english: "Cook the mutton well, turning it again and again.",
    gate: { kind: "feel", text: "“khoob”, cook it really well" },
    row: { name: "Mutton", mine: "1 kg" },
  },
  {
    stepId: "s3",
    start: 26879,
    end: 29520,
    words: ["पानी", "डाल", "कर", "के", "पकाओगे", "जब", "पानी", "सुख", "गया"],
    cues: { 5: "watch", 6: "watch", 7: "watch", 8: "watch" },
    english: "Add water and cook until the water dries up.",
    gate: { kind: "watch", text: "the water drying up" },
    row: { name: "Water", mine: "2 cups" },
  },
  {
    stepId: "s5",
    start: 33275,
    end: 36474,
    words: ["रतनजोत", "को", "तेल", "में", "डाल", "कर", "के", "पकाते", "रहे", "लाल"],
    cues: { 9: "watch" },
    english: "Add ratanjot to the oil and keep cooking until it turns red.",
    gate: { kind: "watch", text: "the colour turning red" },
    row: { name: "Ratanjot", mine: "3 sticks" },
  },
];

const WORD_MS = 380;
const HOLD_MS = 2200;
const START = { line: 1, word: LINES[1].words.length - 1 };

/** Read the captions word by word, the way the transcript times them. */
function useCaption() {
  const [state, setState] = useState(START);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let { line, word } = START;
    let timer = 0;
    const step = () => {
      const count = LINES[line].words.length;
      let delay: number;
      if (word >= count - 1) {
        line = (line + 1) % LINES.length;
        word = -1;
        delay = 520;
      } else {
        word += 1;
        delay = word === count - 1 ? HOLD_MS : WORD_MS;
      }
      setState({ line, word });
      timer = window.setTimeout(step, delay);
    };
    timer = window.setTimeout(step, HOLD_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return state;
}

const pct = (ms: number) => `${Math.min(100, Math.max(0, (ms / CLIP_MS) * 100)).toFixed(2)}%`;

export function HeroStage() {
  const { line, word } = useCaption();
  const current = LINES[line];
  const count = current.words.length;
  const read = (word + 1) / count;
  const said = word >= count - 1;
  const at = current.start + read * (current.end - current.start);
  const stepIndex = STEPS.findIndex((step) => step.id === current.stepId);
  const step = STEPS[stepIndex];
  const filled = line + (said ? 1 : 0);

  return (
    <div
      className="stage"
      role="img"
      aria-label="Her cooking video plays beside a masala dabba. As she speaks, a kitchen ticket shows the step she is on, and a recipe card fills in a real measure for each amount she gave by eye."
    >
      <Dabba id="hero" className="stage-dabba" />

      {/* ----- her video ----- */}
      <div className="clip">
        <div className="scene">
          <div className="scene-counter" />
          <div className="scene-pan">
            <span className="pan-sheen" />
          </div>
          <div className="scene-photo" />
          <div className="scene-steam">
            <i />
            <i />
            <i />
          </div>
          <div className="scene-shade" />
        </div>

        <div className="clip-head">
          <span className="clip-avatar">
            <Icon name="pan" size={15} />
          </span>
          <span className="clip-who">
            <strong>Kashmiri Rogan Josh</strong>
            <span>Her video · Hindi · 0:58</span>
          </span>
        </div>

        <div className="clip-listen">
          <BrandMark size={16} />
          <span>Listening</span>
          <span className="eq">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="clip-time">{formatTime(at)}</span>
        </div>

        <div className="clip-caption" key={line}>
          <p lang="hi" className="cap-hi">
            {current.words.map((text, index) => (
              <span
                key={index}
                data-state={index < word ? "said" : index === word ? "now" : "next"}
                data-cue={current.cues[index] ?? undefined}
              >
                {text}
              </span>
            ))}
          </p>
          <p className="cap-en" data-done={said ? "yes" : "no"}>
            {current.english}
          </p>
        </div>

        <div className="clip-scrub">
          {STEP_AT.map((ms, index) => (
            <i key={index} className="scrub-tick" style={{ left: pct(ms) }} />
          ))}
          <span className="scrub-fill" style={{ width: pct(at) }} />
          <span className="scrub-knob" style={{ left: pct(at) }} />
        </div>
      </div>

      {/* ----- the kitchen ticket: the step she is on ----- */}
      <div className="ticket">
        <div className="ticket-paper">
          <p className="ticket-head">
            <span>Step {stepIndex + 1}</span>
            <span className="ticket-time">
              <Icon name="play" size={9} />
              {formatTime(STEP_AT[stepIndex] ?? current.start)}
            </span>
          </p>
          <p className="ticket-text" key={line}>
            {step?.instruction}
          </p>
          <p className="ticket-gate" data-kind={current.gate.kind}>
            <span>{current.gate.kind === "feel" ? "By feel" : "Watch for"}</span>
            {current.gate.text}
          </p>
        </div>
      </div>

      {/* ----- the recipe card: her andaaz, your measure ----- */}
      <div className="rcard">
        <div className="rcard-head">
          <span className="rcard-title">Ingredients</span>
          <span className="rcard-key">
            <span className="rc-eye">by eye</span>
            <Icon name="arrow-right" size={11} />
            yours
          </span>
        </div>
        <ul className="rcard-rows">
          {LINES.map((item, index) => {
            const state = index < line ? "done" : index === line ? "now" : "next";
            const typed =
              state === "done"
                ? item.row.mine
                : state === "now"
                  ? item.row.mine.slice(0, Math.ceil(read * item.row.mine.length))
                  : "";
            return (
              <li key={item.row.name} data-state={state}>
                <span className="rc-name">{item.row.name}</span>
                <span className="rc-eye">by eye</span>
                <span className="rc-mine">
                  {typed ? <span>{typed}</span> : <span className="rc-blank">your amount</span>}
                  {state === "now" && !said ? <i className="rc-caret" /> : null}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="rcard-foot">
          <span>Your measures</span>
          <span className="rcard-num">{filled} of 6</span>
        </div>
        <div className="rcard-bar">
          <span style={{ width: `${((filled / 6) * 100).toFixed(1)}%` }} />
        </div>
      </div>
    </div>
  );
}
