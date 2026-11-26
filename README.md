# Unit 9 Vocabulary Test

A static, paper-first vocabulary test generator with one HTML entry point: `dist/index.html`.

The **Shuffle words** button randomizes all 41 questions, renumbers the new order from 1 to 41, and rebuilds the A–D answer positions before printing or PDF export.

## GitHub Pages

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. The included workflow publishes the `dist` directory automatically after each push.

No build command is required. All website asset paths are relative, so project-site URLs such as `username.github.io/repository-name/` work correctly.

## Local check

Run `npm test` to verify the 41-word source, multiple-choice rules, pagination and shuffle numbering.
