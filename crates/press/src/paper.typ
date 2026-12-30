// The one layout of the printed version. Everything it says comes from book.json.
// A screen pixel becomes .72pt, which sets body text at about 10pt.
#let data = json("book.json")
#let px = .72pt
#let ink = (title: rgb("#1C1C1E"), body: rgb("#2C2C2E"), soft: rgb("#5A5A5E"), line: rgb("#C9C9CC"), edge: rgb("#87878A"), action: rgb("#2544C0"), lit: rgb("#E9EEFF"), muted: rgb("#EBEBEB"))
#let sans = ("Geist", "Source Han Sans SC")
#let mono = ("Geist Mono", "Source Han Sans SC")
#let lessons = data.chapters.map(c => c.lessons).flatten()

#set document(title: if data.cut { lessons.first().title } else { data.book.title }, author: data.book.authors)
#set page(
  paper: "a4",
  margin: (x: 20mm, top: 22mm, bottom: 20mm),
  header: context {
    set text(8pt, ink.soft)
    let here = here().page()
    let seen = query(<lesson>).filter(l => l.location().page() <= here)
    if data.cut or here > 1 [#data.book.title #h(1fr) #if seen.len() > 0 { seen.last().value }]
  },
  footer: context align(center, text(8pt, ink.soft, counter(page).display("1 / 1", both: true))),
)
// The words of the layout itself follow the language of the book.
#let tongue = data.book.language.split("-")
#let zh = tongue.first() == "zh"
#let say(chinese, english) = if zh { chinese } else { english }
#set text(font: sans, size: 10pt, fill: ink.body, lang: lower(tongue.first()), region: if zh { "cn" } else { none })
// Numbers that stand under each other are of one width. In running text they keep their own.
#let digits(it) = text(number-width: "tabular", it)
#set enum(numbering: n => digits(str(n) + "."))
#show table: digits
#set par(leading: .8em, spacing: 1.25em, justify: false)
#set block(spacing: 1.35em)
#set strong(delta: 200)

// A place to write in, where a private letter stands in the text.
#let gap(width: 34pt, height: 1.5em) = box(width: width, height: height, baseline: .4em, stroke: .8pt + ink.title, radius: 3pt)
#let holes = regex("[\u{E000}-\u{F8FF}]")
#let words(s) = {
  let parts = s.split(holes)
  parts.join(gap())
}
// A formula as the compiler set it, term by term. A line may end between two terms.
#let terms(p) = p.terms.map(t => box(
  baseline: t.depth * 1em,
  width: t.width * 1em,
  height: (t.height + t.depth) * 1em,
  place(dx: -p.margin * 1em, dy: -p.margin * 1em, image(t.name, width: (t.width + 2 * p.margin) * 1em)),
)).join()
// A number stays with its unit.
#let tied(s) = s.replace(regex("第 (\\d)"), m => "第\u{a0}" + m.captures.at(0)).replace(regex("(\\d) (\\p{Han})"), m => m.captures.join("\u{a0}"))
#let runs(all) = {
  all.map(r => {
    if "math" in r { return terms(r.math) }
    if "note" in r { return super(typographic: false, size: .72em, text(ink.soft, r.note)) }
    if "url" in r { return if r.text == r.url { link(r.url) } else { r.text + [ ] + text(ink.soft, link(r.url)) } }
    if r.text == "\n" { return linebreak() }
    let it = if "code" in r { text(font: mono, .92em, r.text) } else { tied(r.text) }
    if "bold" in r { it = text(fill: ink.title, strong(it)) }
    if "italic" in r { it = emph(it) }
    if "gone" in r { it = strike(it) }
    it
  }).join()
}
// Chinese has both edges even, save for the last line. Long words and addresses would tear it apart.
#let prose(blocks, even: true) = {
  set par(justify: even and zh)
  blocks.map(b => if "runs" in b { par(runs(b.runs)) } else {
    let items = b.items.map(i => prose(i, even: even))
    if "from" in b { enum(start: b.from, ..items) } else { list(..items) }
  }).join()
}
#let relations = ("=", "≈", "≤", "≥", "≠", "∝")
#let formula(p) = {
  // Lines after the first start behind the left side, sign under sign.
  let first = p.plan.terms.position(t => t.sign in relations)
  let left = if first == 1 { p.plan.terms.first().width * 1em } else { 0em }
  // As wide as its longest line, in the middle, with its own lines still at the left.
  align(center, block(above: 1.6em, below: 1.6em, align(start, par(leading: .7em, hanging-indent: left, terms(p.plan)))))
}
#let pitfall(p) = block(width: 100%, fill: ink.muted.lighten(45%), radius: 7pt, inset: 11pt, {
  block(below: .8em, text(weight: 600, fill: ink.title, say("容易弄错", "Common mistake")))
  prose(p.blocks)
})
#let example(p) = block(width: 100%, stroke: .8pt + ink.line, radius: 9pt, inset: 12pt, {
  block(below: .8em, text(weight: 600, fill: ink.title, say("例题", "Example")))
  set text(ink.title)
  prose(p.question)
  { set text(ink.body); enum(spacing: 1em, ..p.steps.map(prose)) }
  pad(left: 1.4em, strong(prose(p.result)))
})
#let notes(p) = {
  block(above: 2.4em, below: .9em, sticky: true, text(9pt, weight: 600, fill: ink.title, say("出处", "Sources")))
  set text(8.5pt)
  enum(spacing: .8em, numbering: n => digits(text(ink.soft, str(n))), ..p.items.map(i => prose(i, even: false)))
}
#let small(body) = text(8pt, ink.soft, body)

