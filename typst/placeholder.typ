// A plain cover made from title and author, used until a finished one exists.
#let w = float(sys.inputs.w) * 1in
#let h = float(sys.inputs.h) * 1in
#set page(width: w, height: h, margin: 0.6in, fill: rgb("#eef2f6"))
#set text(font: "Source Sans 3", fill: rgb("#16324f"), hyphenate: false)
#v(0.8in)
#text(size: 34pt, weight: "bold", sys.inputs.title)
#v(12pt)
#line(length: 40%, stroke: 2pt + rgb("#1F5FA8"))
#v(12pt)
#text(size: 14pt, sys.inputs.at("subtitle", default: ""))
#v(1fr)
#text(size: 14pt, sys.inputs.author)
