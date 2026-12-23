# ZN Viewer

A desktop program for looking at microscope image files and measuring fluorescence in them. It opens the raw files directly, needs no Python or MATLAB, and never changes them.

ZN Viewer started as a hobby project for calcium imaging of insect sensory organs. It is meant for any fluorescence time-lapse or confocal Z stack.

![Regions and their ΔF/F0 traces in a computed example movie](docs/images/calcium.png)

![Touching objects separated in a computed example Z stack](docs/images/3d.png)

*Both pictures show the computed files in [`examples/`](examples), not experimental data.*

## What it does

- **Opens** Nikon `.nd2`, Zeiss `.czi`, Leica `.lif`, DeltaVision `.dv`/`.r3d`, TIFF, OME-TIFF, ImageJ and Bruker/Prairie View series.
- **Measures regions over time:** draw regions, get ΔF/F0 at once. Background, reference channel, bleaching trend and drift corrections are optional, and every step is shown above the plot.
- **Uses the recorded stimulus:** reads the stimulus signal saved in ND2, CZI and Bruker recordings, can take F0 before each stimulus, and tabulates peak, latency and area for every region and stimulus.
- **Shows Z stacks in 3D:** maximum or volume view, cutting, object finding with optional splitting, and hiding of autofluorescent material by its color ratio.
- **Follows single moving cells** and saves movies.
- **Exports** CSV tables, one recording or a whole folder, each with a text record of every setting used.

The calculations are standard methods. They are written out with references in [Methods and References](ZN_Viewer_2.3_Methods_and_References.txt).

## Install and run

There are no ready-made installers yet. With [Node.js](https://nodejs.org) installed:

```bash
git clone https://github.com/shenxicao/zn-viewer.git
cd zn-viewer
npm ci
npm start
```

Then open the `examples` folder, or one of your own files. The [User Guide](docs/ZN_Viewer_2.3_User_Guide.md) explains the rest; its installation table describes the packages that `dev/package_release.py` builds.

**Tested so far:** only on Macs with Apple silicon. Windows, Linux and Intel Macs should work but have not been tried. Leica time-lapses and DeltaVision files from real microscopes are also little tested. If a file does not open or a number looks wrong, please open an issue.

## Checking the numbers

ROI means, frame times, ΔF/F0 and response tables have been compared with independent calculations in NumPy, Leica files with `readlif`, and the 3D distance map with SciPy. Please still check a few results of your own before you publish them.

## Acknowledgements

- **Alex Paredez** made the foundation of version 1.0, using Claude Fable.
- **Willem Laursen and everyone in the Laursen lab** gave us real experiments to try it on, and advice.

Both laboratories are at the University of Washington. Most of the code was written with the help of Claude (Anthropic), directed and tested by people in these labs.

ZN Viewer includes [zstddec](https://github.com/donmccurdy/zstddec), [Zstandard](https://github.com/facebook/zstd) and [fzstd](https://github.com/101arrowz/fzstd), and runs on [Electron](https://www.electronjs.org). See [third-party licenses](THIRD_PARTY_LICENSES.md).

## Citing

This is not a published method. If it helped your work, cite the software with its version number; see [How to cite](docs/ZN_Viewer_2.3_Methods_Citation.md).

## For developers

Edit `src/`, never `viewer.html`: `npm start` rebuilds it. Tests:

```bash
npm test                                   # numerical routines
node tests/view3d_test.js                  # 3D view
node tests/seg3d_test.js                   # 3D objects
python3 tests/make_samples.py dev/fixtures --nd2-only   # computed ND2 files for the next two
node tests/exports_test.js                 # pictures and movies
node tests/space_test.js                   # workspaces
python3 tests/make_tiffs.py /tmp/tiffs && node tests/tiff_test.js /tmp/tiffs
python3 tests/make_track.py /tmp/track && node tests/track_test.js /tmp/track
```

The Python helpers need NumPy and tifffile. The other tests take your own recordings as arguments; see the first lines of each file.

## License

[BSD 3-Clause](LICENSE)
