# Design system

<!-- impeccable:design-schema 1 -->

Vocabulary Studio uses a restrained educational-workbench visual language. The interface should feel like a precise companion to a printed worksheet: cool paper-blue surroundings, white A4 output, dark ink, and one clear blue action color.

## Foundations

- Background layers use the cool neutral paper scale in `src/tokens.css`.
- Text uses Hanken Grotesk/Noto Sans-compatible workhorse stacks; printed content stays plain and highly legible.
- Controls use compact 6–12px radii. Small icon controls may use 12px; sheets stay square.
- One-pixel rules group controls; the major workspace and sheet header use a two-pixel ink rule.
- Blue indicates selection and primary action. Green and red are reserved for correct and incorrect practice answers.

## Layout

The desktop generator is a sticky 300–370px control column beside a dominant A4 preview. At tablet widths it becomes a single column. Full-screen Practice and Admin panels replace the workspace while active so their tasks have clear focus without modal crowding.

## Components

- Header: Practice Centre at upper left, centered wordmark on desktop, compact 42px admin shield at upper right.
- Settings: book and page-range selects, bounded word-count range, two task-format choices, 75–115% worksheet scale, Compact spaces, shuffle, print, and PDF actions.
- Sheet: true A4 proportion, full-width adaptive two- or three-column question layout, restrained header, short student-name line, and one page-spanning diagonal low-opacity `aliok123443` watermark behind the content. Fill-in sheets may carry up to 40 compact prompts per page; compact multiple-choice sheets measure the longest real prompt and option before allowing three columns, while answers remain stacked A–D under their prompt. Never add a separate footer credit.
- Scan-ready sheet: four solid corner fiducials, quiet black perimeter ticks, circular answer bubbles, and one 96px bordered `SCAN` QR containing the answer key, student-name rectangle, and bit-packed page geometry. A red safe-zone overlay is visible on screen only. Printed content must stay inside the safe zone; the red overlay never prints.
- Admin grading: Import and Test Grading are peer tools selected by a compact tab row. One camera session guides two manual captures: close-up SCAN QR first, entire sheet second; the user explicitly starts evaluation with `Проверить оба`. A file-pair fallback remains for devices without camera permission. Native BarcodeDetector is preferred for QR, then local jsQR. Perspective is fitted from four square fiducials plus perimeter ticks, while the measured square size calibrates the multi-pixel bubble sampling radius. The result presents the name field as a restored image crop so handwriting is preserved without OCR. No grading photo leaves the device.
- Practice: one question at a time with immediate correct/incorrect feedback and a final score.
- Import: book selection and creation, page range, multi-image dropzone, AI status, editable review table, explicit save action.

## Interaction and accessibility

All controls have visible focus treatment and usable touch targets. Native form semantics and live status regions communicate asynchronous actions. Reduced-motion preferences are respected by the base stylesheet. Loading, disabled, empty, error, correct, and incorrect states are represented in text as well as color.
