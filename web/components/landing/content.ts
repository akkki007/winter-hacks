import type { IconName } from "../Icon";

/*
 * Landing copy. Every promise here is something the pipeline does: the limits
 * match api/media.py, the cue phrases match api/evidence.py, and the FAQ
 * answers follow the README and setup notes.
 */

export const NAV = [
  { href: "#how", label: "How it works" },
  { href: "#listens", label: "What it hears" },
  { href: "#families", label: "For families" },
  { href: "#faq", label: "FAQ" },
] as const;

export const LIMITS = "MP4 or MOV · under 60 seconds · up to 40 MB";

export const STACK: ReadonlyArray<{ icon: IconName; label: string; role: string }> = [
  { icon: "film", label: "FFmpeg", role: "cuts the clip into sound and frames" },
  { icon: "wave", label: "Amazon Transcribe", role: "hears Hindi and English, word by word" },
  { icon: "scan", label: "Amazon Bedrock", role: "looks at the pan and writes the recipe" },
  { icon: "server", label: "FastAPI", role: "runs each video through, start to finish" },
  { icon: "window", label: "Next.js", role: "serves the page you are reading" },
];

export const STATS = [
  { value: "~30 s", label: "to read a one-minute video" },
  { value: "2", label: "languages, Hindi and English, mixed freely" },
  { value: "0", label: "amounts invented. Unsaid means by eye" },
] as const;

export const HOW = [
  {
    mock: "listen",
    no: "01",
    kicker: "Listen",
    title: "Hears Every Word",
    body: "Amazon Transcribe reads Hindi and English with a time on every word, so each step can point at the second she said it.",
  },
  {
    mock: "look",
    no: "02",
    kicker: "Look",
    title: "Looks Where She Points",
    body: "When she says “until the water dries”, ClipCook reads the frames two seconds either side and notes what the pan looked like.",
  },
  {
    mock: "write",
    no: "03",
    kicker: "Write",
    title: "Writes It Down, With Receipts",
    body: "Every step carries her quote and its timestamp. A quote she never said is swapped for words she did.",
  },
] as const;

export const FAMILY: ReadonlyArray<{ icon: IconName; title: string; body: string }> = [
  {
    icon: "users",
    title: "Save the Dishes Only One Person Knows",
    body: "Record her making it once, while she still cooks it by heart. ClipCook keeps her voice, her words and the second she said each step.",
  },
  {
    icon: "pencil",
    title: "Turn Andaaz Into Your Own Measure",
    body: "Every amount she judged by eye gets a blank. Type what works in your kitchen and press Save My Details. The original stays as she cooked it.",
  },
  {
    icon: "printer",
    title: "Print It Like a Recipe Card",
    body: "Download the original or your version as a PDF, with your own amounts marked.",
  },
];

export const CUES = [
  {
    kind: "feel",
    hindi: "थोड़ा सा",
    roman: "thoda sa",
    means: "a little",
    does: "Marked by eye, with a question asking how much.",
  },
  {
    kind: "feel",
    hindi: "खूब",
    roman: "khoob",
    means: "plenty, really well",
    does: "Kept in her words. Never turned into a number.",
  },
  {
    kind: "feel",
    hindi: "स्वाद अनुसार",
    roman: "swaad anusaar",
    means: "to taste",
    does: "Left blank for you to set in My version.",
  },
  {
    kind: "watch",
    hindi: "जब पानी सुख गया",
    roman: "jab paani sukh gaya",
    means: "once the water has dried",
    does: "The frames around that second are read, and the step says what to look for.",
  },
  {
    kind: "watch",
    hindi: "लाल रंग आने तक",
    roman: "laal rang aane tak",
    means: "until it turns red",
    does: "The step waits on the colour, not the clock.",
  },
  {
    kind: "watch",
    hindi: "सुनहरा होने तक",
    roman: "sunehra hone tak",
    means: "until it turns golden",
    does: "Paired with what the pan looked like at that moment.",
  },
] as const;

export const FAQ = [
  {
    q: "What kind of video works best?",
    a: "A clip under a minute and under 40 MB, as MP4 or MOV, with her voice on it. Frame the pan and her hands. An amount she never says out loud is fine: that is the case ClipCook is for.",
  },
  {
    q: "Which languages does it understand?",
    a: "Hindi and English, and the mix of the two most kitchens speak. Her quotes stay in Devanagari beside the English steps, so nothing she said is flattened into a translation.",
  },
  {
    q: "Will it guess the amounts she never gave?",
    a: "No. An amount is written down only when she says it or the screen shows it. Everything else is marked by eye, with a question beside it, for you to fill in.",
  },
  {
    q: "Where do my own quantities go?",
    a: "Nowhere but this browser. Save My Details keeps them on this device and lays them over a copy of the recipe. The original stays exactly as she cooked it.",
  },
  {
    q: "What happens to the video I upload?",
    a: "It is kept in a private storage bucket while the recipe is made. On the demo, uploads are deleted after seven days, and recipes are held only in the server’s memory, so a restart clears them.",
  },
  {
    q: "Can I print the recipe?",
    a: "Yes. Download the original or your version as a PDF laid out like a recipe card, with your own amounts marked by an asterisk. The PDF carries the English steps; her Hindi quotes stay on the page.",
  },
] as const;
