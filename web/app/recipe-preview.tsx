"use client";

import { useState } from "react";

const cues = [
  {
    label: "Sauté the carrots",
    quote: "Jab gajar chamakne lage, tab doodh daalna.",
    instruction: "Stir the grated carrots until they soften and look glossy. That’s your cue to add the milk.",
  },
  {
    label: "Add a little ghee",
    quote: "Bas thoda sa ghee.",
    instruction: "Dadi tips a single spoonful into the pan. The gesture shows how many spoonfuls she used.",
    question: "What size spoon did you use?",
  },
  {
    label: "Finish the halwa",
    quote: "Jab gaadha ho jaaye, gas band kar do.",
    instruction: "Keep stirring until the mixture thickens and a spoon drawn across the pan leaves a trail. Then turn off the heat.",
  },
];

export function RecipePreview() {
  const [active, setActive] = useState(0);
  const cue = cues[active];

  return (
    <div className="recipe-card">
      <div className="cue-buttons" role="group" aria-label="Example cooking steps">
        {cues.map(({ label }, index) => (
          <button key={label} type="button" aria-pressed={index === active} aria-controls="sample-cue" onClick={() => setActive(index)}>
            {label}
          </button>
        ))}
      </div>
      <div className="cue-body" id="sample-cue" aria-live="polite">
        <blockquote lang="hi-Latn">“{cue.quote}”</blockquote>
        <p>{cue.instruction}</p>
        {cue.question && <p className="cue-question"><strong>Ask the cook</strong> {cue.question}</p>}
      </div>
    </div>
  );
}
