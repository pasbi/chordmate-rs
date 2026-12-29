import "./quiz.css";
import ReactDOM from "react-dom/client";
import { EffectGallery } from "./components/EffectGallery";
import QuizApp from "./QuizApp";

/** The quiz's address with this in it opens the gallery of its shows instead of the quiz. */
const GALLERY_PARAMETER = "effekte";

const root = ReactDOM.createRoot(document.getElementById("root")!);
root.render(
  new URLSearchParams(location.search).has(GALLERY_PARAMETER) ? <EffectGallery /> : <QuizApp />
);
