---
name: book-figure
description: Draw, import, generate and check the figures of this book. Use when the author asks for a diagram.
---
# Figures

```bash
npx --no-install book figure draw <name> --about "what it shows"
npx --no-install book figure import <file.mmd|file.svg>
npx --no-install book figures
npx --no-install book figures --check
```

The source is `figures/<name>.excalidraw`; never edit a generated SVG or PNG. Embed it in a chapter with `![what it shows](images/<name>.png)`.
