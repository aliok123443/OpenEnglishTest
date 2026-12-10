# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Teachers prepare printable vocabulary test sheets from words associated with selected textbook page ranges.
- Students practise the same vocabulary interactively in the Practice Centre on the website.
- An administrator imports vocabulary from one or more photographed textbook pages.

## Product Purpose

Turn photographed textbook vocabulary into a reusable trilingual word bank and let teachers generate appropriately sized worksheets from it. Success means that a teacher can select a known page range, choose a word count up to the available maximum, and immediately print or download a valid test sheet; students can practise those words without printing.

## Positioning

The product connects photo-based AI extraction, textbook page metadata, English–Russian–Kazakh vocabulary, printable worksheets, and browser-based student practice in one workflow.

## Operating Context

- Teachers select a predefined textbook page range such as pages 47–48.
- Teachers first select a book; page ranges and words are isolated per book.
- The word-count slider's maximum follows the number of matching words in the database.
- Worksheet scale is adjustable from 75% to 115%, and Compact spaces reduces vertical gaps to fit more complete questions per page.
- Test sheets support printable and downloadable output.
- Students open the Practice Centre from the upper-left navigation and test themselves directly on the website.
- An administrator opens a compact icon button in the upper-right, authenticates, uploads multiple page photos, reviews AI-extracted words and translations with their page numbers, then saves approved entries to the database.

## Capabilities and Constraints

- Deployment may move from GitHub Pages to Cloudflare Pages/Workers.
- Cloudflare D1 stores words and textbook page metadata.
- Administrators can select an existing book or add a new book before importing words; every saved range and word belongs to that book.
- Cloudflare R2 may temporarily hold uploaded images when needed by the import flow.
- Cloudflare Workers AI analyzes uploaded page images and proposes an English word, Russian translation, Kazakh translation, and source page number.
- The administrator password is never embedded in browser JavaScript. Authentication is performed server-side using a Cloudflare Secret and a secure session cookie.
- Existing multiple-choice, fill-in, shuffle, print, PDF, and adaptive A4 pagination behavior should be preserved where applicable.
- A worksheet may combine up to three stored page ranges from the same book; the third selector appears after the second range is chosen, and duplicate word records are removed automatically.
- Compact ABCD worksheets inspect the longest prompt and option before choosing two or three columns. Three columns are used only when the real text-length limits are safe.
- Scan-ready ABCD sheets include answer bubbles, four registration marks, perimeter measurement ticks, safe-zone guides, and one protected 96px `SCAN` QR. It stores the page answer key, the student-name crop rectangle, and a bit-packed layout: answer-column lane, first bubble height, and the short A–D intervals for every question.
- Authenticated administrators open one camera flow. On supported Chrome/Android devices, native Google-backed `BarcodeDetector` scans the live video continuously and advances as soon as the SCAN code is decoded; a validated manual capture and local jsQR remain as fallbacks. The teacher then captures the entire sheet and explicitly presses `Проверить оба`. The browser finds four corner squares, measures their scale, refines perspective against the perimeter ticks, recentres every expected bubble on its printed ring, and calculates locally normalized A–D fill percentages from multi-pixel occupancy and density. The highest sufficiently separated mark is selected; ties and weak marks remain blank. The student name is shown as a perspective-corrected image crop rather than OCR. Test photos and marked answers are not sent to Workers AI or stored in D1.
- Exact textbook/course taxonomy beyond page ranges remains an open product decision.

## Brand Commitments

The existing restrained, practical, print-oriented character is established. Every generated sheet uses nearly the full printable A4 width and carries the author's mark `aliok123443` as a page-spanning diagonal, lightly transparent watermark behind the content; no separate footer credit is used. Multiple-choice answers are stacked A–D beneath their own prompt so long words never drift into another question. In scan-ready mode, high-contrast machine marks lead while the watermark recedes enough not to interfere. Product UI copy may be localized; the final default interface language remains an open decision.

## Evidence on Hand

- Existing standalone worksheet generator and A4 pagination implementation in `src/`.
- Existing English–Russian–Kazakh Unit 9 vocabulary dataset in `src/vocabulary.js`.
- Existing unit and end-to-end tests in `tests/`.
- No real textbook photographs are present in the repository; production Cloudflare resources are configured through bindings and secrets.

## Product Principles

- Keep worksheet creation quick: page range first, then a bounded word count, then output.
- Keep student practice open and simple while protecting all administrative actions server-side.
- Treat AI extraction as a draft that an administrator reviews before database insertion.
- Preserve page provenance for every vocabulary entry.
- Keep printable output reliable and readable across supported word counts.

## Accessibility & Inclusion

Keyboard operation, visible focus, descriptive labels, adequate contrast, reduced-motion support, and usable touch targets are required across teacher, student, and administrator workflows.
