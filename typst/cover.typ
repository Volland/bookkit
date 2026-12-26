// Draws a cover from a list the tool laid out: rectangles, one image and lines of text.
// All lengths are in inches. With `notext` only the background is drawn, for the contrast check.
#let d = json(bytes(sys.inputs.data))
#let notext = sys.inputs.at("notext", default: "") == "1"
#set page(width: d.width * 1in, height: d.height * 1in, margin: 0pt, fill: rgb(d.background))
#set text(hyphenate: false, top-edge: "ascender", bottom-edge: "descender")

#for item in d.items {
  if item.kind == "image" {
    place(top + left, dx: item.x * 1in, dy: item.y * 1in,
      box(width: item.width * 1in, height: item.height * 1in, clip: true,
        image(item.path, width: 100%, height: 100%, fit: "cover")))
  } else if item.kind == "rect" {
    place(top + left, dx: item.x * 1in, dy: item.y * 1in,
      rect(width: item.width * 1in, height: item.height * 1in, fill: rgb(item.fill)))
  } else if item.kind == "text" and not notext {
    let body = box(width: item.width * 1in, height: item.height * 1in,
      align(if item.align == "center" { center + horizon } else { left + horizon },
        text(font: item.font, size: item.size * 1pt, weight: if item.bold { "bold" } else { "regular" },
          fill: rgb(item.color), item.text)))
    if item.rotate {
      // The box is given as it lies on the page: narrow and tall.
      place(top + left, dx: (item.x + item.width / 2 - item.height / 2) * 1in, dy: (item.y + item.height / 2 - item.width / 2) * 1in,
        rotate(90deg, box(width: item.height * 1in, height: item.width * 1in,
          align(center + horizon, text(font: item.font, size: item.size * 1pt, weight: if item.bold { "bold" } else { "regular" }, fill: rgb(item.color), item.text)))))
    } else {
      place(top + left, dx: item.x * 1in, dy: item.y * 1in, body)
    }
  }
}
