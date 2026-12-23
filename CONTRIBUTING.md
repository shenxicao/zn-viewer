# Helping with ZN Viewer

Comments from people who only use the program are as useful as code.

- **Questions, opinions, ideas:** [Discussions](https://github.com/shenxicao/zn-viewer/discussions).
- **Something is wrong or missing:** [Issues](https://github.com/shenxicao/zn-viewer/issues/new/choose).
- **Do not post unpublished or confidential data.** Issues are public. The file type, image size and microscope are often enough, and the files in `examples/` can often show the same problem.

## Changing the code

1. `npm ci`, then `npm start`.
2. Edit the files in `src/`. `viewer.html` is built from them by `node dev/sync.js`; never edit it by hand.
3. Run `npm test` and the tests in the README that fit your change.
4. Open a pull request that says what changed and how you checked it. Code written with an AI model is fine; please say so and test it.

What we aim for: general use rather than one kind of experiment, simple and well-known methods with a reference, new steps optional and visible, and never a change to the user's original files.
