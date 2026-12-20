"use client";

import { useRef, useState } from "react";

type Props = {
  onPick: (video: File) => void;
  onSample: () => void;
  error: string | null;
};

const PROMISES = [
  "Her words, kept in Hindi",
  "Every step tied to a second",
  "No amount ever guessed",
  "Your quantities stay on your device",
  "Download it as a PDF",
];

const CAN = [
  "Write the steps in her own words",
  "Replay the second she said each one",
  "Mark every amount she gave by eye",
  "Keep your own version of the recipe",
  "Print it, in the layout of a recipe card",
];

const HOW = [
  { title: "Upload", body: "A cooking video, up to a minute, with her voice on it." },
  { title: "Listen", body: "We transcribe it word by word, in Hindi or Hinglish." },
  { title: "Watch", body: "We look at the pan wherever she says “until it looks right”." },
  { title: "Cook", body: "You get the recipe, and a blank for every amount she never said." },
];

const CARE = [
  {
    title: "Nothing is invented",
    body: "Times, servings and tips appear only if she said them aloud. Otherwise the page says “Not stated”.",
  },
  {
    title: "Amounts left blank stay blank",
    body: "If she said “thoda sa”, we do not turn it into a teaspoon. You enter what suits your kitchen.",
  },
  {
    title: "Every step shows its source",
    body: "Each step carries her exact words and a button that jumps the video to that moment.",
  },
  {
    title: "Your quantities stay with you",
    body: "Save My Details keeps them on your device and lays them over a copy. The original is never changed.",
  },
  {
    title: "Hindi stays Hindi",
    body: "Her quotes are shown in Devanagari beside the English, not flattened into a translation.",
  },
];

const QUOTES = [
  {
    hindi: "पानी डाल कर के पकाओगे जब पानी सुख गया",
    english: "Add water and let it cook until the water dries up.",
  },
  {
    hindi: "रतनजोत को तेल में डाल कर के पकाते रहे लाल",
    english: "Add ratanjot to the oil and keep cooking until it turns red.",
  },
  {
    hindi: "गोश को खूब गुन करके",
    english: "Cook the mutton well, turning it again and again.",
  },
];

export function Intro({ onPick, onSample, error }: Props) {
  const input = useRef<HTMLInputElement | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const choose = () => input.current?.click();

  return (
    <main className="lp">
      <header className="lp-top">
        <p className="wordmark lp-wordmark">Andaaz Se</p>
        <button type="button" className="lp-link" onClick={onSample}>
          Try the sample
        </button>
      </header>

      <section className="lp-hero">
        <p className="lp-phrase" lang="hi" aria-label="Andaaz se, Hindi for by estimation">
          अंदाज़ से
        </p>
        <h1>
          She never measured anything.
          <br />
          You still want to cook it.
        </h1>
        <p className="lp-lead">
          Give us a minute of her cooking. We write the recipe in her own words
          and ask her the amounts the video never shows.
        </p>
        <button type="button" className="lp-pill" onClick={choose}>
          Upload a video
        </button>
        <p className="lp-note">MP4, up to a minute, with her voice on it.</p>

        {error ? (
          <p className="error lp-error" role="alert">
            {error}
          </p>
        ) : null}

        {photoFailed ? null : (
          <div className="lp-arch">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/sample-photo.jpg"
              alt="A pan of Rogan Josh from the sample video"
              onError={() => setPhotoFailed(true)}
            />
          </div>
        )}
      </section>

      <section className="lp-night">
        <h2>
          Her hands know the amounts. We write down everything else, and ask
          about the rest.
        </h2>
        <button type="button" className="lp-pill" onClick={choose}>
          Upload a video
        </button>
      </section>

      <ul className="lp-strip" aria-label="What Andaaz Se promises">
        {PROMISES.map((text) => (
          <li key={text}>
            <span aria-hidden="true" className="lp-tick" />
            {text}
          </li>
        ))}
      </ul>

      <section className="lp-can">
        <h2 className="lp-kicker">Andaaz Se can</h2>
        <ul>
          {CAN.map((text) => (
            <li key={text}>
              <span>{text}</span>
              <span aria-hidden="true" className="lp-arrow">
                →
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-saffron">
        <div className="lp-card" aria-hidden="true">
          <p className="lp-card-title">Kashmiri Rogan Josh</p>
          <ul>
            <li>
              <span>Mutton</span>
              <span className="lp-chip">by eye</span>
            </li>
            <li>
              <span>Ratanjot oil</span>
              <span className="lp-chip">by eye</span>
            </li>
            <li>
              <span>Yogurt</span>
              <span className="lp-chip mine">2 tbsp</span>
            </li>
          </ul>
          <p className="lp-card-foot">Your amounts are marked. The original is untouched.</p>
        </div>
        <div className="lp-saffron-text">
          <h2>The amount in her head</h2>
          <p>
            Home cooks measure with a glance and a habit. When the video never
            says how much, we leave a blank instead of a guess. You fill it in,
            press Save My Details, and the recipe becomes yours.
          </p>
          <button type="button" className="lp-textlink" onClick={onSample}>
            See the sample recipe →
          </button>
        </div>
      </section>

      <section className="lp-how">
        <h2>How it works</h2>
        <ol>
          {HOW.map((step, index) => (
            <li key={step.title}>
              <span className="lp-step">{index + 1}</span>
              <p className="lp-how-title">{step.title}</p>
              <p className="lp-how-body">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="lp-care">
        <h2>We are careful</h2>
        <div className="lp-care-list">
          {CARE.map((item) => (
            <details key={item.title}>
              <summary>
                <span>{item.title}</span>
                <span aria-hidden="true" className="lp-plus" />
              </summary>
              <p>{item.body}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lp-words">
        <h2>In her words</h2>
        <p className="lp-words-sub">Three steps from the sample video, as she said them.</p>
        <ul>
          {QUOTES.map((quote) => (
            <li key={quote.hindi}>
              <p lang="hi" className="lp-hindi">
                {quote.hindi}
              </p>
              <p className="lp-english">{quote.english}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-closing">
        <h2>Turn one minute of her cooking into a recipe.</h2>
        <button type="button" className="lp-pill" onClick={choose}>
          Upload a video
        </button>
      </section>

      <footer className="lp-footer">
        <div>
          <p className="lp-footer-title">Andaaz Se</p>
          <p>Turn a family cooking video into a recipe you can follow.</p>
          <button type="button" className="lp-footer-link" onClick={onSample}>
            Try the sample
          </button>
        </div>
        <p className="lp-big" lang="hi" aria-hidden="true">
          अंदाज़ से
        </p>
      </footer>

      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime"
        className="file-input"
        onChange={(event) => {
          const video = event.target.files?.[0];
          if (video) onPick(video);
          event.target.value = "";
        }}
      />
    </main>
  );
}
