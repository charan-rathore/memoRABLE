# How it reads a document

`src/reader` turns plain text, Markdown or the text of a PDF into the things you would underline: numbers, decisions, tasks, dates, risks and open questions. It is ordinary code with no model and no network, so the same text always gives the same answer.

1. **`split.ts`** breaks the document into units a person would point at: headings, list items, "Name: value" lines, table rows and sentences. Every unit knows its line numbers, even when a PDF broke the sentence in two.
2. **`words.ts`** finds amounts, dates and people. "31%, up from 24%" is one number with its old value. "Bill to:" is a label, not a person.
3. **`read.ts`** decides what each unit is, using the sentence first and its heading second. It keeps the author's words. "She will reply by Thursday" goes to the last person named.
4. **Arithmetic.** If a document lists amounts and a total, it checks the sum and says how far off it is.

## How well it works

`tests/fixtures/reader` holds 17 everyday documents labelled by hand (125 things to find). They were written in three groups, and each group was scored once before any rule was changed to fit it.

| First try, on documents it had never seen | Found | Right when it says something |
| --- | --- | --- |
| The older reader, second group (8 documents) | 26% | 47% |
| This reader, second group | 83% | 90% |
| The older reader, third group (4 documents) | 24% | 50% |
| This reader, third group | 69% | 91% |

The misses were then fixed as general rules. The test suite now requires at least 95% found and 90% right on all three groups, so a change that makes it worse fails.

**What this does not show.** The documents were written for this test, in English, and by the same author as the rules. Expect lower numbers on your own files, and please open an issue with a sentence it got wrong.

It also runs 400 random documents to check three promises: it never breaks, it never points outside the document, and it never writes a word that is not on the lines it cites.

## Where it is used

The live reader on the home page and the document studio. The workbench (the full brief) still uses the older reader in `src/import/text`.
