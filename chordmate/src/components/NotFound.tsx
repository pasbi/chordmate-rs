import { Link, useLocation } from "react-router-dom";
import { TextPage } from "./TextPage.tsx";

const LINK_CLASSES = "text-blue-600 dark:text-blue-400 underline";

/** Shown for any address no route matches, such as a mistyped one. */
export default function NotFound() {
  const { pathname } = useLocation();
  return (
    <TextPage title="Page not found">
      <section className="flex flex-col gap-2">
        <p>
          There is nothing at <code>{pathname}</code>.
        </p>
        <p>
          Go to your{" "}
          <Link to="/songs" className={LINK_CLASSES}>
            songs
          </Link>{" "}
          or to the {/* The quiz is a page of its own (quiz.html), so it takes a real page load. */}
          <a href="/quiz" className={LINK_CLASSES}>
            song quiz
          </a>
          .
        </p>
      </section>
    </TextPage>
  );
}