// Stays on one page if it can.
#let keep(body) = layout(size => {
  let tall = measure(block(width: size.width, body)).height > 520pt
  block(width: 100%, breakable: tall, body)
})

#let code(p, marks) = layout(size => {
  let most = calc.max(..p.lines.map(l => l.text.clusters().map(c => if c.match(regex("[\u{2E80}-\u{FFEF}]")) != none { 1.7 } else { 1 }).sum(default: 0)), 1)
  let fit = calc.max(6pt, calc.min(8.5pt, (size.width - 42pt) / (most * .605)))
  block(width: 100%, fill: white, stroke: .6pt + ink.line, radius: 6pt, inset: (x: 6pt, y: 6pt), {
    set text(font: mono, size: fit)
    set par(leading: .5em)
    grid(
      columns: (18pt, 1fr),
      ..p.lines.enumerate().map(((i, l)) => {
        let lit = l.id in p.at("lit", default: ())
        let box-of = (
          fill: if lit { ink.lit },
          stroke: if lit { (left: 2pt + ink.action) } else if l.id in marks.among { .6pt + ink.edge },
          inset: (x: 4pt, y: 2.6pt),
        )
        (
          grid.cell(inset: (y: 2.6pt, right: 4pt), align(right + horizon, text(ink.soft, str(i + 1)))),
          grid.cell(..box-of, if l.id in marks.covered { gap(width: 60%, height: 1em) } else {
            // Blanks at the start of a line are part of the code.
            let lead = l.text.len() - l.text.trim(at: start).len()
            h(lead * .6em)
            words(l.text.trim(at: start))
            sym.zws
          }),
        )
      }).flatten(),
    )
  })
})

#let grid-of(p, marks) = {
  let lit = p.at("lit", default: ())
  let side(c) = if c.at("number", default: false) { right } else { left }
  table(
    columns: p.columns.map(_ => 1fr),
    stroke: (x, y) => (bottom: if y == 0 { .9pt + ink.edge } else { .5pt + ink.line }),
    inset: (x: 7pt, y: 6pt),
    table.header(..p.columns.map(c => align(side(c), text(9pt, weight: 500, fill: ink.soft, c.name)))),
    ..p.rows.map(r => r.cells.enumerate().map(((i, s)) => {
      let at = r.id + "-" + p.columns.at(i).id
      table.cell(
        fill: if at in lit { ink.lit },
        align(side(p.columns.at(i)), if at in marks.covered { gap() } else if at in marks.among {
          // Dotted: one of the places to choose from.
          box(outset: (x: 5pt, y: 3pt), radius: 3pt, stroke: (paint: ink.edge, thickness: .6pt, dash: "dashed"), s)
        } else { words(s) }),
      )
    })).flatten(),
  )
}

