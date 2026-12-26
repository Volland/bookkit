# A Leanpub book in a minute

From nothing to a book you can upload to Leanpub. The minute starts once the programs are installed.

## Install once

```bash
brew install pandoc typst        # macOS; you also need Node 22 or later
npm install -g @bookkit/cli
```

## Create and build

```bash
book new my-book --title "My Book" --shops leanpub
cd my-book
book build all
```

`book new` asks for your name the first time, then a few questions. Press Enter to keep each default, and type `yes` at the end.

You now have these files in `dist/`:

| File | For |
|---|---|
| `my-book-screen.pdf` | upload to Leanpub |
| `my-book.epub` | upload to Leanpub |
| `leanpub/manuscript/` | Leanpub's GitHub mode, see below |

The EPUB has a placeholder cover until you make one; see [covers](workflows.md#covers).

Write in `manuscript/01-introduction.md`, below the heading. Add a chapter with `book add queues --title "Queues"`, then run `book build all` again.

For your next book, one line without questions does it. The profile is your name in lower case with hyphens:

```bash
book new next-book --title "Next Book" --profile your-name --shops leanpub --yes
```

## Put it on Leanpub

BookKit never uploads anything; you do. **Upload** mode is free and takes the finished files:

1. Open [leanpub.com/authors/create/book](https://leanpub.com/authors/create/book), type the title and choose **Upload** as the way to write.
2. In **Versions**, upload the PDF and the EPUB.
3. In **Settings**, fill in the description and the cover image. Leanpub asks for a PNG or JPEG of 2100 × 3000 pixels.
4. In **Store**, set the prices.
5. In **Versions**, choose **Publish** when you are ready. Until then nobody can buy the book.

`book leanpub --facts` writes the table of contents, author text and a price plan for these pages to `leanpub/`. It leaves a TODO where a selling text is yours to write.

After a change, build again and upload the new files.

## Or let Leanpub build it from GitHub

This mode needs a paid Leanpub membership. Choose **GitHub** instead of Upload and let Leanpub create the repository. Accept its invitation, then clone the repository beside your book and copy the built manuscript into it:

```bash
git clone git@github.com:you/my-book.git ../my-book-leanpub

book build leanpub
rsync -a --delete dist/leanpub/manuscript/ ../my-book-leanpub/manuscript/
cd ../my-book-leanpub
git add -A && git commit -m "Update the book" && git push
```

Then click **Create Preview** in **Versions**.

- The copy replaces everything in that `manuscript` folder, Leanpub's sample chapters included.
- **Do not connect the repository of the book itself.** Its `manuscript/` holds your working notes for the graph. Only the copy in `dist/` is clean.

## Before you sell

`book status` and `book next` say what each chapter still needs. BookKit counts a book as ready for early access once three chapters are in beta. Then:

```bash
book advance --book      # to early access
book release leanpub     # checks, builds and records what you upload
```

More: [setup guide](guide.md), [reviews, covers and selling](workflows.md).

Leanpub's own steps, checked in December 2026: [Upload mode](https://leanpub.com/help/getting-started-using-leanpub-s-upload-writing-mode-to-self-publish-your-book/), [GitHub mode](https://leanpub.com/help/getting-started-using-leanpub-s-git-and-github-writing-mode-to-write-and-publish/).
