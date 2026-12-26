// The book template. mode: "print" (B/W interior) or "screen" (colour, links).
#import "chapter-opening.typ": chapter-opening

#let sans = "Source Sans 3"
#let serif = "Libertinus Serif"
#let mono = "JuliaMono"

#let matter = state("matter", "front")
#let accent-of(mode) = if mode == "print" { rgb("#333333") } else { rgb("#1F5FA8") }
#let accent = state("accent", rgb("#1F5FA8"))

// Pandoc helpers ------------------------------------------------------------
#let horizontalrule = align(center, line(length: 30%, stroke: 0.5pt + luma(120)))

// Chapter numbering (switched on by {mainmatter}) ---------------------------
#let chapter-numbering(..n) = {
  let n = n.pos()
  if n.len() <= 2 { numbering("1.1", ..n) }
}

// Page-role markers --------------------------------------------------------
// A filler page is the blank verso inserted by pagebreak(to: "odd").
#let end-mark = [#metadata("end") <bk-end>]
#let is-quiet(p) = {
  let starts-on(q) = (
    query(heading.where(level: 1)).filter(h => h.location().page() == q)
    + query(<bk-part>).filter(m => m.location().page() == q))
  if starts-on(p).len() > 0 { return true }
  if query(<bk-blank>).any(m => m.location().page() == p) { return true }
  // blank verso: the content before the next opener ended on p - 1
  starts-on(p + 1).any(h => {
    let ends = query(selector(<bk-end>).before(h.location()))
      .filter(m => m.location().page() <= p)
    ends.len() > 0 and ends.last().location().page() == p - 1
  })
}

// KDP prints whole leaves: end the print interior on an even page so the
// page count (and the spine width computed from it) is the printed one.
// A layout-time check oscillates, so the tool counts the pages of a
// first build and asks for the pad with `--input pad=1` when it is odd.
#let even-out = if sys.inputs.at("pad", default: "0") == "1" {
  pagebreak()
  [#metadata("blank") <bk-blank>]
}

// Part title page ------------------------------------------------------------
#let part-page(title) = {
  end-mark
  pagebreak(to: "odd", weak: true)
  [#metadata("part") <bk-part>]
  v(2.4in)
  align(center, text(font: sans, size: 20pt, weight: "semibold", title))
  end-mark
  pagebreak(to: "odd")
}

// Asides ---------------------------------------------------------------------
// Laws of Logic Agents: a centred box between two accent rules -----------------
#let law(label, body) = context {
  let a = accent.get()
  block(width: 100%, breakable: false, above: 1.4em, below: 1.4em,
    inset: (x: 14pt, y: 9pt),
    stroke: (top: 1.5pt + a, bottom: 1.5pt + a),
    align(center, {
      text(font: sans, size: 8pt, weight: "bold", tracking: 1pt, fill: a,
        upper(label))
      v(0.3em)
      set text(size: 11pt, style: "italic", hyphenate: false)
      set par(justify: false)
      body
    }))
}

// Q&A frames (The Little Schemer): question left, answer right ----------------
// A wide frame (long code, tables) stacks the answer under the question.
#let frame(wide: false, q, a) = {
  if wide {
    // the answer runs flush so 64-column code fits; an italic
    // question keeps the two apart
    block(width: 100%, above: 0.8em, below: 0.8em, breakable: true, {
      block(sticky: true, below: 0.5em, emph(q))
      a
    })
  } else {
    set par(justify: false)
    set text(hyphenate: false)
    grid(columns: (1fr, 1.15fr), column-gutter: 16pt,
      inset: (y: 0.35em), q, a)
  }
}

#let aside(kind, body, label: none) = context {
  if kind == "law" {
    return law(if label != none { label } else { "Law" }, body)
  }
  let a = accent.get()
  let label = if label != none { label } else { (
    plain: "Note",
    deeper: "Going deeper",
    trap: "Watch out",
    exercise: "Exercise",
    law: "Law",
  ).at(kind, default: kind) }
  let rule = (
    plain: (left: 1.5pt + luma(110)),
    deeper: (left: 1.5pt + a),
    trap: (left: (paint: black, thickness: 2.5pt, dash: "dashed")),
    exercise: (left: 0.75pt + black, top: 0.75pt + black),
  ).at(kind, default: (left: 1pt + black))
  block(
    width: 100%,
    breakable: true,
    above: 1.1em, below: 1.1em,
    inset: (left: 9pt, right: 4pt, top: 5pt, bottom: 5pt),
    stroke: rule,
    {
      // the label never stays behind at the foot of a page
      block(sticky: true, below: 0.45em,
        text(font: sans, size: 7.5pt, weight: "bold", tracking: 0.6pt,
          fill: if kind == "deeper" { a } else { black }, upper(label)))
      set text(size: 9.5pt)
      body
    },
  )
}

