# Website of ZN Viewer

This branch holds the page at https://shenxicao.github.io/zn-viewer/. The program itself is on the [main branch](https://github.com/shenxicao/zn-viewer).

- `index.html` is the text, `style.css` the look, `demo.js` the small demo and the download button.
- A push to this branch updates the page after a minute or two.
- Download links use `releases/latest/download/NAME`, so they follow each release by themselves as long as the file names stay the same.
- With a release, check: which systems are tested, the numbers of samples and published images, download sizes, and the links to the User Guide, Methods and citation files (their names contain the version).
- `tools/` rebuilds the pictures and the two demos from the main branch: `python3 tools/build_assets.py MAIN_FOLDER THIS_FOLDER`, `python3 tools/demojs.py cells.json demo.js`, `python3 tools/build_cells.py MAIN_FOLDER THIS_FOLDER`.
- The counting demo runs the code of the add-on "Percentage of positive cells" without changes. `cells/` is only a link with its own preview picture; it opens the demo on the main page.
- The circles in the calcium demo are measured in the browser by `measure.js`, with the rules of the program. `movie/` holds the sample movie without loss, in 16 tiles that load only when a circle is moved; `python3 tools/build_movie.py MAIN_FOLDER THIS_FOLDER` rebuilds it.
- The 3D demo (`view3d.js`, `stack.bin`, loaded only when opened) runs the program's own functions, copied without changes, on a computed stack: `python3 tools/build_view3d.py MAIN_FOLDER THIS_FOLDER`. Rebuild it when the 3D view of the program changes. `3d/` is its link with a preview picture, made from `tools/share-3d.html`.
- The tracking demo (`track.js`, `track.bin`, loaded only when opened) runs the functions of `src/tracking.js`, copied without changes, on a computed movie: `python3 tools/build_track.py MAIN_FOLDER THIS_FOLDER`. `track/` is its link, with a preview picture made from `tools/share-track.html`.
- The gel demo (`gel.js`, `gel.tif`, loaded only when opened) runs ten modules of [GelFigure](https://github.com/BiosickQiuence/GelFigure) as contained in `gel/GelFigure.html` of the main branch, copied without changes, with its MIT license at the top of the file: `python3 tools/build_gel.py MAIN_FOLDER THIS_FOLDER`. `gel/` is its link, with a preview picture made from `tools/share-gel.html`.
- The section "Build your own workflows and panels" describes version 2.8.5 and shows a complete small add-on. Check both when the add-on format changes.
- The demos are cards in `#deck`, scrolled or swiped sideways. Only the card in view runs and loads its files. Every card has a link: `#calcium`, `#cells`, `#3d`, `#frap`, `#track`, `#gel`, `#verify`, `#own`. `img/poster-*.webp` are the pictures shown until a demo has loaded; `img/share-frap.png` and `img/share-verify.png` are photographs of the cards at 1200 x 630.
- The FRAP demo (`frap.js`, `frap.bin`) runs the code of the add-on "FRAP recovery" without changes on a computed movie with known half-times: `python3 tools/build_frap.py MAIN_FOLDER THIS_FOLDER`.
- The research integrity demo makes SHA-256 fingerprints of two tables in the browser, the same kind that Verify uses in the program.
- **Before every push run `python3 tools/stamp.py THIS_FOLDER`.** It puts a code of the content behind the names of scripts and data. Without it, a browser that visited in the last ten minutes can mix an old script with the new page, and new demos do not appear.
- The short recordings in `clips/` show the real program on computed images, and one published image (credited on the page). `tools/clips/data.py` makes the images, `scenes.cjs` drives the program and photographs it, `post.py NAME` makes the mp4 and the times of the steps. `clips.js` plays them only while in view. Record again when the program looks different.
- `node tools/serve.cjs THIS_FOLDER` serves the page at 127.0.0.1:8931 like GitHub does. Python's simple server cannot jump inside a video.

## Languages

`index.html` is the only page that is written by hand. `lang/zh.json` holds the Chinese text, sentence by sentence. `python3 tools/stamp.py .` makes `zh.html`, `demo.zh.js` and `clips.zh.js` from them; do not edit those three. It stops and names every sentence that has changed or has no translation yet. For another language, add `lang/CODE.json`; pictures, recordings and data are shared. `python3 tools/lang.py . --list` prints all sentences.

A language can have its own recordings in `clips/CODE/`, with the start times of the steps under `clips` in its file. Without them the English ones are used. To record them, set `ZN_LANG` (such as `zh-CN`) and `ZN_OUT` for `tools/clips/scenes.cjs` and `post.py`.
