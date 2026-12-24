# ZN Viewer: free microscopy image viewer and fluorescence analysis (ND2, CZI, LIF, TIFF)

**From raw microscopy files to reproducible measurements, without writing code.** Open the original file, measure fluorescence and ΔF/F0 over time, view confocal stacks in 3D, count cells, label a gel, and check later that raw data and results have not changed. Type what you want to do and ZN Viewer shows where it is, offers a small add-on, or helps your own AI write one. For neuroscience, cell biology and molecular biology. Free, open source, no Python, MATLAB or Fiji needed. Your original files are never changed.

![Regions and their ΔF/F0 traces in a computed example movie](docs/images/calcium.png)

**Jump to:** [What it does](#what-it-does) · [Recently added](#recently-added) · [Add-ons and your own AI](#ask-for-what-you-need) · [Install](#install) · [Feedback](#feedback-is-very-welcome)

*All pictures show the computed files in [`examples/`](examples), not experimental data.*

## Why I made this

Calcium imaging, electrical recordings, tissue staining: every paper seems to process, name and report this kind of data in its own way, and there is little common standard. I think this is also what holds back AI in biology. What is missing is real, standardized data, and checkers that can tell whether a result is right.

ZN Viewer is a small step in that direction for microscope images. It reads the original file, uses the same written-down calculations every time, saves every setting beside the result, and has had its main measurements checked against independent code. It is far from a finished answer, and it does not handle electrical recordings. I am sharing it as much for the idea as for the tool, and I hope it prompts others to build something better.

## Who it is for

ZN Viewer works on fluorescence images, whatever the organism or tissue. For example:

- **Calcium imaging** of neurons, sensory cells, tissue or cultured cells, with GCaMP or a calcium dye: ΔF/F0 traces, response size and latency for each stimulus.
- **Other fluorescent reporters over time:** the mean intensity of any region, or the ratio of two channels.
- **Confocal Z stacks:** 3D views, turning movies, and counting and measuring labeled objects.
- **Stained tissue and cells:** count by clicking, measure distances, or run an add-on for colocalization, spots or nuclear signal on a whole folder.
- **DNA and protein gels:** a labelled figure from the picture.
- **Moving cells:** follow one cell through a time-lapse and measure it as it moves.
- **Just looking:** open an ND2, CZI or LIF file on a computer without the microscope maker's software, and save pictures and movies.

So far it has mostly been used on calcium imaging and confocal stacks of insect sensory organs. If you try it on something else, [tell us how it went](#feedback-is-very-welcome).

## What it does

### Open the original file

Nikon `.nd2`, Zeiss `.czi`, Leica `.lif`, DeltaVision `.dv`/`.r3d`, TIFF, OME-TIFF, ImageJ and Bruker/Prairie View series, with their channels, scale, frame times and stimulus signals where the file holds them. *Why it matters: you do not have to export to TIFF first, which is where frame times and scale often get lost.*

- **Many images in one file:** choose among Leica series, Zeiss scenes and Nikon XY positions.
- **Large recordings:** a movie of many gigabytes can be measured without fitting into memory.
- **From ZEN:** regions drawn in ZEN and the events stored in a CZI file are read too.
- **Folders and windows:** browse a whole folder with a filter and the arrow keys, and place several windows side by side.

### Look, count and make pictures

- **Display:** channels, colors, brightness and contrast change the look only, never the numbers. Show up to four channels side by side, or project a stack as maximum or average.
- **Count cells by clicking:** number them in categories that you name, add circles, text and distances in µm. Marks are saved beside the image, and one table covers the whole folder. *The count can be checked later, cell by cell.*
- **Follow one moving cell:** it stays in the middle while the movie plays.
- **Save:** a picture with scale bar, an MP4 or AVI movie with time stamp, or a TIFF with the raw values for Fiji.

### Measure fluorescence over time

- **ΔF/F0 at once:** draw regions, or let ZN Viewer suggest some, and click **Measure**.
- **Every step is visible:** stimulus, background, reference channel, bleaching trend, F0 and responses stand in order above the plot. The corrections are optional; click a step to change it. *You and your readers can see what was done to a curve.*
- **F0 before each stimulus:** useful when one recording holds several stimuli. *A slow change of the baseline then does not add to the later responses.*
- **Reference channel:** divide by a channel that does not respond, such as tdTomato (ΔR/R0). *This reduces changes caused by movement and focus.*
- **Bleaching:** remove a slow trend, and inspect every fit before you accept it.
- **Two-channel ratio:** for ratiometric indicators.
- **Movement:** let the regions follow the drift of the tissue, or follow one moving cell.
- **Response map:** color every pixel by how strongly it changed. *You see where a response is before you draw a region.*
- **Live curve:** drag a region and its curve follows. Undo and redo work for every region.
- **Plots:** overlaid, stacked or as a heat map, in a large or separate window, saved as PNG or SVG.

### Come from ImageJ or Cellpose, and go back

**Import regions** and **Save regions** exchange regions with other programs. *You do not have to draw anything again, or choose one program for everything.*

- **ImageJ and Fiji:** `.roi` files, `RoiSet.zip`, and regions kept inside a TIFF. Saved sets open in the ROI Manager with their names and the same pixels.
- **Cellpose, StarDist, ilastik and others:** label images and masks as TIFF or PNG. Every cell becomes a region, with ΔF/F0 and stimulus responses like any other.
- **Out again:** a label image with a table of names, or a black and white mask, for your own scripts.
- **Finding your way:** Help has a table of common ImageJ commands and where to find them here, and **Find a function** understands names such as *roi manager* or *z project*.

*Not read: lines, points and text, Cellpose `_seg.npy` files (save the masks as PNG or TIFF), and 3D label images.*

### Compare responses

- **Stimuli** come from the signal saved in ND2, CZI and Bruker recordings, from a mark you draw on the plot, or from a CSV. Give them their real names.
- **Response matrix:** peak, lowest and mean change, time to peak, latency and area for every region and stimulus. You can move the window for a delayed stimulus and mark changes, up or down, beyond a threshold you choose.
- **Average trials:** repeated stimuli lined up at their onset, mean ± SEM.
- **Data check:** warns of saturated pixels, a short or drifting baseline, or an F0 close to the background. *It points out trouble before the numbers reach a figure. It only warns; you decide.*

### See confocal stacks in 3D

![Touching objects separated in a computed example Z stack](docs/images/3d.png)

- **Look:** maximum or volume view, cutting, views from the front, side and top, any background from black to white. Transmitted light can stand behind the fluorescence.
- **Hide autofluorescence:** material that glows in two channels at a fixed ratio, such as insect scales, can be hidden. *Tissue behind it becomes visible. The remaining values are not altered.*
- **Find and measure objects:** set a threshold, split touching objects, cut with a lasso. Save a table of volumes, positions and intensities, and a label stack.
- **Save** a picture or a turning movie.

### Turn a gel picture into a figure

![A computed gel picture with named lanes and marker sizes, in the Gel tab](docs/images/gel.png)

Straighten, crop, name the lanes, label the marker, and save PNG, TIFF, SVG or a PowerPoint slide. This happens in the same window as everything else: click the next gel in the file list to go on, and earlier work opens again. The functions come from [GelFigure](https://github.com/BiosickQiuence/GelFigure), which is built in. *It works offline, so an unpublished gel is not uploaded.*

### Do the same for a whole folder

Export the curves of every recording in a folder, or run an [add-on](#ask-for-what-you-need) on many still images with the same settings. A simple CSV adds columns for animal, group or treatment. *You get one table ready for statistics, and a list of what was skipped and why.*

### Support research integrity and a standard workflow

Questions about edited or invented data are hard to answer when only a spreadsheet is left. ZN Viewer keeps the way from the raw file to the table open to checking, as part of the normal export and without extra work.

![Verify names the one table that was changed after the export](docs/images/verify.png)

- **A record of settings** is saved beside every exported table: each step, value and version. *Someone else, or you in a year, can repeat the analysis.*
- **The same steps for everyone:** written-down calculations in a fixed order, one table layout, and the same settings for a whole folder. *Results from different people and days can be compared, and a lab can agree on one way of working.*
- **Fingerprints:** every export also gets the SHA-256 checksums of the raw file and of the results. **Verify** reads the files again later and names each one that is no longer the same, even if a single digit was edited.
- **All on your computer:** nothing is sent anywhere, and ordinary tools (`shasum`, `certutil`) give the same checksums. *You can hand over raw data, results and record together, and a colleague, reviewer or journal can check them.*

*It helps honest work to be shown as such, and accidental changes to be found. It shows changes since the export, but cannot prove that data are genuine: someone who changes a file can also make a new record. Note the record code in your lab notebook on the day of the export; a record made later has another code. Gel figures and scoring tables have no fingerprints yet.*

### Make it yours

Calcium, 3D, Tracking, Gel, your add-ons and tabs of your own sit in one row. Add or remove them, and choose which functions each one shows. *You see the few controls you use, and hidden ones are still found by typing.* There are dark and light themes, and you can change the size of the text.

## Recently added

| Version | New | What it is good for |
|---|---|---|
| 2.8.2 | Import and save regions: ImageJ/Fiji ROIs, label images, masks | Outline cells in Fiji, Cellpose or StarDist, get their ΔF/F0 and stimulus responses here, and take regions back |
| 2.8.1 | Gel figures inside the main window | Go from one gel to the next in the file list, without a separate window |
| 2.8 | Fingerprints and **Verify** | Supports research integrity: see whether raw data or results were changed after the export |
| 2.7 | Tabs, **Customize**, gel figures | Only the tools you use; labelled gels without uploading them |
| 2.6 | Write and share your own add-ons; spontaneous calcium events | Functions for your field; activity without a stimulus |
| 2.5 | Add-ons on a whole folder, sample tables; line profile, nuclear to cytoplasmic ratio | Same settings for every image, with animal and group in the table |
| 2.4 | **Find a function**, add-ons, marked stimuli, trial averages, **Data check** | Get what you need by typing it; notice weak data early |

All versions and downloads are on the [releases page](https://github.com/shenxicao/zn-viewer/releases).

## Ask for what you need

![Typing a task finds the function or add-on for it](docs/images/find.png)

Few people need every function, so the rest comes on demand. Click **Find a function** (Ctrl/⌘ K) and say what you want to do, for example *compare two channels*.

1. **It is built in:** ZN Viewer takes you to the control.
2. **There is an [add-on](addons):** one click gets it. Now available: two-channel colocalization (Pearson, Manders), nuclear to cytoplasmic ratio, line profile, spontaneous calcium events, region statistics for still images, and spot counting.
3. **It does not exist yet:** ZN Viewer writes a request that you can paste into any AI. The request describes your kind of image, without file names or pixels, and the [add-on format](addons/FORMAT.md). Paste the answer back and it becomes a button.

**One image or a whole folder:** every add-on for still images can run on many files with the same settings. You get one joined table, a list of every image with the reason if it was skipped, and, from a simple CSV, columns for animal, group or treatment.

**Make your own:** write or change an add-on inside ZN Viewer, test it on the open image and keep it as a plain file in a folder on your computer, much like ImageJ plugins (add-ons are written in JavaScript; ImageJ macros and plugins do not run here). Everything runs locally. Share it as a file, or offer it to everyone through a form on GitHub.

**How far was it checked?** Each add-on says whether its numbers were checked against independent code, tested on computed images, or not verified, and can bring tests that you run with one click.

An add-on is one readable file. It runs by itself, with no access to your files or the internet, and its version, checksum and settings are saved with every result. If yours could help others, please [share it](CONTRIBUTING.md#sharing-an-add-on).

### When another tool is the better choice

- Thousands of cells in two-photon or miniscope movies, found automatically: [Suite2p](https://github.com/MouseLand/suite2p) or [CaImAn](https://github.com/flatironinstitute/CaImAn).
- Macros, plugins and general image processing: [Fiji](https://fiji.sc); regions can go back and forth. Python workflows: [napari](https://napari.org).
- Demanding 3D rendering: [FluoRender](https://github.com/SCIInstitute/fluorender).

The calculations are standard methods. They are written out with references in [Methods and References](ZN_Viewer_2.8_Methods_and_References.txt).

## Install

Download the file for your computer from the [latest release](https://github.com/shenxicao/zn-viewer/releases/latest):

| Computer | File |
|---|---|
| Mac with Apple silicon (M1 or later) | `…-mac-arm64.dmg` |
| Mac with Intel processor | `…-mac-x64.dmg` |
| Windows 10/11 | `…-win-x64.exe`, or `…-win-x64.zip` to run without installing |
| Linux | `…-linux-x86_64.AppImage`, `…-linux-amd64.deb` or `…-linux-x64.tar.gz` |

The packages are not signed with a paid certificate, so the system warns you the first time. The [User Guide](docs/ZN_Viewer_2.8_User_Guide.md) says how to open them and explains the rest. To try the program without your own data, download the two `.tif` files in [`examples/`](examples).

To run from source instead, install [Node.js](https://nodejs.org), then:

```bash
git clone https://github.com/shenxicao/zn-viewer.git
cd zn-viewer
npm ci
npm start
```

**Tested so far:** only on Macs with Apple silicon. Windows, Linux and Intel Macs should work but have not been tried. Leica time-lapses and DeltaVision files from real microscopes are also little tested, and masks made by Cellpose or StarDist themselves have not been tried yet. If a file does not open or a number looks wrong, please [report it](https://github.com/shenxicao/zn-viewer/issues/new/choose).

## Checking the numbers

ROI means, frame times, ΔF/F0 and response tables have been compared with independent calculations in NumPy, Leica files with `readlif`, exchanged regions with ImageJ 1.54p (from Fiji), `roifile` and `tifffile`, the 3D distance map with SciPy, and the listed add-ons with NumPy, SciPy and scikit-image. Please still check a few results of your own before you publish them.

## Feedback is very welcome

You do not need to know how to program to help:

- **Tell us what you think:** what worked, what was confusing, what your field needs. Use [Discussions](https://github.com/shenxicao/zn-viewer/discussions).
- **Report a problem or ask for a feature:** use [Issues](https://github.com/shenxicao/zn-viewer/issues/new/choose).
- **Try it on your system:** a note that it works (or not) on Windows, Linux, an Intel Mac or your microscope's files is a real help.
- **Improve the code:** see [CONTRIBUTING](CONTRIBUTING.md). You are also free to take any part of it for your own tool.

This is a hobby project, so answers may take a while.

## Acknowledgements

- **[Prof. Alexander (Alex) Paredez](https://biology.washington.edu/people/alexander-paredez)** first spotted the problem and generously used Claude Fable 5.2 to build version 1.0, the foundation of this program.
- **[Prof. Willem Laursen](https://biology.washington.edu/people/willem-laursen)**, my advisor, gave me the opportunity to do the experiments and the data analysis. Prof. Laursen **and everyone in the [Laursen lab](https://sites.uw.edu/wlaursen/)** gave us real experiments to try it on, and advice.
- **Dr. Takuro Ohashi** introduced me to calcium imaging signal processing.
- **The University of Washington** gave me teaching resources in computational neuroscience and R, and room to try out AI.

Both laboratories are at the University of Washington. Most of the code was written with the help of Claude (Anthropic), directed and tested by people in these labs.

Gel figures are made with **[GelFigure](https://github.com/BiosickQiuence/GelFigure)** by BiosickQiuence, which builds on [poplarity's GelFigure](https://github.com/poplarity/GelFigure) (MIT License). It is included unchanged; if you use such a figure, please name GelFigure too.

ZN Viewer also includes [zstddec](https://github.com/donmccurdy/zstddec), [Zstandard](https://github.com/facebook/zstd) and [fzstd](https://github.com/101arrowz/fzstd), and runs on [Electron](https://www.electronjs.org). See [third-party licenses](THIRD_PARTY_LICENSES.md).

## Citing

This is not a published method. If it helped your work, cite the software with its version number; see [How to cite](docs/ZN_Viewer_2.8_Methods_Citation.md).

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
python3 tests/addon_check.py /tmp/addons && node tests/addon_test.js /tmp/addons/two.tif   # add-ons, stimuli, Find
node tests/addbatch_test.js /tmp/addons/two.tif   # an add-on on a folder, sample tables
node tests/addon_line_test.js /tmp/addons/nuclei.tif   # line profile, nuclear to cytoplasmic ratio
node tests/addon_events_test.js /tmp/addons/events.tif   # spontaneous calcium events
node tests/addedit_test.js /tmp/addons/two.tif   # writing and sharing your own add-ons
node tests/tabs_test.js /tmp/addons/two.tif && node tests/custom_test.js   # tabs and Customize
node tests/proof_test.js   # fingerprints and Verify
python3 tests/make_masks.py /tmp/masks && PY=python3 node tests/regions_test.js /tmp/masks   # ImageJ regions, masks, label images
node tests/gel_test.js GEL.tif   # the gel window; needs a picture of a gel with 8 lanes
```

The Python helpers need NumPy and tifffile; `addon_check.py` also needs SciPy and scikit-image, `make_masks.py` scikit-image and roifile. The other tests take your own recordings as arguments; see the first lines of each file.

## License

[MIT](LICENSE): use it, change it and share it for any purpose, including commercial work. Just keep the license text with copies of the code.
