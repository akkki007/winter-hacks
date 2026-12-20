"use client";

import { type RefObject, useMemo, useRef, useState } from "react";

import { formatTime, stepStartMs, type Evidence, type JobStatus } from "../lib/api";
import { loadPhoto, downloadRecipePdf, type PdfPhoto } from "../lib/pdf";
import {
  type Drafts,
  byEyeIndexes,
  formatMinutes,
  fromEntries,
  isByEye,
  loadEntries,
  normalise,
  personalise,
  sameDrafts,
  saveEntries,
  toEntries,
} from "../lib/recipe";
import { excerpt, isEmpty, matches, parseQuery, touches } from "../lib/search";
import { Brand } from "./Brand";
import { Icon, type IconName } from "./Icon";
import { Marked, RecipeSearch, type Hit } from "./RecipeSearch";

type Props = {
  job: JobStatus;
  playerRef: RefObject<HTMLVideoElement | null>;
  onSeek: (ms: number) => void;
  onReset: () => void;
};

type View = "original" | "mine";

/** Common kitchen measures, offered as the cook types an amount. */
const MEASURES = [
  "1 pinch",
  "¼ tsp",
  "½ tsp",
  "1 tsp",
  "2 tsp",
  "1 tbsp",
  "2 tbsp",
  "3 tbsp",
  "¼ cup",
  "½ cup",
  "1 cup",
  "2 cups",
  "100 g",
  "250 g",
  "500 g",
  "1 kg",
  "1 litre",
];

function Meta({ icon, label, value }: { icon: IconName; label: string; value: string | null }) {
  return (
    <div data-empty={value ? "no" : "yes"}>
      <dt>
        <Icon name={icon} size={15} />
        {label}
      </dt>
      <dd>{value ?? "Not stated"}</dd>
    </div>
  );
}

