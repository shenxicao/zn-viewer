# Website of ZN Viewer

This branch holds the page at https://shenxicao.github.io/zn-viewer/. The program itself is on the [main branch](https://github.com/shenxicao/zn-viewer).

- `index.html` is the text, `style.css` the look, `demo.js` the small demo and the download button.
- A push to this branch updates the page after a minute or two.
- Download links use `releases/latest/download/NAME`, so they follow each release by themselves as long as the file names stay the same.
- With a release, check: which systems are tested, the numbers of samples and published images, download sizes, and the links to the User Guide, Methods and citation files (their names contain the version).
- `tools/` rebuilds the pictures and the demo curves from the main branch: `python3 tools/build_assets.py MAIN_FOLDER THIS_FOLDER`, then `python3 tools/demojs.py cells.json demo.js`.
