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

type Props = {
  job: JobStatus;
  playerRef: RefObject<HTMLVideoElement | null>;
  onSeek: (ms: number) => void;
  onReset: () => void;
};

type View = "original" | "mine";

export function RecipeView({ job, playerRef, onSeek, onReset }: Props) {
  const original = job.recipe!;
  const evidence: Evidence[] = job.evidence ?? [];

  const byEye = useMemo(() => byEyeIndexes(original), [original]);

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
  const photoCache = useRef<PdfPhoto | null>(null);

  const dirty = !sameDrafts(original, drafts, saved);
  const hasSaved = Object.keys(normalise(original, saved)).length > 0;
  const mineActive = view === "mine";

  // The version on screen and in the PDF. The original is never modified:
  // this is always a fresh copy with the cook's saved amounts laid over it.
  const shown = mineActive ? personalise(original, saved) : original;
  const mineIndexes = mineActive ? Object.keys(normalise(original, saved)).map(Number) : [];

  const prep = formatMinutes(shown.prepMinutes);
  const cook = formatMinutes(shown.cookMinutes);
  const servings = shown.servings ? String(shown.servings) : null;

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
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <main className="doc">
      <header className="doc-bar">
        <p className="wordmark">Andaaz Se</p>
        <button type="button" className="secondary" onClick={onReset}>
          Start over
        </button>
      </header>
      <hr className="doc-rule" />

      {/* ----- title, summary and meta, with the photo beside them ----- */}
      <section className="doc-hero">
        <div className="doc-hero-text">
          <h1>{shown.title}</h1>
          {shown.description ? <p className="doc-lead">{shown.description}</p> : null}

          <dl className="doc-meta">
            <div>
              <dt>Prep</dt>
              <dd data-empty={prep ? "no" : "yes"}>{prep ?? "Not stated"}</dd>
            </div>
            <div>
              <dt>Cook</dt>
              <dd data-empty={cook ? "no" : "yes"}>{cook ?? "Not stated"}</dd>
            </div>
            <div>
              <dt>Servings</dt>
              <dd data-empty={servings ? "no" : "yes"}>{servings ?? "Not stated"}</dd>
            </div>
          </dl>
        </div>

        <figure className="doc-photo">
          {job.photoUrl && !photoFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={job.photoUrl}
              alt={`${shown.title}, a frame from the video`}
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <div className="doc-photo-empty">No photo from this video</div>
          )}
        </figure>
      </section>
      <hr className="doc-rule" />

      {/* ----- the video, so every step can be replayed ----- */}
      <section className="doc-watch" aria-label="The video">
        <div className="player-frame">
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
            <p className="player-empty">The video is not loaded here.</p>
          )}
        </div>
        <div className="doc-watch-text">
          <h2>Hear her say it</h2>
          <p>
            Each step below carries the second she said it. Press the time to
            jump the video there and check it against your own pan.
          </p>
          {playbackBroken ? (
            <p className="error" role="alert">
              The link to this video has expired. Reload the page to get a
              fresh one; the recipe is unchanged.
            </p>
          ) : null}
        </div>
      </section>
      <hr className="doc-rule thin" />

      {/* ----- ingredients ----- */}
      <section className="doc-section">
        <div className="doc-section-head">
          <h2>Ingredients</h2>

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
          <p className="doc-hint">
            {mineActive
              ? `She gave no amount for ${byEye.length} of these. Add your own and save them; the original recipe stays as she cooked it.`
              : "This is the recipe as she cooked it. Amounts she did not give are marked by eye."}
          </p>
        ) : null}

        <ul className="doc-ingredients">
          {original.ingredients.map((item, index) => {
            const mine = mineActive && isByEye(item);

            if (mine) {
              const id = `amount-${index}`;
              return (
                <li key={index} className="by-eye" data-filled={drafts[index]?.trim() ? "yes" : "no"}>
                  <label htmlFor={id}>
                    <strong>{item.name}</strong>
                    {item.note ? <span>, {item.note}</span> : null}
                  </label>
                  <input
                    id={id}
                    type="text"
                    value={drafts[index] ?? ""}
                    placeholder="your amount, e.g. 2 tbsp"
                    aria-describedby={`${id}-why`}
                    onChange={(event) =>
                      setDrafts((current) => ({ ...current, [index]: event.target.value }))
                    }
                  />
                  <span id={`${id}-why`} className="by-eye-why">
                    {item.question ?? "She did not say how much."}
                  </span>
                </li>
              );
            }

            return (
              <li key={index}>
                {isByEye(item) ? (
                  <>
                    <strong>{item.name}</strong>, <em>by eye</em>
                  </>
                ) : (
                  <>
                    {item.amount} <strong>{item.name}</strong>
                  </>
                )}
                {item.note ? <>, {item.note}</> : null}
              </li>
            );
          })}
        </ul>

        {byEye.length > 0 && mineActive ? (
          <div className="doc-save">
            <button type="button" className="primary" onClick={save} disabled={!dirty}>
              Save My Details
            </button>
            {hasSaved ? (
              <button type="button" className="secondary" onClick={clearMine}>
                Clear mine
              </button>
            ) : null}
            <p className="doc-save-note" role="status">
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

      {/* ----- preparation ----- */}
      <section className="doc-section">
        <h2>Preparation</h2>
        <ol className="doc-steps">
          {shown.steps.map((step) => {
            const at = stepStartMs(step, evidence);
            return (
              <li key={step.id} data-playing={playing === step.id ? "yes" : "no"}>
                <p className="doc-step-text">{step.instruction}</p>

                {step.visualCue ? (
                  <p className="doc-step-cue">
                    <strong>Look for:</strong> {step.visualCue}
                  </p>
                ) : null}

                {step.question ? <p className="doc-step-unclear">{step.question}</p> : null}

                <div className="doc-step-said">
                  {at !== null ? (
                    <button
                      type="button"
                      className="step-time"
                      onClick={() => replay(step.id, at)}
                      disabled={!job.playbackUrl}
                      aria-label={`Play what she said at ${formatTime(at)}`}
                    >
                      {formatTime(at)}
                    </button>
                  ) : null}
                  <span className="said" lang="hi">
                    {step.quote}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ----- tips ----- */}
      {shown.tips && shown.tips.length > 0 ? (
        <aside className="doc-tips" aria-label="Tips">
          <h2>Tips</h2>
          <ul>
            {shown.tips.map((tip, index) => (
              <li key={index}>
                {tip.text}
                <span className="tip-quote" lang="hi">
                  {tip.quote}
                </span>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}

      {/* ----- closing block, where the reference puts its call to action ----- */}
      <footer className="doc-cta">
        <div>
          <p className="doc-cta-title">Keep this recipe</p>
          <p className="doc-cta-text">
            Download it as a PDF to print or share.{" "}
            {mineActive && hasSaved
              ? "It includes your own quantities, marked with an asterisk."
              : "It follows the original recipe."}
          </p>
          {mineActive && dirty ? (
            <p className="doc-cta-text">Save your details first so they go into the PDF.</p>
          ) : null}
          {pdfError ? (
            <p className="error" role="alert">
              {pdfError}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="outline"
          onClick={download}
          disabled={busy || (mineActive && dirty)}
        >
          {busy ? "Preparing PDF" : mineActive ? "Download my version" : "Download original"}
        </button>
      </footer>
    </main>
  );
}