// In one row if the squares need not shrink much, else in rows of one length.
#let sequence(p, marks) = layout(size => {
  let n = p.items.len()
  let gap = 5pt
  let fits(side) = calc.max(1, int(calc.floor((size.width + gap) / (side + gap))))
  let columns = if n <= fits(28pt) { n } else { calc.ceil(n / calc.ceil(n / fits(34pt))) }
  let side = calc.min(34pt, (size.width + gap) / columns - gap)
  grid(
    columns: columns,
    column-gutter: gap,
    row-gutter: 7pt,
    ..p.items.enumerate().map(((i, it)) => align(center, stack(
      spacing: 4pt,
      block(
        width: side, height: side, radius: 6pt, fill: if it.id in p.at("lit", default: ()) { ink.lit } else { white },
        stroke: if it.id in p.at("lit", default: ()) { 1.6pt + ink.action } else { .8pt + ink.edge },
        align(center + horizon, if it.id in marks.covered or it.text.contains(holes) { none } else { text(12pt, weight: 500, it.text) }),
      ),
      small(str(i + 1)),
    ))),
  )
})

// The wide way unless its words would come out too small.
#let picture(p) = layout(size => {
  let way = p.ways.find(w => size.width >= w.width * px * .62)
  if way == none { way = p.ways.last() }
  // Standing up it takes much of a page, so it is drawn a little smaller.
  let k = if way.height > way.width { .85 } else { 1 }
  block(width: 100%, breakable: false, align(center, {
    // A tall photo leaves room for its text on the page.
    image(way.name, alt: p.label, width: calc.min(size.width, way.width * px * k, 170mm * way.width / way.height))
    if p.caption != none { block(above: .7em, small(p.caption)) }
  }))
})

#let sides = (start: start, center: center, end: end, stretch: start)
#let grounds = (tile: white, muted: ink.muted, action: ink.action, selected: ink.lit, line: ink.edge)
#let shape(p) = {
  let tone = p.at("tone", default: "plain")
  let round = p.at("round", default: none)
  (
    fill: grounds.at(tone, default: none),
    stroke: if tone == "tile" { .5pt + ink.line } else if tone == "selected" { 1pt + ink.action },
    radius: if round == "full" { 50% } else if round == "control" { 7pt } else if round == "small" { 3pt } else { 0pt },
    inset: p.at("padding", default: 0) * px,
  )
}
// Flat on paper. An empty slot is a dashed frame. What was acted out stands in the middle, as on screen.
#let blocks(p, marks) = layout(size => {
  let side = calc.min(34pt, (size.width + 5pt) / p.slots - 5pt)
  let lit = p.at("lit", default: ())
  let words(name) = if p.at(name, default: none) != none { (text(10pt, ink.title, p.at(name)),) } else { () }
  align(if p.at("slotted", default: false) { center } else { start }, align(start, block(stack(spacing: 6pt, ..words("label"), stack(dir: ltr, spacing: 5pt, ..range(p.slots).map(i => {
    let it = p.items.at(i, default: none)
    let on = it != none and it.id in lit
    block(
      width: side, height: side, radius: 6pt, fill: if it == none { none } else if on { ink.lit } else { white },
      stroke: if it == none and not p.at("slotted", default: false) { none } else if it == none { (paint: ink.edge, thickness: .8pt, dash: "dashed") } else if on { 1.6pt + ink.action } else { .8pt + ink.edge },
      align(center + horizon, if it == none or it.id in marks.covered { none } else { text(12pt, weight: 500, it.text) }),
    )
  })), ..words("note")))))
})
#let length(p, name) = if p.at(name, default: none) == none { auto } else { p.at(name) * px }
#let placed(n) = n.type == "Box" and (n.props.at("left", default: none) != none or n.props.at("top", default: none) != none)