export function RecipeView({ job, playerRef, onSeek, onReset }: Props) {
  const original = job.recipe!;
  const evidence: Evidence[] = useMemo(() => job.evidence ?? [], [job.evidence]);

  const byEye = useMemo(() => byEyeIndexes(original), [original]);
  const stepTimes = useMemo(
    () => new Map(original.steps.map((step) => [step.id, stepStartMs(step, evidence)])),
    [original, evidence],
  );

  // Saved details load once, on first render: this component only mounts
  // client-side, after a job is ready, so storage is available.
  const [saved, setSaved] = useState<Drafts>(() =>
    fromEntries(original, loadEntries(original)),
  );
  const [drafts, setDrafts] = useState<Drafts>(saved);
  const [view, setView] = useState<View>("mine");
  const [note, setNote] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [playbackBroken, setPlaybackBroken] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const photoCache = useRef<PdfPhoto | null>(null);

  const dirty = !sameDrafts(original, drafts, saved);
  const hasSaved = Object.keys(normalise(original, saved)).length > 0;
  const mineActive = view === "mine";

  // The version on screen and in the PDF. The original is never modified:
  // this is always a fresh copy with the cook's saved amounts laid over it.
  const shown = mineActive ? personalise(original, saved) : original;
  const mineIndexes = mineActive ? Object.keys(normalise(original, saved)).map(Number) : [];
  const filledCount = byEye.filter((index) => drafts[index]?.trim()).length;

  const prep = formatMinutes(shown.prepMinutes);
  const cook = formatMinutes(shown.cookMinutes);
  const servings = shown.servings ? String(shown.servings) : null;

  /* ---------- search ---------- */

  const query = useMemo(() => parseQuery(search), [search]);
  const searching = !isEmpty(query);

  const hits: Hit[] = [];
  if (searching) {
    shown.ingredients.forEach((item, index) => {
      const eye = isByEye(item);
      if (!matches([item.name, item.amount, item.note, item.question, eye ? "by eye" : null], query)) return;
      hits.push({
        id: `ing-${index}`,
        group: "Ingredient",
        label: item.name,
        snippet: [eye ? "by eye" : item.amount, item.note].filter(Boolean).join(" · "),
      });
    });
    shown.steps.forEach((step, index) => {
      const at = stepTimes.get(step.id) ?? null;
      const time = at !== null ? formatTime(at) : null;
      if (!matches([step.instruction, step.visualCue, step.question, step.quote, time], query)) return;
      // Show the words that matched: the instruction, else what to look
      // for, else her quote. A match on the time alone shows the instruction.
      const fields = [
        { text: step.instruction },
        { text: step.visualCue ? `Look for: ${step.visualCue}` : null },
        { text: step.quote, lang: "hi" as const },
        { text: step.question },
      ];
      const best = fields.find((field) => touches(field.text, query)) ?? fields[0];
      hits.push({
        id: `step-${step.id}`,
        group: "Step",
        label: `Step ${index + 1}${time ? ` · ${time}` : ""}`,
        snippet: excerpt(best.text ?? step.instruction, query),
        lang: "lang" in best ? best.lang : undefined,
      });
    });
    (shown.tips ?? []).forEach((tip, index) => {
      if (!matches([tip.text, tip.quote], query)) return;
      const quoteOnly = touches(tip.quote, query) && !touches(tip.text, query);
      hits.push({
        id: `tip-${index}`,
        group: "Tip",
        label: "Tip",
        snippet: excerpt(quoteOnly ? tip.quote : tip.text, query),
        lang: quoteOnly ? "hi" : undefined,
      });
    });
  }
  const hitIds = new Set(hits.map((hit) => hit.id));
  const dim = (id: string) => (searching && hits.length > 0 && !hitIds.has(id) ? "yes" : undefined);

  const jump = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    target.removeAttribute("data-flash");
    void target.offsetWidth; // restart the highlight if it is already running
    target.setAttribute("data-flash", "yes");
    window.setTimeout(() => target.removeAttribute("data-flash"), 1600);
  };

  /* ---------- my version ---------- */

  const save = () => {
    const next = normalise(original, drafts);
    const ok = saveEntries(original, toEntries(original, next));
    setSaved(next);
    setDrafts(next);
    setNote(
      ok
        ? "Saved on this device. Your quantities are in My version; the original is unchanged."
        : "Saved for this visit only: this browser would not keep them.",
    );
  };

  const clearMine = () => {
    saveEntries(original, []);
    setSaved({});
    setDrafts({});
    setNote("Cleared. The original recipe was never changed.");
  };

  const download = async () => {
    setBusy(true);
    setPdfError(null);
    try {
      if (!photoCache.current) photoCache.current = await loadPhoto(job.photoUrl);
      await downloadRecipePdf({
        recipe: shown,
        photo: photoCache.current,
        personalised: mineActive,
        mine: mineIndexes,
      });
    } catch {
      setPdfError("We could not build the PDF. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const replay = (stepId: string, ms: number) => {
    setPlaying(stepId);
    onSeek(ms);
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="rv" id="top">
      {/* ---------- bar ---------- */}
      <header className="rv-bar">
        <div className="rv-bar-inner wrap">
          <Brand />
          <RecipeSearch
            value={search}
            query={query}
            hits={hits}
            onChange={setSearch}
            onJump={jump}
          />
          <button type="button" className="btn btn-secondary btn-sm rv-restart" onClick={onReset}>
            <Icon name="replay" size={15} />
            <span>Start over</span>
          </button>
        </div>
      </header>

      <main>
        {/* ---------- title, summary and meta, with the photo beside them ---------- */}
        <section className="rv-hero wrap">
          <div className="rv-hero-text">
            <p className="rv-kicker">
              <span className="pill">
                <Icon name="film" size={14} />
                From a family cooking video
              </span>
              {mineActive && hasSaved ? (
                <span className="pill pill-mine">
                  <Icon name="pencil" size={13} />
                  Showing my version
                </span>
              ) : null}
            </p>
            <h1 className="rv-title">{shown.title}</h1>
            {shown.description ? <p className="rv-lead">{shown.description}</p> : null}

            <dl className="rv-meta">
              <Meta icon="clock" label="Prep" value={prep} />
              <Meta icon="flame" label="Cook" value={cook} />
              <Meta icon="users" label="Servings" value={servings} />
              <Meta icon="list" label="Steps" value={String(shown.steps.length)} />
            </dl>
          </div>

          <figure className="rv-photo">
            {job.photoUrl && !photoFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={job.photoUrl}
                alt={`${shown.title}, a frame from the video`}
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <div className="rv-photo-empty">
                <span className="pan-art pan-art-b" aria-hidden="true" />
                <span>No photo from this video</span>
              </div>
            )}
          </figure>
        </section>

        <div className="rv-body wrap">
          {/* ---------- the video, kept in view so every step can be replayed ---------- */}
          <aside className="rv-side">
            <div className="rv-sticky">
              <section className="rv-card rv-watch" aria-labelledby="watch-title">
                <div className="rv-player">
                  {job.playbackUrl ? (
                    <video
                      ref={playerRef}
                      src={job.playbackUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setPlaybackBroken(true)}
                      onLoadedMetadata={() => setPlaybackBroken(false)}
                    />
                  ) : (
                    <p className="rv-player-empty">
                      <Icon name="film" size={22} />
                      The video is not loaded here.
                    </p>
                  )}
                </div>
                <div className="rv-watch-text">
                  <h2 id="watch-title">Hear her say it</h2>
                  <p>
                    Each step carries the second she said it. Press the time to jump the video
                    there and check it against your own pan.
                  </p>
                  {playbackBroken ? (
                    <p className="inline-error" role="alert">
                      <Icon name="alert" size={16} />
                      <span>
                        This video will not load. If the page has been open a while, the link
                        has expired: reload for a fresh one. The recipe is unchanged.
                      </span>
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="rv-card rv-keep" aria-labelledby="keep-title">
                <div className="rv-keep-head">
                  <span className="rv-keep-icon" aria-hidden="true">
                    <Icon name="file" size={18} />
                  </span>
                  <div>
                    <h2 id="keep-title">Keep this recipe</h2>
                    <p>
                      Download it as a PDF to print or share.{" "}
                      {mineActive && hasSaved
                        ? "It includes your own quantities, marked with an asterisk."
                        : "It follows the original recipe."}
                    </p>
                  </div>
                </div>
                {mineActive && dirty ? (
                  <p className="rv-keep-warn">Save your details first so they go into the PDF.</p>
                ) : null}
                {pdfError ? (
                  <p className="inline-error" role="alert">
                    <Icon name="alert" size={16} />
                    <span>{pdfError}</span>
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={download}
                  disabled={busy || (mineActive && dirty)}
                >
                  <Icon name="download" size={17} />
                  {busy ? "Preparing PDF…" : mineActive ? "Download my version" : "Download original"}
                </button>
              </section>
            </div>
          </aside>

          <div className="rv-content">
            {/* ---------- ingredients ---------- */}
            <section className="rv-section" id="ingredients" aria-labelledby="ing-title">
              <div className="rv-section-head">
                <div>
                  <h2 id="ing-title">Ingredients</h2>
                  <p className="rv-count">
                    {original.ingredients.length} items
                    {byEye.length > 0 ? ` · ${byEye.length} by eye` : ""}
                  </p>
                </div>

                {byEye.length > 0 ? (
                  <div className="segmented" role="group" aria-label="Which version">
                    <button
                      type="button"
                      aria-pressed={view === "original"}
                      onClick={() => setView("original")}
                    >
                      Original recipe
                    </button>
                    <button
                      type="button"
                      aria-pressed={view === "mine"}
                      onClick={() => setView("mine")}
                    >
                      My version
                    </button>
                  </div>
                ) : null}
              </div>

              {byEye.length > 0 ? (
                <p className="rv-hint">
                  {mineActive
                    ? `She gave no amount for ${byEye.length} of these. Add your own and save them; the original recipe stays as she cooked it.`
                    : "This is the recipe as she cooked it. Amounts she did not give are marked by eye."}
                </p>
              ) : null}

              {byEye.length > 0 && mineActive ? (
                <div className="rv-meter">
                  <span>
                    {filledCount} of {byEye.length} amounts filled in
                  </span>
                  <span className="rv-meter-bar" aria-hidden="true">
                    <i style={{ width: `${(filledCount / byEye.length) * 100}%` }} />
                  </span>
                </div>
              ) : null}

              <ul className="ings" role="list">
                {original.ingredients.map((item, index) => {
                  const id = `ing-${index}`;

                  if (mineActive && isByEye(item)) {
                    const inputId = `amount-${index}`;
                    const filled = Boolean(drafts[index]?.trim());
                    return (
                      <li
                        key={index}
                        id={id}
                        className="ing ing-mine"
                        data-filled={filled ? "yes" : "no"}
                        data-dim={dim(id)}
                      >
                        <span className="ing-dot" aria-hidden="true">
                          {filled ? <Icon name="check" size={11} /> : null}
                        </span>
                        <div className="ing-main">
                          <label htmlFor={inputId} className="ing-name">
                            <Marked text={item.name} query={query} />
                            {item.note ? (
                              <span className="ing-note">
                                , <Marked text={item.note} query={query} />
                              </span>
                            ) : null}
                          </label>
                          <span id={`${inputId}-why`} className="ing-why">
                            {item.question ?? "She did not say how much."}
                          </span>
                        </div>
                        <input
                          id={inputId}
                          className="ing-input"
                          type="text"
                          list="cc-measures"
                          autoComplete="off"
                          value={drafts[index] ?? ""}
                          placeholder="your amount, e.g. 2 tbsp"
                          aria-describedby={`${inputId}-why`}
                          onChange={(event) =>
                            setDrafts((current) => ({ ...current, [index]: event.target.value }))
                          }
                        />
                      </li>
                    );
                  }

                  return (
                    <li key={index} id={id} className="ing" data-dim={dim(id)}>
                      <span className="ing-dot" aria-hidden="true" />
                      <span className="ing-main">
                        <span className="ing-name">
                          <Marked text={item.name} query={query} />
                          {item.note ? (
                            <span className="ing-note">
                              , <Marked text={item.note} query={query} />
                            </span>
                          ) : null}
                        </span>
                      </span>
                      {isByEye(item) ? (
                        <span className="ing-eye">by eye</span>
                      ) : (
                        <span className="ing-amount">
                          <Marked text={item.amount} query={query} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <datalist id="cc-measures">
                {MEASURES.map((measure) => (
                  <option key={measure} value={measure} />
                ))}
              </datalist>

              {byEye.length > 0 && mineActive ? (
                <div className="rv-save">
                  <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty}>
                    <Icon name="check" size={16} />
                    Save My Details
                  </button>
                  {hasSaved ? (
                    <button type="button" className="btn btn-secondary" onClick={clearMine}>
                      Clear mine
                    </button>
                  ) : null}
                  <p className="rv-save-note" role="status" data-dirty={dirty ? "yes" : "no"}>
                    {note ??
                      (dirty
                        ? "You have changes that are not saved yet."
                        : hasSaved
                          ? "Your details are saved on this device."
                          : "Nothing saved yet.")}
                  </p>
                </div>
              ) : null}
            </section>

            {/* ---------- preparation ---------- */}
            <section className="rv-section" id="method" aria-labelledby="method-title">
              <div className="rv-section-head">
                <div>
                  <h2 id="method-title">Preparation</h2>
                  <p className="rv-count">
                    {shown.steps.length} steps · press a time to hear her say it
                  </p>
                </div>
              </div>

              <ol className="steps" role="list">
                {shown.steps.map((step, index) => {
                  const at = stepTimes.get(step.id) ?? null;
                  const id = `step-${step.id}`;
                  const isPlaying = playing === step.id;
                  return (
                    <li
                      key={step.id}
                      id={id}
                      className="step"
                      data-playing={isPlaying ? "yes" : "no"}
                      data-dim={dim(id)}
                    >
                      <span className="step-no" aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="step-body">
                        <p className="step-text">
                          <span className="sr-only">Step {index + 1}. </span>
                          <Marked text={step.instruction} query={query} />
                        </p>

                        {step.visualCue ? (
                          <p className="step-cue">
                            <Icon name="eye" size={15} />
                            <span>
                              <strong>Look for:</strong> <Marked text={step.visualCue} query={query} />
                            </span>
                          </p>
                        ) : null}

                        {step.question ? (
                          <p className="step-unclear">
                            <Icon name="alert" size={15} />
                            <span>
                              <Marked text={step.question} query={query} />
                            </span>
                          </p>
                        ) : null}

                        <div className="step-said">
                          {at !== null ? (
                            <button
                              type="button"
                              className="time-chip"
                              onClick={() => replay(step.id, at)}
                              disabled={!job.playbackUrl}
                              aria-label={`Play what she said at ${formatTime(at)}`}
                            >
                              <Icon name="play" size={10} />
                              {formatTime(at)}
                            </button>
                          ) : null}
                          <span className="said" lang="hi">
                            <Marked text={step.quote} query={query} />
                          </span>
                          {isPlaying ? <span className="playing-tag">Playing</span> : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* ---------- tips ---------- */}
            {shown.tips && shown.tips.length > 0 ? (
              <aside className="rv-tips" aria-labelledby="tips-title">
                <h2 id="tips-title">
                  <Icon name="leaf" size={17} />
                  Tips
                </h2>
                <ul role="list">
                  {shown.tips.map((tip, index) => (
                    <li key={index} id={`tip-${index}`} data-dim={dim(`tip-${index}`)}>
                      <p>
                        <Marked text={tip.text} query={query} />
                      </p>
                      <p className="tip-quote" lang="hi">
                        <Marked text={tip.quote} query={query} />
                      </p>
                    </li>
                  ))}
                </ul>
              </aside>
            ) : null}
          </div>
        </div>
      </main>

      <footer className="wrap">
        <div className="rv-end">
          <p>
            Made with <strong>ClipCook</strong> from a family cooking video.
          </p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
            <Icon name="replay" size={15} />
            Start over with a new video
          </button>
        </div>
      </footer>
    </div>
  );
}
