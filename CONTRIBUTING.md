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

An add-on is the easiest way to contribute a method: one JavaScript file, described in [addons/FORMAT.md](addons/FORMAT.md). It does not matter whether you or an AI wrote it, as long as it has been checked. Your AI finds what it needs in [addons/AI_GUIDE.md](addons/AI_GUIDE.md).

There are two ways, and both can be used at any time, without waiting for a new version of the program.

**On your own page.** Put the file in a GitHub repository or gist of yours. Everybody can add it under **Add-ons > Add from a link**. It is shown as not reviewed.

**On the list in the program.**

1. In ZN Viewer open your add-on, then **Edit code > Share > Offer it to everyone**. It is checked first: reference, license, how you tested it, and a `check()` function that passes.
2. The form on GitHub opens; paste the code. It is checked again there, and the result appears below your post within minutes. Correct your post if something is missing; it is then checked again.
3. A maintainer reads the code and adds the label `approved`. The add-on is then on the list, marked "From the community", with your name.

A newer version goes the same way, with the same `id` and a higher `version`. Say in `changes` what is new. If some numbers differ from before, put the new version number in `numbersSince`: ZN Viewer then asks each user before the update.

**Credit.** `author` is shown with the add-on. Optional: `link` (your page), `about` (more about it, and others who helped) and `cite` (how to cite it). All of them are on the page of the add-on, and `cite` also goes into the record saved with every result.

**Your rights.** Share only code, and models or other files, that you may share. If a method or model comes from others, name them.

If a listed add-on turns out to be wrong, it is withdrawn: the version is named in `addons/withdrawn.json`, and those who have it are told in the program.

What we aim for: general use rather than one kind of experiment, simple and well-known methods with a reference, new steps optional and visible, and never a change to the user's original files.

## Translations

A language is one text file in [`lang`](lang), such as `lang/zh-CN.json`: the English text on the left, the translation on the right. No code is in it. To correct a wording, change the right side, or simply tell us in [Discussions](https://github.com/shenxicao/zn-viewer/discussions).

- `#` stands for a number and `{}` for a part that changes. Keep as many as the English text has. Where the order differs, number them all (`#2`, `{2}`).
- Keep tags such as `<b>`.
- A new language needs its own file, named after its [language code](https://en.wikipedia.org/wiki/IETF_language_tag). Texts you leave out stay English.
- Raise `rev` (a date), then run `node dev/sync.js`. It checks the file and updates `lang/catalog.json`.
