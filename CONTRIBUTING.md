# Helping with ZN Viewer

Comments from people who only use the program are as useful as code.

- **Questions, opinions, ideas:** [Discussions](https://github.com/shenxicao/zn-viewer/discussions).
- **Something is wrong or missing:** [Issues](https://github.com/shenxicao/zn-viewer/issues/new/choose).
- **Do not post unpublished or confidential data.** Issues are public. The file type, image size and microscope are often enough, and the files in `examples/` can often show the same problem.

## Changing the code

1. `npm ci`, then `npm start`.
2. Edit the files in `src/`. `viewer.html` is built from them by `node dev/sync.js`; never edit it by hand.
3. Run `npm test` and the tests in the README that fit your change. `node tests/inherit_test.js` must always pass: it opens what older versions left on a user's disk, and own add-ons must still be there and give the same numbers, also after a rewrite. Never change the files in `tests/inherit`.
4. Open a pull request that says what changed and how you checked it. Code written with an AI model is fine; please say so and test it.

## Sharing an add-on

An add-on is the easiest way to contribute a method: one JavaScript file, described in [addons/FORMAT.md](addons/FORMAT.md). It does not matter whether you or an AI wrote it, as long as it has been checked.

1. Check it against independent code or an image with a known answer, and say how under `"tested"` in its header. Set `"checked"` to match, and add a `check()` function (see [FORMAT](addons/FORMAT.md)).
2. Cite a published method under `"references"`, and make sure each reference exists.
3. Put the file in `addons/`, add its id to `addons/list.txt` and run `node dev/sync.js`, which updates `addons/catalog.json`.
4. Open a pull request. If that is unfamiliar, attach the file to an [issue](https://github.com/shenxicao/zn-viewer/issues/new/choose) instead.

Files outside `list.txt` are not offered in the program.

What we aim for: general use rather than one kind of experiment, simple and well-known methods with a reference, new steps optional and visible, and never a change to the user's original files.

## Translations

A language is one text file in [`lang`](lang), such as `lang/zh-CN.json`: the English text on the left, the translation on the right. No code is in it. To correct a wording, change the right side, or simply tell us in [Discussions](https://github.com/shenxicao/zn-viewer/discussions).

- `#` stands for a number and `{}` for a part that changes. Keep as many as the English text has. Where the order differs, number them all (`#2`, `{2}`).
- Keep tags such as `<b>`.
- A new language needs its own file, named after its [language code](https://en.wikipedia.org/wiki/IETF_language_tag). Texts you leave out stay English.
- Raise `rev` (a date), then run `node dev/sync.js`. It checks the file and updates `lang/catalog.json`.