#let draw(node, marks) = {
  let p = node.props
  let kind = node.type
  if kind == "Prose" { prose(p.blocks) }
  else if kind == "Formula" { formula(p) }
  else if kind == "Pitfall" { keep(pitfall(p)) }
  else if kind == "Example" { keep(example(p)) }
  else if kind == "Notes" { notes(p) }
  else if kind == "Code" { code(p, marks) }
  else if kind == "Table" { grid-of(p, marks) }
  else if kind == "Sequence" { sequence(p, marks) }
  else if kind == "Blocks" { blocks(p, marks) }
  else if kind in ("Diagram", "Drawing", "Chart", "Photo") { picture(p) }
  else if kind == "Text" {
    let size = p.at("size", default: "body")
    let tone = p.at("tone", default: none)
    // As tall as on the screen, or what stands below it moves up against it.
    let points = (title: 14pt, body: 10pt, small: 7.5pt).at(size)
    let tall = (title: 24, body: 24, small: 20).at(size) * px
    set par(leading: 0pt)
    text(
      size: points,
      top-edge: tall / 2 + points * .36,
      bottom-edge: points * .36 - tall / 2,
      weight: if size == "title" { 600 } else { 400 },
      fill: if tone == "action" or tone == "selected" { ink.action } else if tone == "muted" or (size == "small" and tone == none) { ink.soft } else { ink.title },
      p.text,
    )
  } else if kind == "Part" {
    let id = p.part
    let lit = p.at("lit", default: false)
    block(
      width: length(p, "width"), height: length(p, "height"), radius: 7pt, inset: if p.at("width", default: none) == none { 6pt } else { 0pt },
      fill: if lit { ink.lit } else { white },
      stroke: if lit { 1.8pt + ink.action } else if id in marks.among { (paint: ink.edge, thickness: .8pt, dash: "dashed") } else { .8pt + ink.edge },
      align(center + horizon, if id in marks.covered { none } else { stack(spacing: 4pt, ..node.children.map(c => draw(c, marks))) }),
    )
  } else if kind == "Box" {
    let loose = node.children.filter(placed)
    let flow = node.children.filter(n => not placed(n))
    let space = p.at("gap", default: 0) * px
    let across = p.at("align", default: "stretch")
    let along = p.at("justify", default: "start")
    let row = p.at("direction", default: "column") == "row"
    let inside = if flow.len() == 0 { none } else if row and p.at("wrap", default: false) {
      set par(leading: space)
      flow.map(n => box(draw(n, marks))).join(h(space))
    } else if row {
      let grows(n) = n.type == "Box" and n.props.at("grow", default: false)
      grid(
        columns: flow.map(n => if grows(n) { 1fr } else { auto }),
        column-gutter: if along == "between" { 1fr } else { space },
        align: if across == "center" { horizon } else if across == "end" { bottom } else { top },
        ..flow.map(n => draw(n, marks)),
      )
    } else {
      stack(spacing: space, ..flow.map(n => align(sides.at(across), draw(n, marks))))
    }
    if row and along in ("center", "end") { inside = align(sides.at(along), inside) }
    if not row and p.at("height", default: none) != none and along in ("center", "end") { inside = align(if along == "center" { horizon } else { bottom }, inside) }
    let wide = if p.at("grow", default: false) { 100% } else { length(p, "width") }
    let it = block(width: wide, height: length(p, "height"), ..shape(p), {
      for n in loose { place(top + left, dx: n.props.at("left", default: 0) * px, dy: n.props.at("top", default: 0) * px, draw(n, marks)) }
      inside
    })
    if p.at("rotate", default: 0) != 0 { it = rotate(p.rotate * 1deg, it) }
    if p.at("center", default: false) { align(center, it) } else { it }
  }
}
#let none-marked = (among: (), covered: ())

#let steps(all) = if all.len() > 0 {
  set text(9pt)
  enum(spacing: .75em, numbering: n => digits(text(ink.soft, weight: 500, str(n) + ".")), ..all)
}
#let board(p) = {
  // As many beside each other as stay readable.
  let some = p.figures.map(f => f.children).flatten()
  let least = if some.any(n => n.type == "Table") { 230pt } else if some.any(n => n.type == "Code" or (n.type == "Sequence" and n.props.items.len() > 6)) { 220pt } else { 135pt }
  let figure(f) = {
    let head = (if "step" in f { say("第 " + str(f.step) + " 步", "Step " + str(f.step)) }, if f.caption != "" { f.caption }).filter(x => x != none).join("　")
    if head != none { block(below: 7pt, text(9pt, weight: 600, fill: ink.title, head)) }
    stack(spacing: 9pt, ..f.children.map(n => draw(n, none-marked)))
    if f.steps.len() > 0 { block(above: 9pt, steps(f.steps)) }
  }
  keep(block(width: 100%, stroke: .8pt + ink.line, radius: 9pt, inset: 12pt, {
    if p.at("label", default: none) != none { block(below: 10pt, text(weight: 600, fill: ink.title, p.label)) }
    layout(size => {
      let n = calc.max(1, calc.min(p.figures.len(), int(calc.floor((size.width + 14pt) / (least + 14pt)))))
      if n == 1 and p.figures.len() == 1 { figure(p.figures.first()) }
      else { grid(columns: (1fr,) * n, gutter: 14pt, ..p.figures.map(f => block(breakable: false, width: 100%, figure(f)))) }
    })
    if p.steps.len() > 0 { block(above: 11pt, steps(p.steps)) }
  }))
}

