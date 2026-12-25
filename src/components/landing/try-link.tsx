"use client";
import { glide, story } from "./glide";

/** Goes to the tiles without racing through the story: the scene on screen holds still and slides away. */
export function TryLink({ className }: { className?: string }) {
  return (
    <a
      href="#try"
      className={className}
      onClick={(e) => {
        const to = document.getElementById("try"), tale = document.getElementById("story");
        if (!to || !tale || e.metaKey || e.ctrlKey || e.shiftKey || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        e.preventDefault();
        const top = () => to.getBoundingClientRect().top + window.scrollY - 64;
        const last = tale.offsetTop + tale.offsetHeight - window.innerHeight; // where the pinned stage lets go
        const skip = window.scrollY < last;
        if (skip) window.scrollTo({ top: last, behavior: "instant" });
        glide(top, 1000, () => { history.pushState(null, "", "#try"); to.focus({ preventScroll: true }); });
        story.held = skip;
      }}
    >
      Try it
    </a>
  );
}
