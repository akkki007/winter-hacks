import Image from "next/image";
import { RecipePreview } from "./recipe-preview";

const workflow = [
  ["Record a family recipe", "Film the cook talking through the recipe, with the pan and their hands in view."],
  ["Keep the little details", "Match spoken instructions with gestures and changes you can see, like when the carrots turn glossy."],
  ["Cook it again", "Follow the steps at your own pace and check with the cook when a measure is unclear."],
];

export default function Home() {
  return (
    <main id="top">
      <div className="winter">
        <div className="snow" aria-hidden="true" />
        <div className="container">
          <header className="header">
            <a className="brand" href="#top">
              <span className="brand-mark" aria-hidden="true">❄</span>
              Andaaz Se
            </a>
            <nav aria-label="Main navigation">
              <a className="nav-link" href="#how-it-works">How it works</a>
              <a className="nav-button" href="#example">Try a sample <span aria-hidden="true">→</span></a>
            </nav>
          </header>
          <section className="hero" aria-labelledby="hero-title">
            <div className="hero-copy">
              <p className="eyebrow"><span aria-hidden="true">❄</span> FROM YOUR FAMILY KITCHEN</p>
              <h1 id="hero-title">Recipes that <em>feel like home.</em></h1>
              <p className="lead">Turn a video of Dadi cooking into a recipe you can follow, down to the little cues she knows by heart.</p>
              <a className="primary-button" href="#example">Explore a sample recipe <span aria-hidden="true">→</span></a>
            </div>
            <figure className="hero-photo">
              <Image
                src="/winter-halwa.webp"
                alt="Gajar ka halwa with pistachios in a bronze bowl by a frosty kitchen window"
                fill
                preload
                sizes="(max-width: 760px) 92vw, 50vw"
              />
              <figcaption>
                <span>THE SAMPLE RECIPE</span>
                <strong>Gajar ka halwa</strong>
              </figcaption>
            </figure>
          </section>
        </div>
      </div>

      <section className="container process" id="how-it-works" aria-labelledby="process-title">
        <h2 id="process-title">From kitchen to recipe</h2>
        <ol className="process-grid">
          {workflow.map(([title, description]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="example" id="example" aria-labelledby="example-title">
        <div className="container example-grid">
          <div>
            <p className="eyebrow example-label">SAMPLE RECIPE</p>
            <h2 id="example-title">Gajar ka halwa</h2>
            <p>See how a gesture, a change in texture, and a quick question can make Dadi’s instructions easier to follow.</p>
          </div>
          <RecipePreview />
        </div>
      </section>

      <footer className="container footer">
        <a className="brand" href="#top"><span className="brand-mark" aria-hidden="true">❄</span> Andaaz Se</a>
        <a href="#top">Back to top <span aria-hidden="true">↑</span></a>
      </footer>
    </main>
  );
}