#let asks = (
  mark: say("把符合的都圈出来", "Circle all that apply"),
  pick: say("圈出一处", "Circle one"),
  fill: say("填在方框里", "Fill in the boxes"),
  reveal: say("先想好，再翻到最后看答案", "Think first, then turn to the answer"),
  write: say("写在空白处，再和最后的参考对照", "Write in the space, then compare with the sample answer"),
  order: say("在前面填上序号", "Number them in order"),
  sort: say("写进下面的框里", "Write each into a box below"),
  match: say("把对应的连起来", "Draw lines between matching items"),
  connect: say("从左往右画箭头，有的可能没有", "Draw arrows from left to right, some may have none"),
  assemble: say("按顺序写在横线上", "Write them in order on the line"),
  walk: say("一步一步填，全部填完再看答案", "Fill in every step, then look at the answer"),
)
#let numbered(n) = say("第 " + str(n) + " 题", "Question " + str(n))
#let slip(body) = box(stroke: .8pt + ink.edge, radius: 5pt, inset: (x: 7pt, y: 5pt), body)
#let puzzle(p) = if p.use == "order" {
  stack(spacing: 7pt, ..p.pieces.map(x => grid(columns: (22pt, 1fr), column-gutter: 8pt, align: horizon, rect(width: 22pt, height: 18pt, radius: 4pt, stroke: .8pt + ink.edge), x)))
} else if p.use == "sort" {
  stack(spacing: 10pt,
    par(leading: 11pt, p.pieces.map(slip).join(h(6pt))),
    grid(columns: (1fr,) * p.places.len(), column-gutter: 8pt, ..p.places.map(x => rect(width: 100%, height: if p.one { 44pt } else { 74pt }, radius: 7pt, stroke: .8pt + ink.line, inset: 7pt, text(9pt, fill: ink.soft, x)))))
} else if p.use == "assemble" {
  stack(spacing: 14pt, par(leading: 11pt, p.pieces.map(slip).join(h(6pt))), grid(columns: (auto, 1fr), column-gutter: 8pt, align: bottom, p.lead, line(length: 100%, stroke: .8pt + ink.edge)))
} else {
  let side(all, head, dot) = stack(spacing: 8pt, text(9pt, fill: ink.soft, head), ..all.map(x => rect(width: 100%, radius: 5pt, stroke: .8pt + ink.edge, inset: (x: 8pt, y: 7pt), { x; place(dot + horizon, dx: if dot == left { -11pt } else { 11pt }, circle(radius: 2.5pt, fill: white, stroke: .8pt + ink.edge)) })))
  grid(columns: (3fr, 2fr, 4fr), side(p.pieces, p.heads.at(0), right), [], side(p.places, p.heads.at(1), left))
}
#let question(lesson, node) = {
  let p = node.props
  let marks = if p.use == "reveal" { (among: (), covered: p.among) } else { (among: p.among, covered: ()) }
  keep(block(width: 100%, stroke: .8pt + ink.edge, radius: 9pt, inset: 12pt, {
    block(below: 10pt, grid(
      columns: (auto, 1fr),
      column-gutter: 8pt,
      text(weight: 600, fill: ink.action, numbered(p.n)),
      text(weight: 600, fill: ink.title, p.label),
    ))
    if node.children.len() > 0 { stack(spacing: 9pt, ..node.children.map(n => draw(n, marks))) }
    if "pieces" in p { puzzle(p) }
    let options = p.at("options", default: ())
    if options.len() > 0 { block(above: 9pt, stack(spacing: 8pt, ..options.map(o => grid(columns: (auto, 1fr), column-gutter: 7pt, box(baseline: 1pt, circle(radius: 4pt, stroke: .8pt + ink.edge)), o)))) }
    if p.use == "write" { v(64pt) }
    block(above: 10pt, small({
      if options.len() > 0 { say("圈出一项", "Circle one option") } else { asks.at(p.use) }
      // Lines in a picture have no box around them.
      if marks.among.len() > 0 and not node.children.any(n => n.type in ("Drawing", "Diagram", "Chart")) { say("，只在有框的几处里选", ", only among the framed places") }
      h(1fr)
      let at = label("answer-" + lesson.id + "-" + str(p.n))
      link(at, context { let page = str(counter(page).at(at).first()); say("答案见第 " + page + " 页", "Answer on page " + page) })
    }))
  }))
}

