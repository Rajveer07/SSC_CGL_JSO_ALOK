# SSC CGL JSO Intelligence

JSO Intelligence is a free, community-driven study website for SSC CGL Junior Statistical Officer aspirants. Use it to explore past-paper trends, review formulas, and plan statistics preparation.

[Open the live website](https://rajveer07.github.io/SSC_CGL_JSO_ALOK/)

## Available features

- Chapter and micro-topic intelligence, year-wise coverage, and Pareto analysis
- Formula Handbook, Pattern Bank, PYQ Explorer, and Study Roadmap
- Searchable, printable English study notes with chapter navigation and interactive statistical figures
- Data-quality disclosures and light and dark reading modes

The current snapshot indexes 600 references. Frequency and weightage calculations use 250 reviewed records. The dashboard identifies partial papers and the denominators behind each percentage.

## Study Notes status

All nine chapters are complete and reviewed. Each chapter has a complete English lesson, reviewed PYQ linkage, and independently written practice with expandable solutions. Chapter 6 combines Probability Theory, Random Variables and Mathematical Expectation, and Probability Distributions in one course chapter. The [Study Notes index](https://rajveer07.github.io/SSC_CGL_JSO_ALOK/#notes) lists every chapter and its PDF viewer page range. Viewer pages 123 and 190 remain unreadable; their contents were not inferred.

## Local preview

From the source checkout, with the existing private `data/` directory available:

```sh
python3 -B site/build.py
python3 -m http.server 8000 --directory site/dist
```

Open [Study Notes on localhost](http://localhost:8000/#notes). To preview the checked-in publication files from the public repository, run `python3 -m http.server 8000` from the public checkout root.

## Publish to the existing GitHub Pages site

Build and test in the source checkout, then refresh the publication folder.

```sh
python3 -B site/build.py --out github-pages
```

Copy the reviewed files from `github-pages/` into the root of your separate **Rajveer07/SSC_CGL_JSO_ALOK** public checkout. Include the `katex/` asset directory. Keep its `.nojekyll` and remove the retired `practice.mjs` from the public checkout. If a chapter was withdrawn, explicitly remove its old `notes-<id>.json` from the publication folder and the public checkout. Copy `README.md`, `CONTRIBUTING.md` and `.github/ISSUE_TEMPLATE/` to the public checkout separately. Keep the source PDF, private dataset, permission records and source Git history in the source checkout.

Review the public changes with `git status --short` and `git diff`, then stage and commit the reviewed files. Push to the public repository's `main` branch when ready. Keep **Settings → Pages → Deploy from a branch → main → /(root)** to preserve the existing URL.

## Contribute

Open an issue to [offer study material, report a mathematical or factual error, suggest a feature, or report a website bug](https://github.com/Rajveer07/SSC_CGL_JSO_ALOK/issues/new/choose). For a correction, include the chapter and page or PYQ reference, along with the proposed correction and supporting source. For study materials, include attribution and the license or written redistribution permission.

Developers can fork the public repository and open a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) for guidance.

## Support

The website is free and donations are completely voluntary. [Buy Me a Coffee support page](https://rajveer07.github.io/SSC_CGL_JSO_ALOK/#support). Donations are disabled until the maintainer provides a profile URL.

## Acknowledgements

Thanks to the aspirants and reviewers who contribute corrections, source references, and study suggestions. The site uses KaTeX for mathematical notation.
