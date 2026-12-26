// How a chapter starts. Override this file alone with overrides/chapter-opening.typ.
#let chapter-opening(it, main: false, accent: black) = {
  v(1.1in)
  context if it.numbering != none and main {
    text(size: 9pt, tracking: 1.2pt, fill: accent,
      upper[Chapter #counter(heading).display("1")])
    v(4pt)
  }
  block(text(size: 21pt, hyphenate: false, it.body))
  v(0.45in)
}
