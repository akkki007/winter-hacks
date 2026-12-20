"use client";

import { useRef } from "react";

type Props = {
  onPick: (video: File) => void;
  onSample: () => void;
  error: string | null;
};

export function Intro({ onPick, onSample, error }: Props) {
  const input = useRef<HTMLInputElement | null>(null);

  return (
    <main className="intro">
      <div className="intro-sky" aria-hidden="true" />

      <div className="intro-body">
        <p className="wordmark">Andaaz Se</p>

        <p className="phrase" lang="hi" aria-label="Andaaz se, Hindi for by estimation">
          अंदाज़ से
        </p>

        <h1>
          She never measured anything.
          <br />
          You still want to cook it.
        </h1>

        <p className="lead">
          Give us a minute of her cooking. We write down the steps in her own
          words, point each one at the second she said it, and ask her the
          amounts the video never shows.
        </p>

        <div className="actions">
          <button type="button" className="primary" onClick={() => input.current?.click()}>
            Upload a video
          </button>
          <button type="button" className="secondary" onClick={onSample}>
            Try the sample
          </button>
        </div>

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

        <p className="note">MP4, up to a minute, with her voice on it.</p>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
