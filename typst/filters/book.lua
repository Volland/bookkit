-- Pandoc filter shared by the Typst (print/screen) and EPUB builds.
-- Turns the fenced divs produced by the tool into book elements:
--   ::: {.aside .plain|.deeper|.trap|.exercise|.law}   asides and Laws
--   :::: {.frame [.wide]} ::: {.q} … ::: {.a} …        Q&A frames
--   ::: {.part}                                        part title pages

local labels = {
  plain = "Note",
  deeper = "Going deeper",
  trap = "Watch out",
  exercise = "Exercise",
  law = "Law",
}

local function is_typst()
  return FORMAT:match("typst") ~= nil
end

local function child(el, class)
  for _, b in ipairs(el.content) do
    if b.t == "Div" and b.classes:includes(class) then return b end
  end
end

local function frame(el)
  local q, a = child(el, "q"), child(el, "a")
  if not (q and a) then return nil end
  if is_typst() then
    local wide = el.classes:includes("wide") and "true" or "false"
    local blocks = { pandoc.RawBlock("typst", "#frame(wide: " .. wide .. ")[") }
    for _, b in ipairs(q.content) do table.insert(blocks, b) end
    table.insert(blocks, pandoc.RawBlock("typst", "][")
    )
    for _, b in ipairs(a.content) do table.insert(blocks, b) end
    table.insert(blocks, pandoc.RawBlock("typst", "]"))
    return blocks
  end
  el.classes = { "frame" }
  return el
end

function Div(el)
  if el.classes:includes("frame") then return frame(el) end
  if el.classes:includes("part") then
    local title = pandoc.utils.stringify(el.content)
    if is_typst() then
      return pandoc.RawBlock("typst", "#part-page[" .. title .. "]")
    end
    return pandoc.Header(1, title, pandoc.Attr("", { "part", "unnumbered" }))
  end
  if el.classes:includes("aside") then
    local kind = "plain"
    for k, _ in pairs(labels) do
      if el.classes:includes(k) then kind = k end
    end
    -- A leading bold run ("**The First Law**", "**Exercise 2.1 ★**") is the
    -- author's label: promote it instead of adding a second, generic one.
    local label = el.attributes["label"] or labels[kind]
    el.attributes["label"] = nil
    local first = el.content[1]
    if first and first.t == "Para" and first.content[1]
        and first.content[1].t == "Strong" then
      label = pandoc.utils.stringify(first.content[1]):gsub("[.:]%s*$", "")
      table.remove(first.content, 1)
      while first.content[1] and (first.content[1].t == "Space"
          or first.content[1].t == "SoftBreak") do
        table.remove(first.content, 1)
      end
      if #first.content == 0 then table.remove(el.content, 1) end
    end
    if is_typst() then
      local esc = label:gsub("\\", "\\\\"):gsub('"', '\\"')
      local blocks = { pandoc.RawBlock("typst",
        '#aside("' .. kind .. '", label: "' .. esc .. '")[') }
      for _, b in ipairs(el.content) do table.insert(blocks, b) end
      table.insert(blocks, pandoc.RawBlock("typst", "]"))
      return blocks
    end
    local head = pandoc.Para({ pandoc.Strong({ pandoc.Str(label) }) })
    head = pandoc.Div({ head }, pandoc.Attr("", { "aside-label" }))
    table.insert(el.content, 1, head)
    el.classes = { "aside", kind }
    return el
  end
end