#let nodes(lesson, all) = for node in all {
  if node.type == "Title" { }
  else if node.type == "Heading" { block(above: 2.1em, below: 1.15em, sticky: true, text(if node.props.level == 2 { 12.5pt } else { 11pt }, weight: 600, fill: ink.title, node.props.text)) }
  else if node.type == "Board" { board(node.props) }
  else if node.type == "Question" { question(lesson, node) }
  else { draw(node, none-marked) }
}
#let answers = say("答案", "Answers")
#let asked(all) = all.filter(n => n.type == "Question").map(q => (q,) + asked(q.props.after)).flatten()

#if not data.cut {
  v(10mm)
  text(24pt, weight: 700, fill: ink.title, data.book.title)
  parbreak()
  text(ink.soft, (data.book.authors.join(say("、", ", ")), say("版本 ", "Version ") + data.book.version, data.book.at("license", default: none)).filter(x => x != none).join("　"))
  v(8mm)
  let entry(at, body) = link(at, block(above: 9pt, below: 9pt, width: 100%, { body; h(6pt); box(width: 1fr, repeat(text(ink.line)[.], gap: 3pt)); h(6pt); context digits(str(counter(page).at(at).first())) }))
  for (i, c) in data.chapters.enumerate() {
    block(above: 18pt, below: 9pt, text(11pt, weight: 600, fill: ink.title, say([第 #(i + 1) 章　#c.title], [Chapter #(i + 1): #c.title])))
    for l in c.lessons { entry(label("lesson-" + l.id), [#box(width: 24pt, digits(text(ink.soft, l.number)))#l.title]) }
  }
  if lessons.any(l => asked(l.nodes).len() > 0) { v(6pt); entry(<answers>, answers) }
}

#for (i, l) in lessons.enumerate() {
  // A chapter starts a page. Its lessons follow each other while there is room.
  let first = data.chapters.any(c => c.lessons.first().id == l.id)
  if first and not data.cut { pagebreak() } else if not first { v(34pt, weak: true) }
  [#block(above: 0pt, below: 1.6em, sticky: true, {
    [#metadata(l.number + "　" + l.title)<lesson>]
    show heading: set text(19pt, weight: 700, fill: ink.title)
    show heading: set block(above: 0pt, below: 0pt)
    grid(columns: 1, row-gutter: 8pt, text(10pt, weight: 600, fill: ink.action, l.number), heading(level: 1, l.title))
  })#label("lesson-" + l.id)]
  nodes(l, l.nodes)
}

#let answered = lessons.filter(l => asked(l.nodes).len() > 0)
#if answered.len() > 0 {
  pagebreak()
  [#metadata(answers)<lesson>]
  [#block(below: 1.2em, { show heading: set text(19pt, weight: 700, fill: ink.title); heading(level: 1, answers) })<answers>]
  for l in answered {
    if not data.cut { block(above: 2em, below: 1em, sticky: true, text(12pt, weight: 600, fill: ink.title)[#l.number　#l.title]) }
    for q in asked(l.nodes) {
      let p = q.props
      [#block(above: 1.5em, below: .9em, sticky: true, grid(
        columns: (auto, 1fr), column-gutter: 8pt,
        text(weight: 600, fill: ink.action, numbered(p.n)),
        text(weight: 600, fill: ink.title, p.answers.join(say("；", "; "))),
      ))#label("answer-" + l.id + "-" + str(p.n))]
      if p.right != "" { par(p.right) }
      for n in p.notes { par[#text(ink.soft, (if p.use == "fill" { say("填了 ", "Wrote ") } else { say("选了", "Chose ") }) + n.part + say("：", ": "))#n.text] }
      nodes(l, p.after)
    }
  }
}
