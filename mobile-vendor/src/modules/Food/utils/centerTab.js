// @native
/** Scrolls a horizontal bar so that the given button sits in its middle. */
export function centerTab(bar, button) {
  if (!bar?.scrollTo || !button?.measureInWindow) return;
  button.measureInWindow((x, y, width) => bar.measureInWindow((barX, barY, barWidth) => {
    if (!width || !barWidth) return;
    bar.scrollTo({ left: Math.max(0, bar.scrollLeft + x - barX - barWidth / 2 + width / 2), behavior: "smooth" });
  }));
}
