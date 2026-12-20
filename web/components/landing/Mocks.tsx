import { Icon } from "../Icon";

/*
 * Illustrations of the product, drawn as UI rather than pictures. They are
 * decorative: every claim they make is also in the text beside them. The
 * quotes, times and questions are taken from the sample recipe.
 */

export function TranscriptMock() {
  return (
    <div className="mock-window" aria-hidden="true">
      <div className="mw-bar">
        <span className="mw-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="mw-file">
          <Icon name="film" size={14} />
          rogan-josh.mp4
        </span>
        <span className="mw-badge">Hindi · 0:58</span>
      </div>

      <div className="mw-tabs">
        <span data-on="yes">Transcript</span>
        <span>Cues</span>
        <span>Frames</span>
      </div>

      <ol className="mw-lines">
        <li>
          <time>0:25</time>
          <p lang="hi">तेल गरम मसाला</p>
        </li>
        <li>
          <time>0:26</time>
          <p lang="hi">
            गोश को <mark data-cue="feel">खूब</mark> गुन करके
          </p>
          <span className="mw-tag" data-cue="feel">
            By feel
          </span>
        </li>
        <li data-active="yes">
          <time>0:27</time>
          <p lang="hi">
            पानी डाल कर के पकाओगे <mark data-cue="watch">जब पानी सुख गया</mark>
          </p>
          <span className="mw-tag" data-cue="watch">
            Watch for
          </span>
        </li>
        <li>
          <time>0:30</time>
          <p lang="hi">दही टफ का पाउडर डाल के भुना</p>
        </li>
      </ol>

      <ul className="mw-status">
        <li data-state="done">
          <span className="mw-mark">
            <Icon name="check" size={12} />
          </span>
          <strong>Listen</strong>
          <span>10 lines, a time on every word</span>
        </li>
        <li data-state="done">
          <span className="mw-mark">
            <Icon name="check" size={12} />
          </span>
          <strong>Look</strong>
          <span>3 moments at the pan, read frame by frame</span>
        </li>
        <li data-state="now">
          <span className="mw-mark" />
          <strong>Write</strong>
          <span>6 steps, each with her quote</span>
        </li>
      </ul>

      <div className="mw-input">
        <Icon name="search" size={15} />
        <span>Search what she said</span>
        <kbd>/</kbd>
      </div>
    </div>
  );
}

const BARS = Array.from(
  { length: 54 },
  (_, i) => 14 + Math.round(70 * Math.abs(Math.sin(i * 0.62) * Math.cos(i * 0.21 + 0.4))),
);

export function ListenMock() {
  return (
    <div className="fm fm-listen" aria-hidden="true">
      <div className="wave">
        {BARS.map((height, index) => (
          <i key={index} style={{ height: `${height}%` }} data-past={index < 22 ? "yes" : "no"} />
        ))}
        <span className="wave-head" />
      </div>
      <div className="words">
        <span>
          <b lang="hi">पानी</b>
          <small>0:26.9</small>
        </span>
        <span>
          <b lang="hi">डाल</b>
          <small>0:27.3</small>
        </span>
        <span data-on="yes">
          <b lang="hi">पकाओगे</b>
          <small>0:27.9</small>
        </span>
        <span>
          <b lang="hi">जब</b>
          <small>0:28.4</small>
        </span>
      </div>
    </div>
  );
}

export function LookMock() {
  return (
    <div className="fm fm-look" aria-hidden="true">
      <div className="frames">
        <figure>
          <span className="pan-art pan-art-a" />
          <figcaption>0:25</figcaption>
        </figure>
        <figure data-on="yes">
          <span className="pan-art pan-art-b" />
          <figcaption>0:27</figcaption>
        </figure>
        <figure>
          <span className="pan-art pan-art-c" />
          <figcaption>0:29</figcaption>
        </figure>
      </div>
      <p className="look-note">
        <Icon name="eye" size={14} />
        <span>
          <b>Seen at 0:27</b> A hand adds water to the pan.
        </span>
      </p>
    </div>
  );
}

export function WriteMock() {
  return (
    <div className="fm fm-write" aria-hidden="true">
      <div className="wm-step">
        <span className="wm-no">03</span>
        <div>
          <p className="wm-text">Add water to the pan and let it cook until the water dries up.</p>
          <p className="wm-said">
            <span className="wm-time">
              <Icon name="play" size={9} />
              0:27
            </span>
            <span lang="hi">पानी डाल कर के पकाओगे जब पानी सुख गया</span>
          </p>
        </div>
      </div>
      <p className="wm-check">
        <Icon name="check" size={13} />
        Quote matched to the transcript
      </p>
    </div>
  );
}

export function VersionMock() {
  return (
    <div className="mock-version" aria-hidden="true">
      <div className="mv-head">
        <div>
          <p className="mv-kicker">Ingredients</p>
          <p className="mv-title">Kashmiri Rogan Josh</p>
        </div>
        <div className="mv-seg">
          <span>Original</span>
          <span data-on="yes">My version</span>
        </div>
      </div>

      <ul className="mv-rows">
        <li data-filled="yes">
          <span>Mutton</span>
          <span className="mv-input">1 kg</span>
        </li>
        <li data-filled="yes">
          <span>Oil</span>
          <span className="mv-input">3 tbsp</span>
        </li>
        <li data-filled="yes">
          <span>Yogurt</span>
          <span className="mv-input">½ cup</span>
        </li>
        <li data-filled="no">
          <span>
            Ratanjot
            <small>How much ratanjot is needed?</small>
          </span>
          <span className="mv-input mv-input-empty">
            <i className="mv-caret" />
            your amount
          </span>
        </li>
      </ul>

      <div className="mv-meter">
        <span>3 of 6 amounts are yours</span>
        <span className="mv-bar">
          <i style={{ width: "50%" }} />
        </span>
      </div>

      <div className="mv-actions">
        <span className="mv-save">Save My Details</span>
        <span className="mv-saved">
          <Icon name="lock" size={13} />
          Kept on this device
        </span>
      </div>

      <div className="mv-pdf">
        <span className="mv-pdf-icon">
          <Icon name="file" size={16} />
        </span>
        <span>
          <b>kashmiri-rogan-josh-my-version.pdf</b>
          <small>Your amounts marked with an asterisk</small>
        </span>
      </div>
    </div>
  );
}