// The book ------------------------------------------------------------------
// meta: title, subtitle, author, running, lang, edition, holder, year, isbn,
// notes, toc-skip, syntaxes, width, height, inside, outside, top, bottom, mono-ink
#let book(mode: "screen", meta: (:), doc) = {
  let is-print = mode == "print" and meta.at("color", default: false) == false
  let a = accent-of(if is-print { "print" } else { "screen" })
  accent.update(a)

  let full-title = if meta.subtitle != "" { meta.title + ": " + meta.subtitle } else { meta.title }
  // a fixed date keeps two builds of the same sources alike
  set document(title: full-title, author: meta.author, date: none)
  set page(
    width: meta.width,
    height: meta.height,
    margin: (inside: meta.inside, outside: meta.outside, top: meta.top, bottom: meta.bottom),
    numbering: "i",
    header: context {
      let p = here().page()
      if is-quiet(p) or matter.get() == "front" { return }
      let prev = query(selector(heading.where(level: 1)).before(here()))
      if prev.len() == 0 { return }
      set text(font: sans, size: 7.5pt, tracking: 0.3pt)
      let num = counter(page).display()
      if calc.even(p) {
        [#num #h(1fr) #smallcaps(meta.running)]
      } else {
        [#prev.last().body #h(1fr) #num]
      }
      v(-4pt)
      line(length: 100%, stroke: 0.4pt + luma(140))
    },
    footer: context {
      let p = here().page()
      let starts = query(heading.where(level: 1)).filter(h => h.location().page() == p)
      if starts.len() > 0 or matter.get() == "front" and not is-quiet(p) {
        align(center, text(font: sans, size: 7.5pt, counter(page).display()))
      }
    },
  )

  set text(font: serif, size: 10.5pt, lang: meta.lang, hyphenate: true,
    fallback: true)
  set par(justify: true, leading: 0.62em, spacing: 0.9em, first-line-indent: 0pt)
  set list(indent: 0.6em, spacing: 0.6em)
  set enum(indent: 0.6em, spacing: 0.6em)

  show link: it => if mode == "print" { it } else { text(fill: a, it) }
  show math.equation: set text(font: "Libertinus Math")

  // Code -------------------------------------------------------------------
  set raw(
    syntaxes: meta.syntaxes,
    theme: if is-print { "themes/print.tmTheme" } else { "themes/screen.tmTheme" },
  )
  show raw: set text(font: mono)
  show raw.where(block: true): set text(size: 8pt)
  // inline code tracks the surrounding size (body, asides, tables)
  show raw.where(block: false): set text(size: 1.05em)
  show raw.where(block: true): it => block(
    width: 100%,
    fill: luma(246),
    stroke: (left: 1pt + luma(170)),
    inset: (left: 7pt, right: 5pt, y: 6pt),
    above: 0.9em, below: 0.9em,
    breakable: true,
    { set par(justify: false, leading: 0.5em); it },
  )

  // Headings ---------------------------------------------------------------
  set heading(numbering: none)
  show heading: set text(font: sans, weight: "semibold")
  show heading.where(level: 1): it => {
    end-mark
    pagebreak(to: "odd", weak: true)
    counter(figure.where(kind: image)).update(0)
    counter(figure.where(kind: table)).update(0)
    context chapter-opening(it, main: matter.get() == "main", accent: a)
  }
  show heading.where(level: 2): it => {
    v(0.6em)
    block(sticky: true, text(size: 13pt, it))
    v(0.2em)
  }
  show heading.where(level: 3): it => block(sticky: true, above: 1.2em,
    text(size: 11pt, it))
  show heading.where(level: 4): it => block(sticky: true, text(size: 10.5pt,
    style: "italic", it.body))

  // Figures ----------------------------------------------------------------
  set image(width: 100%)
  show figure.where(kind: image): set figure.caption(position: bottom)
  show figure.caption: it => align(start, text(font: sans, size: 8.5pt, it))
  set figure(gap: 0.6em, numbering: (..n) => context {
    let c = counter(heading).get()
    if c.len() > 0 and c.first() > 0 and matter.get() == "main" {
      numbering("1.1", c.first(), ..n.pos())
    } else { numbering("1", ..n.pos()) }
  })

  // Tables -----------------------------------------------------------------
  set table(stroke: (x, y) => if y == 0 { (bottom: 0.6pt) } else { none },
    inset: (x: 4pt, y: 4pt))
  show table: set text(size: 9pt)
  show table.cell: set align(left)
  show table.cell: set par(justify: false)
  show table.cell.where(y: 0): set text(font: sans, weight: "semibold")

  // Title page -------------------------------------------------------------
  page(numbering: none, header: none, footer: none, {
    v(1.6in)
    text(font: sans, size: 30pt, weight: "bold", meta.title)
    v(10pt)
    line(length: 40%, stroke: 2pt + a)
    v(10pt)
    text(font: sans, size: 13pt, meta.subtitle)
    v(1fr)
    text(font: sans, size: 13pt, meta.author)
    v(0.4in)
  })
  page(numbering: none, header: none, footer: none, {
    v(1fr)
    set text(size: 8.5pt)
    [#full-title]
    parbreak()
    [#meta.edition]
    parbreak()
    [#meta.rights]
    parbreak()
    if meta.isbn != "" { [ISBN #meta.isbn (#meta.isbn-format)]; parbreak() }
    for note in meta.notes {
      let url = note.match(regex("github\\.com/[\\w./-]*[\\w-]|https?://\\S*[\\w/]"))
      if url == none { [#note] } else {
        let href = if url.text.starts-with("http") { url.text } else { "https://" + url.text }
        [#note.slice(0, url.start)#link(href)[#url.text]#note.slice(url.end)]
      }
      parbreak()
    }
  })

  // Table of contents ------------------------------------------------------
  counter(page).update(1)
  {
    // per-chapter boilerplate sections stay out of the contents
    show outline.entry.where(level: 2): it => {
      let t = it.element.body.fields().at("text", default: "")
      if t in meta.toc-skip { none } else { it }
    }
    show outline.entry.where(level: 1): it => {
      v(0.5em)
      strong(it)
    }
    outline(title: [Contents], depth: 2, indent: 1.2em)
  }

  doc
}
