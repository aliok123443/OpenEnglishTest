# Unit 9 Vocabulary Test

A static, paper-first vocabulary test generator delivered as one completely standalone file: `dist/index.html`. It opens directly without a server or internet connection because the CSS, JavaScript, PDF engine and PDF fonts are embedded.

The **Shuffle words** button randomizes all 41 questions, renumbers the new order from 1 to 41, and rebuilds the A–D answer positions before printing or PDF export.

The worksheet scale control changes the real print and PDF density from 75% to 115%. Every page is measured automatically in one and two-column layouts, then uses whichever fits more complete questions without clipping.

## GitHub Pages

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. The included workflow publishes the `dist` directory automatically after each push.

No build command is required. All website asset paths are relative, so project-site URLs such as `username.github.io/repository-name/` work correctly.

## Local check

Run `npm test` to verify the 41-word source, multiple-choice rules, pagination and shuffle numbering.
