# Helping with ZN Viewer

Comments from people who only use the program are as useful as code.

- **Questions, opinions, ideas:** [Discussions](https://github.com/shenxicao/zn-viewer/discussions).
- **Something is wrong or missing:** [Issues](https://github.com/shenxicao/zn-viewer/issues/new/choose).
- **Do not post unpublished or confidential data.** Issues are public. The file type, image size and microscope are often enough, and the files in `examples/` can often show the same problem.

## Changing the code

1. `npm ci`, then `npm start`.
2. Edit the files in `src/`. `viewer.html` is built from them by `node dev/sync.js`; never edit it by hand.
3. A new or changed setting follows [the rules for controls](addons/AI_GUIDE.md#controls-no-form-full-of-numbers), in the program as in add-ons.
4. Run `npm test` and the tests in the README that fit your change. `node tests/inherit_test.js` must always pass: it opens what older versions left on a user's disk, and own add-ons must still be there and give the same numbers, also after a rewrite. Never change the files in `tests/inherit`.
5. Open a pull request that says what changed and how you checked it. Code written with an AI model is fine; please say so and test it.

## Sharing an add-on

An add-on is the easiest way to contribute a method: one JavaScript file, described in [addons/FORMAT.md](addons/FORMAT.md). It does not matter whether you or an AI wrote it, as long as it has been checked. Your AI finds what it needs in [addons/AI_GUIDE.md](addons/AI_GUIDE.md).

There are two ways, and both can be used at any time, without waiting for a new version of the program.

**On your own page.** Put the file in a GitHub repository or gist of yours. Everybody can add it under **Add-ons > Add from a link**. It is shown as not reviewed.

**On the list in the program.**

1. In ZN Viewer open the list of add-ons and click **Share…** beside yours. It is checked first: reference, license, how you tested it, and a `check()` function that passes.
2. The form on GitHub opens with the text filled in. If the code is long, paste it: it was copied. Submit it. It is checked again there, and the result appears below your post within minutes. Correct your post if something is missing; it is then checked again.
3. What passes is listed at once under **Community, not reviewed**, with your name and your GitHub account. To take it off, close your post.
4. When a maintainer has read the code and adds the label `approved`, it moves to the main list, marked "From the community".

These wait for a maintainer first: an add-on that fetches large files, a new version of one on the main list, and more than 10 add-ons of one person.

A newer version goes the same way, with the same `id` and a higher `version`. Say in `changes` what is new. If some numbers differ from before, put the new version number in `numbersSince`: ZN Viewer then asks each user before the update.

**Credit.** `author` is shown with the add-on. Optional: `link` (your page), `about` (more about it, and others who helped) and `cite` (how to cite it). All of them are on the page of the add-on, and `cite` also goes into the record saved with every result.

**What a reviewer looks at.** The first point is checked by the program as far as a program can; the rest needs a reader.

1. *The record is complete.* Saved results name every setting and every value the code chose by itself. Change each setting once and see that it is in the record. The automatic check also calculates everything again from the record and compares the numbers. Look for fixed numbers in the code that change the result: they belong into an input, `used` or `method`.
2. *The numbers are right.* The method is the one in the reference, and `check()` compares with answers worked out by hand.
3. *Nothing is left out in silence.* Skipped cells, frames or missing values are counted in `notes`.
4. *The controls* follow "Controls" in [addons/AI_GUIDE.md](addons/AI_GUIDE.md).

**For maintainers.** The unread list is on the branch `community` and is written only by the workflow `addon.yml`. Closing a post takes its add-on off; the author cannot bring it back then, but you can, by opening the post again. To stop the unread list altogether, set the repository variable `ADDONS_OPEN` to `off`.

**Your rights.** Share only code, and models or other files, that you may share. If a method or model comes from others, name them.

If a listed add-on turns out to be wrong, it is withdrawn: the version is named in `addons/withdrawn.json`, and those who have it are told in the program.

What we aim for: general use rather than one kind of experiment, simple and well-known methods with a reference, new steps optional and visible, and never a change to the user's original files.

## Translations

A language is one text file in [`lang`](lang), such as `lang/zh-CN.json`: the English text on the left, the translation on the right. No code is in it. To correct a wording, change the right side, or simply tell us in [Discussions](https://github.com/shenxicao/zn-viewer/discussions).

- `#` stands for a number and `{}` for a part that changes. Keep as many as the English text has. Where the order differs, number them all (`#2`, `{2}`).
- Keep tags such as `<b>`.
- A new language needs its own file, named after its [language code](https://en.wikipedia.org/wiki/IETF_language_tag). Texts you leave out stay English.
- Raise `rev` (a date), then run `node dev/sync.js`. It checks the file and updates `lang/catalog.json`.
