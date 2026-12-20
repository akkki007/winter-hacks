"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Brand } from "./Brand";
import { Icon } from "./Icon";
import { Dabba } from "./landing/Dabba";
import { HeroStage } from "./landing/HeroStage";
import { ListenMock, LookMock, TranscriptMock, VersionMock, WriteMock } from "./landing/Mocks";
import { CUES, FAMILY, FAQ, HOW, LIMITS, NAV, STACK, STATS } from "./landing/content";
import { order, useReveal } from "./landing/useReveal";

type Props = {
  onPick: (video: File) => void;
  onSample: () => void;
  error: string | null;
};

const MOCKS = { listen: ListenMock, look: LookMock, write: WriteMock } as const;

export function Intro({ onPick, onSample, error }: Props) {
  const input = useRef<HTMLInputElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useReveal(root);

  const choose = useCallback(() => input.current?.click(), []);

  const pick = useCallback(
    (file: File) => {
      setDismissed(null);
      if (file.type && !file.type.startsWith("video/")) {
        setLocalError("That file is not a video. Choose an MP4 or MOV clip.");
        return;
      }
      setLocalError(null);
      onPick(file);
    },
    [onPick],
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // A video dropped anywhere on the page starts the same upload as the button.
  useEffect(() => {
    let depth = 0;
    const carriesFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) pick(file);
    };

    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [pick]);

  const shownError = localError ?? (error && error !== dismissed ? error : null);
  const closeError = () => {
    setLocalError(null);
    setDismissed(error);
  };

  return (
    <div className="landing" ref={root} id="top">
      <a className="skip" href="#main">
        Skip to content
      </a>

      {/* ---------- navigation ---------- */}
      <header className="nav" data-scrolled={scrolled ? "yes" : "no"}>
        <div className="nav-inner wrap">
          <Brand />
          <nav className="nav-links" aria-label="Sections">
            {NAV.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
          <div className="nav-actions">
            <button type="button" className="btn btn-ghost btn-sm nav-sample" onClick={onSample}>
              Try the sample
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={choose}>
              <Icon name="upload" size={16} />
              Upload a video
            </button>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ---------- hero ---------- */}
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1 id="hero-title" className="display hero-item" style={order(0)}>
                From Her <em>Andaaz</em> to Your Own Measure
              </h1>
              <p className="lead hero-item" style={order(1)}>
                Upload a minute of her cooking, in Hindi, English or both. ClipCook writes each step
                in her words, keeps every amount she says or shows, and leaves a blank wherever she
                cooked by eye, so you can measure it once and keep it.
              </p>
              <div className="cta-row hero-item" style={order(2)}>
                <button type="button" className="btn btn-primary btn-lg" onClick={choose}>
                  <Icon name="upload" size={18} />
                  Upload a Video
                </button>
                <button type="button" className="btn btn-secondary btn-lg" onClick={onSample}>
                  Try the Sample
                  <Icon name="arrow-up-right" size={16} className="btn-arrow" />
                </button>
              </div>
              <ul className="hero-facts hero-item" style={order(3)}>
                <li>
                  <Icon name="language" size={16} />
                  Hindi, English or both
                </li>
                <li>
                  <Icon name="clock" size={16} />
                  Steps timed to the second
                </li>
                <li>
                  <Icon name="eye" size={16} />
                  No amount made up
                </li>
              </ul>
              <p className="hero-note hero-item" style={order(4)}>
                {LIMITS}
              </p>
            </div>

            <div className="hero-visual hero-item" style={order(1)}>
              <HeroStage />
            </div>
          </div>
        </section>

        {/* ---------- what goes into it ---------- */}
        <section className="pantry" aria-labelledby="pantry-title">
          <div className="wrap pantry-inner">
            <div className="pantry-head" data-reveal>
              <p className="eyebrow">What goes into it</p>
              <h2 id="pantry-title" className="pantry-title">
                Built on tools you can run yourself
              </h2>
            </div>
            <ul className="pantry-list" data-reveal style={order(1)}>
              {STACK.map((item) => (
                <li key={item.label}>
                  <span className="pantry-name">
                    <Icon name={item.icon} size={17} />
                    {item.label}
                  </span>
                  <span className="pantry-dots" aria-hidden="true" />
                  <span className="pantry-role">{item.role}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- why ---------- */}
        <section className="section" id="about" aria-labelledby="about-title">
          <div className="wrap split">
            <div className="split-text" data-reveal>
              <p className="eyebrow">Why ClipCook</p>
              <h2 id="about-title" className="title">
                Turning <em>Andaaz</em> Into Amounts You Can Repeat
              </h2>
              <p className="body-lg">
                Indian home cooking is taught <i>andaaz se</i>, by estimation. “Thoda sa.” “Khoob
                gun karke.” “Jab paani sukh gaya.” None of it is a measurement, and all of it is
                the recipe. ClipCook keeps her words, writes down the amounts she actually gives,
                and asks you for the rest.
              </p>
              <dl className="stats">
                {STATS.map((stat) => (
                  <div key={stat.label}>
                    <dt>{stat.label}</dt>
                    <dd>{stat.value}</dd>
                  </div>
                ))}
              </dl>
              <a className="btn btn-secondary" href="#how">
                Explore How It Works
                <Icon name="arrow-right" size={16} className="btn-arrow-x" />
              </a>
            </div>
            <div className="split-visual" data-reveal style={order(1)}>
              <TranscriptMock />
            </div>
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section className="section section-tint how" id="how" aria-labelledby="how-title">
          <div className="wrap">
            <div className="section-head center" data-reveal>
              <p className="eyebrow">How it works</p>
              <h2 id="how-title" className="title">
                From One Video to a Recipe <em>You Can Cook</em>
              </h2>
              <p className="body-lg">
                Upload a clip of her cooking. About half a minute later you have the steps, the
                amounts and the moment behind each one.
              </p>
            </div>
            <ol className="method">
              {HOW.map((item, index) => {
                const Mock = MOCKS[item.mock];
                return (
                  <li key={item.no} className="method-row" data-reveal>
                    <div className="method-text">
                      <span className="method-no" aria-hidden="true">
                        {index + 1}
                      </span>
                      <div>
                        <p className="method-kicker">
                          <span className="sr-only">Step {index + 1}: </span>
                          {item.kicker}
                        </p>
                        <h3>{item.title}</h3>
                        <p>{item.body}</p>
                      </div>
                    </div>
                    <div className="method-visual">
                      <Mock />
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ---------- for families ---------- */}
        <section className="section" id="families" aria-labelledby="families-title">
          <div className="wrap split split-rev">
            <div className="split-visual" data-reveal>
              <VersionMock />
            </div>
            <div className="split-text" data-reveal style={order(1)}>
              <p className="eyebrow">For families</p>
              <h2 id="families-title" className="title">
                One Notebook for <em>Every Cook</em> in the Family
              </h2>
              <ul className="feature-list">
                {FAMILY.map((item) => (
                  <li key={item.title}>
                    <span className="fl-icon">
                      <Icon name={item.icon} size={19} />
                    </span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-primary" onClick={onSample}>
                Open the Sample Recipe
                <Icon name="arrow-up-right" size={16} className="btn-arrow" />
              </button>
            </div>
          </div>
        </section>

        {/* ---------- what it listens for ---------- */}
        <section className="section listens" id="listens" aria-labelledby="listens-title">
          <div className="wrap">
            <div className="listens-head" data-reveal>
              <div>
                <p className="eyebrow eyebrow-light">What it listens for</p>
                <h2 id="listens-title" className="title">
                  The Phrases That Never Made It <em>Into a Cookbook</em>
                </h2>
              </div>
              <div>
                <p className="body-lg">
                  Two kinds of phrase make a family recipe hard to write down: amounts given by
                  feel, and steps that wait on something you can see. ClipCook listens for both.
                </p>
                <p className="legend">
                  <span data-kind="feel">By feel</span>
                  <span data-kind="watch">Watch for</span>
                </p>
              </div>
            </div>
            <ul className="cue-grid">
              {CUES.map((cue, index) => (
                <li key={cue.roman} className="cue-card" data-kind={cue.kind} data-reveal style={order(index % 3)}>
                  <span className="cue-tag">{cue.kind === "feel" ? "By feel" : "Watch for"}</span>
                  <p className="cue-hi" lang="hi">
                    {cue.hindi}
                  </p>
                  <p className="cue-roman">
                    {cue.roman}
                    <span>“{cue.means}”</span>
                  </p>
                  <p className="cue-does">{cue.does}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- questions ---------- */}
        <section className="section" id="faq" aria-labelledby="faq-title">
          <div className="wrap faq-grid">
            <div className="faq-head" data-reveal>
              <p className="eyebrow">FAQ</p>
              <h2 id="faq-title" className="title">
                Questions Families Ask <em>Before Recording</em>
              </h2>
              <p className="body-lg">How ClipCook reads a video, and what it leaves to you.</p>
              <button type="button" className="btn btn-secondary" onClick={onSample}>
                See it on the sample
                <Icon name="arrow-up-right" size={16} className="btn-arrow" />
              </button>
            </div>
            <div className="faq-list" data-reveal style={order(1)}>
              {FAQ.map((item, index) => (
                <details key={item.q} name="faq" open={index === 0}>
                  <summary>
                    <span>{item.q}</span>
                    <span className="faq-icon" aria-hidden="true">
                      <Icon name="plus" size={16} />
                    </span>
                  </summary>
                  <div className="faq-a">
                    <p>{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- closing ---------- */}
        <section className="closing" aria-labelledby="closing-title">
          <div className="wrap">
            <div className="closing-panel" data-reveal>
              <Dabba id="closing" className="closing-dabba" />
              <div className="closing-body">
                <p className="pill pill-dark">
                  <Icon name="flame" size={14} />
                  Let’s cook
                </p>
                <h2 id="closing-title" className="title">
                  Record Her Cooking Once. <em>Keep It for Good.</em>
                </h2>
                <p className="body-lg">
                  One minute of video is enough. ClipCook writes it down while she is still
                  standing at the stove.
                </p>
                <div className="drop">
                  <span className="drop-icon">
                    <Icon name="upload" size={22} />
                  </span>
                  <p className="drop-title">Drop a cooking video anywhere on this page</p>
                  <p className="drop-sub">{LIMITS}</p>
                  <div className="drop-actions">
                    <button type="button" className="btn btn-light" onClick={choose}>
                      Choose a Video
                    </button>
                    <button type="button" className="btn btn-ghost-light" onClick={onSample}>
                      Try the Sample
                      <Icon name="arrow-up-right" size={16} className="btn-arrow" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- footer ---------- */}
      <footer className="footer">
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <Brand />
            <p>
              Turns a family cooking video into a recipe you can follow: her steps in her words,
              and your own measures wherever she cooked by eye.
            </p>
          </div>
          <nav className="footer-col" aria-label="Product">
            <p>Product</p>
            <ul>
              <li>
                <button type="button" onClick={choose}>
                  Upload a video
                </button>
              </li>
              <li>
                <button type="button" onClick={onSample}>
                  Try the sample
                </button>
              </li>
              <li>
                <a href="#how">How it works</a>
              </li>
            </ul>
          </nav>
          <nav className="footer-col" aria-label="Learn">
            <p>Learn</p>
            <ul>
              <li>
                <a href="#listens">What it listens for</a>
              </li>
              <li>
                <a href="#families">For families</a>
              </li>
              <li>
                <a href="#faq">FAQ</a>
              </li>
            </ul>
          </nav>
        </div>
        <div className="wrap">
          <div className="footer-base">
            <span>© 2026 ClipCook</span>
            <span>
              For kitchens that cook <i>andaaz se</i>.
            </span>
          </div>
        </div>
      </footer>

      {/* ---------- feedback ---------- */}
      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <div>
            <Icon name="upload" size={30} />
            <p>Drop to turn this video into a recipe</p>
            <span>{LIMITS}</span>
          </div>
        </div>
      ) : null}

      {shownError ? (
        <div className="toast" role="alert">
          <Icon name="alert" size={18} className="toast-icon" />
          <p>{shownError}</p>
          <button type="button" className="toast-close" onClick={closeError} aria-label="Dismiss">
            <Icon name="x" size={16} />
          </button>
        </div>
      ) : null}

      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime"
        className="file-input"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const video = event.target.files?.[0];
          if (video) pick(video);
          event.target.value = "";
        }}
      />
    </div>
  );
}
