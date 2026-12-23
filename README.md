# ZN Viewer: free microscopy image viewer and fluorescence analysis (ND2, CZI, LIF, TIFF)

**Open raw microscope files, measure fluorescence and ΔF/F0 over time, and view confocal stacks in 3D, without writing code.** For neuroscience, cell biology and molecular biology. Free, open source, no Python, MATLAB or Fiji needed. Your original files are never changed.

![Regions and their ΔF/F0 traces in a computed example movie](docs/images/calcium.png)

![Touching objects separated in a computed example Z stack](docs/images/3d.png)

*Both pictures show the computed files in [`examples/`](examples), not experimental data.*

## Why I made this

Calcium imaging, electrical recordings, tissue staining: every paper seems to process, name and report this kind of data in its own way, and there is little common standard. I think this is also what holds back AI in biology. What is missing is real, standardized data, and checkers that can tell whether a result is right.

ZN Viewer is a small step in that direction for microscope images. It reads the original file, uses the same written-down calculations every time, saves every setting beside the result, and has had its main measurements checked against independent code. It is far from a finished answer, and it does not handle electrical recordings. I am sharing it as much for the idea as for the tool, and I hope it prompts others to build something better.

## Who it is for

ZN Viewer works on fluorescence images, whatever the organism or tissue. For example:

- **Calcium imaging** of neurons, sensory cells, tissue or cultured cells, with GCaMP or a calcium dye: ΔF/F0 traces, response size and latency for each stimulus.
- **Other fluorescent reporters over time:** the mean intensity of any region, or the ratio of two channels.
- **Confocal Z stacks:** 3D views, turning movies, and counting and measuring labeled objects.
- **Moving cells:** follow one cell through a time-lapse and measure it as it moves.
- **Just looking:** open an ND2, CZI or LIF file on a computer without the microscope maker's software, and save pictures and movies.

So far it has mostly been used on calcium imaging and confocal stacks of insect sensory organs. If you try it on something else, [tell us how it went](#feedback-is-very-welcome).

## What it does

- **Opens** Nikon `.nd2`, Zeiss `.czi`, Leica `.lif`, DeltaVision `.dv`/`.r3d`, TIFF, OME-TIFF, ImageJ and Bruker/Prairie View series.
- **Measures regions over time:** draw regions, get ΔF/F0 at once. Background, reference channel, bleaching trend and drift corrections are optional, and every step is shown above the plot.
- **Uses the recorded stimulus:** reads the stimulus signal saved in ND2, CZI and Bruker recordings, can take F0 before each stimulus, and tabulates peak, latency and area for every region and stimulus.
- **Shows Z stacks in 3D:** maximum or volume view, cutting, object finding with optional splitting, and hiding of autofluorescent material by its color ratio.
- **Follows single moving cells** and saves movies.
- **Exports** CSV tables, one recording or a whole folder, each with a text record of every setting used.

### When another tool is the better choice

- Thousands of cells in two-photon or miniscope movies, found automatically: [Suite2p](https://github.com/MouseLand/suite2p) or [CaImAn](https://github.com/flatironinstitute/CaImAn).
- Macros, plugins and general image processing: [Fiji](https://fiji.sc). Python workflows: [napari](https://napari.org).
- Demanding 3D rendering: [FluoRender](https://github.com/SCIInstitute/fluorender).

The calculations are standard methods. They are written out with references in [Methods and References](ZN_Viewer_2.3_Methods_and_References.txt).

## Install

Download the file for your computer from the [latest release](https://github.com/shenxicao/zn-viewer/releases/latest):

| Computer | File |
|---|---|
| Mac with Apple silicon (M1 or later) | `…-mac-arm64.dmg` |
| Mac with Intel processor | `…-mac-x64.dmg` |
| Windows 10/11 | `…-win-x64.exe`, or `…-win-x64.zip` to run without installing |
| Linux | `…-linux-x86_64.AppImage`, `…-linux-amd64.deb` or `…-linux-x64.tar.gz` |

The packages are not signed with a paid certificate, so the system warns you the first time. The [User Guide](docs/ZN_Viewer_2.3_User_Guide.md) says how to open them and explains the rest. To try the program without your own data, download the two `.tif` files in [`examples/`](examples).

To run from source instead, install [Node.js](https://nodejs.org), then:

```bash
git clone https://github.com/shenxicao/zn-viewer.git
cd zn-viewer
npm ci
npm start
```

**Tested so far:** only on Macs with Apple silicon. Windows, Linux and Intel Macs should work but have not been tried. Leica time-lapses and DeltaVision files from real microscopes are also little tested. If a file does not open or a number looks wrong, please [report it](https://github.com/shenxicao/zn-viewer/issues/new/choose).

## Checking the numbers

ROI means, frame times, ΔF/F0 and response tables have been compared with independent calculations in NumPy, Leica files with `readlif`, and the 3D distance map with SciPy. Please still check a few results of your own before you publish them.

## Feedback is very welcome

You do not need to know how to program to help:

- **Tell us what you think:** what worked, what was confusing, what your field needs. Use [Discussions](https://github.com/shenxicao/zn-viewer/discussions).
- **Report a problem or ask for a feature:** use [Issues](https://github.com/shenxicao/zn-viewer/issues/new/choose).
- **Try it on your system:** a note that it works (or not) on Windows, Linux, an Intel Mac or your microscope's files is a real help.
- **Improve the code:** see [CONTRIBUTING](CONTRIBUTING.md). You are also free to take any part of it for your own tool.

This is a hobby project, so answers may take a while.

## Acknowledgements

- **[Alexander (Alex) Paredez](https://biology.washington.edu/people/alexander-paredez)** made the foundation of version 1.0, using Claude Fable.
- **[Willem Laursen](https://biology.washington.edu/people/willem-laursen) and everyone in the [Laursen lab](https://sites.uw.edu/wlaursen/)** gave us real experiments to try it on, and advice.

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

[MIT](LICENSE): use it, change it and share it for any purpose, including commercial work. Just keep the license text with copies of the code.
