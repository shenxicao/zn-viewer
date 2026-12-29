# ZN Viewer: open microscope files, measure them, make the figure

**A free desktop program for everyday microscopy in biology. No coding, no account. Your images stay on your computer and are never changed.**

![Three steps with a computed movie: outline the cells, click Measure, get the response of every cell to every stimulus](docs/images/response.png)

*From a calcium movie to the response of every cell to every stimulus. If your Nikon ND2 file holds the stimulus signal, ZN Viewer reads the times from the file.*

<p>
<a href="https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Apple-silicon.dmg"><img src="docs/images/get-mac.svg" alt="Download for Mac with Apple silicon (M1 or newer)" height="54"></a>
<a href="https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Windows.exe"><img src="docs/images/get-windows.svg" alt="Download for Windows 10 or 11" height="54"></a>
<a href="https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Intel.dmg"><img src="docs/images/get-mac-intel.svg" alt="Download for Mac with Intel processor" height="54"></a>
<a href="https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.AppImage"><img src="docs/images/get-linux.svg" alt="Download for Linux (AppImage)" height="54"></a>
</p>

The first time, your computer will warn you, because the program has no paid certificate. [What to click](#install) takes a minute. So far it is tested on Macs with Apple silicon, one Windows 11 computer and one Ubuntu machine; if you try another system, [please tell us](https://github.com/shenxicao/zn-viewer/discussions).

## Try it without any data of your own

Start ZN Viewer and click **Try a sample image**. The picture above is the first sample, *Calcium imaging*: it opens with its cells already outlined, so you see curves at once.

- **24 computed samples,** one for each kind of task, each with its known answer. You can see for yourself whether the program gets it right.
- **8 published images** with credit to their authors: counting nuclei, a protein moving into the nucleus, FRAP, a calcium sensor and more. ZN Viewer downloads one (up to 36 MB) when you ask for it.

![The list of published example images](docs/images/samples.png)

## What it saves you

| You have | Often | With ZN Viewer |
|---|---|---|
| An ND2, CZI or LIF file, and no microscope software on your laptop | Wait for the analysis computer, or export to TIFF first | Open the original file and look, measure, save a picture |
| A recording with several stimuli | Match frame numbers and stimulus times in a spreadsheet | One table: peak, latency and area for every cell and stimulus |
| Regions drawn in Fiji, or masks as TIFF or PNG | Draw them again | Import them, and take them back later |
| A gel picture | Crop and label it in PowerPoint | Lanes and marker labelled, saved as picture or slide |
| A folder of stained images | Repeat the same clicks for each one | The same settings for all, one table |
| Last year's result | Guess which settings were used | A record beside every table, and a check that nothing was changed |

**Jump to:** [Install](#install) · [What it does](#what-it-does) · [Recently added](#recently-added) · [Add-ons and your own AI](#ask-for-what-you-need) · [Share a method](#bring-a-method-to-the-bench) · [Why I made this](#why-i-made-this) · [Feedback](#feedback-is-very-welcome)

## Install

You do not need a GitHub account.

| | You need |
|---|---|
| Mac | macOS 11 (Big Sur) or newer, Apple silicon or Intel. *The Intel version has not been tried on a real Intel Mac yet.* |
| Windows | Windows 10 or 11, 64-bit |
| Linux | a 64-bit desktop system (x64 or ARM64) |

**Mac.** Not sure which one you have? Apple menu → **About This Mac**: *Chip: Apple M…* is Apple silicon, *Processor: Intel* is Intel.

1. Download it with the button above ([Apple silicon](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Apple-silicon.dmg), [Intel](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Intel.dmg)), open the file, and drag **ZN Viewer** onto **Applications**.
2. Open ZN Viewer from Applications. Your Mac stops it: click **Done**.
3. Open **System Settings → Privacy & Security**, scroll down to **Security**, click **Open Anyway** beside ZN Viewer, and enter your Mac password. If it asks once more, click **Open**. The button is there for about an hour after step 2.

**Windows 10 or 11.** Download the [installer](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Windows.exe) and run it. If Windows says that it protected your PC, click **More info**, then **Run anyway**. On a computer where you may not install programs, use the [version without installer](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Windows-no-install.zip): unzip it and start `ZN Viewer.exe`. The program you use for TIFF files stays as it is: right-click an image and choose **Open with** to open it in ZN Viewer.

**Linux.** [AppImage](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.AppImage) (make it executable, then run it), [.deb](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.deb) for Debian and Ubuntu, or [.tar.gz](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.tar.gz). For ARM64 computers: [.tar.gz](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux-ARM64.tar.gz).

*Why the warning?* Apple and Microsoft check programs whose makers pay for a certificate. This is a free hobby project without one. Its whole source code is on this page, and [checksums](https://github.com/shenxicao/zn-viewer/releases/latest/download/SHA256SUMS.txt) let you confirm that a download is complete. You do these steps once for each version. On a computer managed by your institute, ask its IT staff.

**Tested so far:** on Macs with Apple silicon, on one computer with Windows 11, the AppImage on one Ubuntu machine in the cloud, and a preview of the ARM64 package on a Steam Frame. A Linux desktop computer, the other Linux packages, microscope files such as ND2 on Linux, and Intel Macs have not been tried. Leica time-lapses and DeltaVision files from real microscopes are also little tested, and masks made by Cellpose or StarDist themselves have not been tried yet. If a file does not open or a number looks wrong, please [report it](https://github.com/shenxicao/zn-viewer/issues/new/choose).

The [User Guide](docs/ZN_Viewer_2.8_User_Guide.md) explains the rest. To run from source, see [For developers](#for-developers).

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

*All pictures show computed files, not experimental data, except the list of published examples.*

### Open the original file

Nikon `.nd2`, Zeiss `.czi`, Leica `.lif`, DeltaVision `.dv`/`.r3d`, TIFF, OME-TIFF, ImageJ and Bruker/Prairie View series, with their channels, scale, frame times and stimulus signals where the file holds them. *Why it matters: you do not have to export to TIFF first, which is where frame times and scale often get lost.*

- **One image in many files:** numbered single images (TIFF, PNG, JPEG) open as one movie.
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

![Regions and their ΔF/F0 traces in a computed example movie](docs/images/calcium.png)

- **Four short pages:** *Regions*, *Stimulus, F₀*, *Results* and *Display*, in the order of the work. **Measure** is always at the bottom.
- **ΔF/F0 at once:** draw regions, or let **Find cells** suggest some, and click **Measure**.
- **Every step is visible:** stimulus, background, reference channel, bleaching trend, F0 and responses stand in order above the plot. The corrections are optional; click a step to change it. *You and your readers can see what was done to a curve.*
- **F0 before each stimulus:** useful when one recording holds several stimuli. *A slow change of the baseline then does not add to the later responses.*
- **Reference channel:** divide by a channel that does not respond, such as tdTomato (ΔR/R0). *This reduces changes caused by movement and focus.*
- **Bleaching:** remove a slow trend, and inspect every fit before you accept it.
- **Two-channel ratio:** for ratiometric indicators.
- **Movement:** click **Correct drift**, and every region moves with the tissue; a curve shows the shift. Or follow one moving cell. *Values are still read from the original pixels.*
- **Response map:** color every pixel by how strongly it changed. *You see where a response is before you draw a region.*
- **Live curve:** drag a region and its curve follows. Undo and redo work for every region.
- **Plots:** overlaid, stacked or as a heat map, in a large or separate window, saved as PNG or SVG.
- **Find cells:** bright cells, cells with a dark center, or a correlation map for cells that are active without a stimulus. **Compare on this image** shows the searches side by side, and **Combine them** puts them together. Draw a few cells first and it looks for others like them. *It suggests regions; you check them.*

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
- **Response check:** applies your response rule to times without a stimulus as well, and shows both shares side by side. *You see how often the rule is met by chance or by spontaneous activity. If the recording is too short for this, it says so.*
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

Straighten, crop, name the lanes, label the marker, and save PNG, TIFF, SVG or a PowerPoint slide. This happens in the same window as everything else: click the next gel in the file list to go on, and earlier work opens again. The functions come from [GelFigure](https://github.com/BiosickQiuence/GelFigure), which is built in. *It works offline, so an unpublished gel is not uploaded.* The ladder is first guessed from the picture; ZN Viewer says so until you confirm it or choose your own.

**Measure bands** in the same tab gives the intensity of every band, from the stored pixel values and with the background taken away. You see each band on the gel and in the lane profile, and can change it by hand.

### Read electrode recordings

Open recordings from pCLAMP, HEKA, WinWCP, Spike2, AxoGraph, Igor, Intan, NWB, WAV or plain tables, without Python, MATLAB or the program of the amplifier. Channels, sweeps and repeats are stacked or laid on top of each other. Mark the stimuli by dragging, then choose **Spike analysis** (tip and other extracellular recordings: count, rate, raster) or **Receptor currents** (oocytes and cells: baseline, peak, dose-response with EC50). *Every spike and every peak that was counted is marked on the trace, so you can see whether it is right.*

![Four simulated tip recordings with a marked stimulus, in the Recordings tab](docs/images/recordings.png)

### Do the same for a whole folder

Export the curves of every recording in a folder, or run an [add-on](#ask-for-what-you-need) on many still images with the same settings. A simple CSV adds columns for animal, group or treatment. *You get one table ready for statistics, and a list of what was skipped and why.*

### Support research integrity and a standard workflow

Questions about edited or invented data are hard to answer when only a spreadsheet is left. ZN Viewer keeps the way from the raw file to the table open to checking, as part of the normal export and without extra work.

![Verify names the one table that was changed after the export](docs/images/verify.png)

- **A record of settings** is saved beside every exported table: each step, value and version. *Someone else, or you in a year, can repeat the analysis.*
- **The same steps for everyone:** written-down calculations in a fixed order, one table layout, and the same settings for a whole folder. *Results from different people and days can be compared, and a lab can agree on one way of working.*
- **Fingerprints:** every export also gets the SHA-256 checksums of the raw file and of the results. **Verify** reads the files again later and names each one that is no longer the same, even if a single digit was edited.
- **What made the result stays with it:** the code of the add-on that ran, and the regions and sample table of a folder run, are kept beside the results. Verify also says whether the originals were edited since, or whether you now have another version of the add-on. *An analysis can be repeated years later.*
- **All on your computer:** nothing is sent anywhere, and ordinary tools (`shasum`, `certutil`) give the same checksums. *You can hand over raw data, results and record together, and a colleague, reviewer or journal can check them.*

*One edited digit in a table or one altered byte in the raw file is enough, so quiet edits after the export are much easier to catch. Write the record code in your lab notebook on the day of the export, and a record that was replaced later shows up too.*

### Your private data are never uploaded

ZN Viewer opens, measures and saves everything on your own computer. **It never uploads your images, file names or results, so no AI or cloud company can get them through it.** It needs no account and works offline. The source code is public, so anyone can check this.

### See how every number is made

Every function, built in or added, has a **Source code** button. It shows how the method works, how it was checked, and the code that really runs, with comments that tie each formula to its lines. **Copy for my AI** hands all of this to your own AI, so that it can check the code for you. *You do not have to trust a black box, and a lab can agree on a method it has read.*

### Learn it as you go

The first time you use a task, a few **short tips** appear at the top of the settings panel. They cover nothing, and you can skip them. Every task and every add-on also has a **sample image** with a known answer. *You can learn a function, or check it, before you use it on your own data.*

### Make it yours

Calcium, 3D, Tracking, Gel, Recordings, your add-ons and tabs of your own sit in one row. Add or remove them, and choose which functions each one shows. *You see the few controls you use, and hidden ones are still found by typing.* There are dark and light themes, and you can change the size of the text.

### Use it in Chinese (中文界面)

Click **Language / 语言** on the start page or in the File menu and choose 简体中文. *Only the screen changes. Tables, processing records and plots stay in English, so people who work in different languages get the same files.* The separate plot window and the steps inside the Gel tab are still in English. A language is [one text file](lang), so corrections and other languages are welcome: see [CONTRIBUTING](CONTRIBUTING.md#translations).

## Recently added

### Version 2.8.8

| New | What it is good for |
|---|---|
| **Add-ons window**: search, filter by field, get and update add-ons, and add one from a link on GitHub | A new method is one click away, without waiting for a new version of ZN Viewer |
| **Offer your add-on to everyone**: checked in the program and again on GitHub, then on the list | Someone who develops a method can reach people at the bench directly |
| A page for every add-on, with its author, a link and how to cite it | Contributors get credit, also in the record saved with each result |
| Updates of the program and of add-ons in one place; a version that can change your numbers asks first | You stay up to date, and one study stays with one method |
| Add-ons can bring large files, such as trained models, and their own translations | Newer methods can run on your own computer; you see size and origin before the download |
| **With my AI**: a short guide for AIs, and a local connection (MCP) with which an AI tests its add-on in ZN Viewer | Describe what you need, and get code that has already been run. A result that fails its own test is marked, so a wrong tool does not pass unnoticed |
| **Correct drift** leaves out hot pixels of the camera | The movement of dim cells is found, where bright fixed pixels could hide it before |
| Li's threshold in *Count and measure objects* and *Nuclear to cytoplasmic ratio* | Dim cells are found without typing a value |
| **Results keep what made them**: the code of the add-on that ran, and the regions and sample table of a folder run, are saved with the results and checked by Verify | You or a reviewer can repeat an analysis later, also when the add-on was updated or a region was edited since |
| An add-on that is not from the list is tested with its own check before the first use | A tool that gives wrong numbers says so above its results |

### Earlier versions

Click a version to see what it added.

<details>
<summary>Version 2.8.7</summary>

| New | What it is good for |
|---|---|
| **Measure bands** in the Gel tab: finds the bands, takes away the background and compares lanes, with a loading control if you have one | Numbers from a gel or Western blot in the same place as the figure; saturated bands are pointed out |
| **Calcium** tab in four short pages, with Correct drift and Find cells as large buttons on the first | You see what to do next, without scrolling through every setting |
| Draw a few cells, and **Find cells** looks for others like them; a slider for fewer or more | The search fits your own sample without guessing settings |
| **Response check**: the same rule on times without a stimulus | You see how far a share of responding cells can be trusted |
| **Combine** the searches for bright cells, dark centers and active cells, each cell once | Fewer missed cells, and you choose what every search may add |
| Tables and records name where every region came from, and the response rule | Others can follow how cells were chosen and what counted as a response |
| **Check for updates** in the File menu: small fixes are fetched in seconds without a new installation, and you can go back to an older version | Get fixes quickly, and never be stuck with a version that does not suit you |
| Add-ons you wrote yourself are carried into every new version, tested at each release | Your own methods keep working, also when they were never put online |
| **Drift correction** rebuilt: more exact, no region needed first, with a curve of the shift and a steady view to check it | Recordings that moved can still be used, and you can see how well the correction fits |
| **Compare on this image**: bright cells, cells with dark centers and the correlation map, side by side on your own recording | You see which search fits your cells, instead of guessing a setting |
| **Open image sequence**: numbered single TIFF, PNG or JPEG files as one movie | Recordings from programs that save one file per frame open without Fiji |
| **Counting cells**: nuclei that touch are divided, a scale bar in the picture is ignored, dim nuclei are pointed out, and the right channels are suggested | Percentages are closer to a count by eye, and you see every cut in the picture |
| **Merge channel files**: channels saved as separate TIFF files become one multi-channel OME-TIFF, with checks that they belong together | The values stay exactly the same, and files from different fields are not merged by mistake |
| Automatic search: **correlation map**, cells with dark centers, closer spacing | Find active cells in recordings without a stimulus, in crowded tissue, and cells whose nucleus stays dark |

</details>

<details>
<summary>Version 2.8.6</summary>

| New | What it is good for |
|---|---|
| **Recordings** tab: electrode recordings, with spike analysis and receptor currents | Look at and measure electrophysiology in the same program as your images |
| Three add-ons for curves: speed of responses, regions active together, telling two stimuli apart | How fast a cell responds, which cells act together, and whether a response shows which stimulus was given |
| Three add-ons that use the graphics card: sharpen a Z stack (deconvolution), remove noise, subtract background. **New, please try them** | Clearer images from blurred, dim or hazy recordings, in seconds instead of minutes |
| Add-ons come with the program | Add them on a computer without internet |
| No guessed numbers: spot search asks for a missing pixel size, the cutoff for positive cells starts empty, and missing background and saturated pixels are pointed out | Typical beginner mistakes are seen before they reach a table |
| Fingerprints for gel figures and scoring tables | Verify checks these results too |

</details>

<details>
<summary>Version 2.8.5</summary>

| New | What it is good for |
|---|---|
| **Chinese interface** (中文界面), as a small language file | Work in Chinese while tables and records stay in English, so results can be shared and compared |

</details>

<details>
<summary>Version 2.8.4</summary>

| New | What it is good for |
|---|---|
| Windows corrections, found on a real Windows 11 computer: sample images, installer, file types | The samples and their answers work as on a Mac, and your TIFF files keep opening in the program you chose |
| MP4 movies keep their processing record in any folder | You can always look up how a movie was made |

</details>

<details>
<summary>Version 2.8.3</summary>

| New | What it is good for |
|---|---|
| **Try a sample image**, short tips, published example data | See each function work, and check its answer, without data of your own |
| Six add-ons: count and measure objects, percentage of positive cells, kymograph, FRAP recovery, Sholl analysis, fiber direction | Cell shape, staining, transport along a line, recovery after bleaching, branching, tissue alignment |
| **Source code** of every function | You, or your own AI, can read and check how a number is made |
| Simpler download and first start | One button for each system, and the steps written where you need them |

</details>

<details>
<summary>Version 2.8.2</summary>

| New | What it is good for |
|---|---|
| Import and save regions: ImageJ/Fiji ROIs, label images, masks | Outline cells in Fiji, Cellpose or StarDist, get their ΔF/F0 and stimulus responses here, and take regions back |

</details>

<details>
<summary>Version 2.8.1</summary>

| New | What it is good for |
|---|---|
| Gel figures inside the main window | Go from one gel to the next in the file list, without a separate window |

</details>

<details>
<summary>Version 2.8</summary>

| New | What it is good for |
|---|---|
| Fingerprints and **Verify** | Supports research integrity: see whether raw data or results were changed after the export |

</details>

<details>
<summary>Version 2.7</summary>

| New | What it is good for |
|---|---|
| Tabs, **Customize**, gel figures | Only the tools you use; labelled gels without uploading them |

</details>

<details>
<summary>Version 2.6</summary>

| New | What it is good for |
|---|---|
| Write and share your own add-ons; spontaneous calcium events | Functions for your field; activity without a stimulus |

</details>

<details>
<summary>Version 2.5</summary>

| New | What it is good for |
|---|---|
| Add-ons on a whole folder, sample tables; line profile, nuclear to cytoplasmic ratio | Same settings for every image, with animal and group in the table |

</details>

<details>
<summary>Version 2.4</summary>

| New | What it is good for |
|---|---|
| **Find a function**, add-ons, marked stimuli, trial averages, **Data check** | Get what you need by typing it; notice weak data early |

</details>

All versions and downloads are on the [releases page](https://github.com/shenxicao/zn-viewer/releases).

## Ask for what you need

![Typing a task finds the function or add-on for it](docs/images/find.png)

Few people need every function, so the rest comes on demand. Click **Find a function** (Ctrl/⌘ K) and say what you want to do, for example *compare two channels*.

1. **It is built in:** ZN Viewer takes you to the control.
2. **There is an [add-on](addons):** one click gets it. There are twenty on the list now, in the table below. You can also add one from any GitHub page; it is then marked as not reviewed.
3. **It does not exist yet:** ZN Viewer writes a request that you can paste into any AI. The request describes your kind of image, without file names or pixels, and the [add-on format](addons/FORMAT.md). Paste the answer back and it becomes a button.

![The Add-ons window, with a search for nuclei](docs/images/addons.png)

| Add-on | What it is good for |
|---|---|
| Count and measure objects | Number, size and shape of cells, nuclei or particles |
| Percentage of positive cells | How many nuclei carry a marker, such as EdU or an antibody stain |
| Nuclear to cytoplasmic ratio | A protein that moves in or out of the nucleus |
| Two-channel colocalization | Pearson and Manders values for two stains |
| Count spots | Puncta, vesicles, or nuclei as spots |
| Line profile | Intensity along a line, across a membrane or a band |
| Kymograph | Speed of something that moves along a line |
| FRAP recovery | Half-time and mobile fraction after bleaching |
| Spontaneous calcium events | Activity without a stimulus |
| Speed of responses | Rise time and half-decay time of every response |
| Regions active together | Which regions go up and down together, as a heat map |
| Tell two stimuli apart (ROC) | Whether one response shows which of two stimuli was given |
| Spike analysis | Spikes in tip and other electrode recordings: counts, rates, raster |
| Receptor currents and dose-response | Currents of each stimulus and the EC50 |
| Sholl analysis | How strongly a neuron or glial cell branches |
| Fiber direction and alignment | Order in collagen, actin or muscle |
| Sharpen a Z stack (deconvolution) | Less blur in confocal and widefield stacks |
| Remove noise (non-local means) | Less grain in dim images, with edges kept |
| Subtract background (rolling ball) | Haze and uneven light |
| Region statistics | A plain table of values for each region |

**The three that use the graphics card are new.** Sharpen, Remove noise and Subtract background show which hardware they use, and use the processor when there is no suitable card. They were developed on one computer (Windows 11, NVIDIA RTX 3060 Laptop) and tried briefly on a Mac with an M4 chip. AMD and Intel graphics, computers with two graphics cards, and Linux have not been tried. If you know deconvolution or denoising well, please [tell us what you find](https://github.com/shenxicao/zn-viewer/issues). *Use the results to look at images; measure brightness in the original.*

**One image or a whole folder:** every add-on for still images can run on many files with the same settings. You get one joined table, a list of every image with the reason if it was skipped, and, from a simple CSV, columns for animal, group or treatment.

**Make your own:** write or change an add-on inside ZN Viewer, test it on the open image and keep it as a plain file in a folder on your computer, much like ImageJ plugins (add-ons are written in JavaScript; ImageJ macros and plugins do not run here). Everything runs locally. Share it as a file, or offer it to everyone.

**How far was it checked?** Each add-on says whether its numbers were checked against independent code, tested on computed images, or not verified, and can bring tests that you run with one click.

An add-on is one readable file. It runs by itself, with no access to your files or the internet, and its version, checksum and settings are saved with every result. 

### With your own AI

- **Any AI chat:** *Copy request* puts together what the AI has to know. Paste its answer back.
- **An AI on your computer** (Claude Code, Cursor, Codex and others): *With my AI* in the Add-ons window shows how to connect it through MCP. It reads the [guide](addons/AI_GUIDE.md), tests its code in ZN Viewer on computed samples, sees the errors and corrects them. It gets none of your images.

### Bring a method to the bench

New methods often stay in a repository that few people in a wet lab can run. If you develop one, you can put it in front of them as an add-on: one file, a form on GitHub, an automatic check, then a person reads it. It appears in the program without a new release, with your name, your page and how to cite you. [How to share an add-on](CONTRIBUTING.md#sharing-an-add-on).

### When another tool is the better choice

- Thousands of cells in two-photon or miniscope movies, found automatically: [Suite2p](https://github.com/MouseLand/suite2p) or [CaImAn](https://github.com/flatironinstitute/CaImAn).
- Macros, plugins and general image processing: [Fiji](https://fiji.sc); regions can go back and forth. Python workflows: [napari](https://napari.org).
- Demanding 3D rendering: [FluoRender](https://github.com/SCIInstitute/fluorender).

The calculations are standard methods. They are written out with references in [Methods and References](ZN_Viewer_2.8_Methods_and_References.txt).

## Why I made this

Calcium imaging, electrical recordings, tissue staining: every paper seems to process, name and report this kind of data in its own way, and there is little common standard. I think this is also what holds back AI in biology. What is missing is real, standardized data, and checkers that can tell whether a result is right.

There is also a long way between the labs that develop new analysis methods and the wet labs that could use them. I would like to make that way shorter: a method should be something you click, try on your own image and can trust, without setting up a programming environment.

ZN Viewer is a small step in both directions for microscope images. It reads the original file, uses the same written-down calculations every time, saves every setting beside the result, and has had its main measurements checked against independent code. It is far from a finished answer. I am sharing it as much for the idea as for the tool, and I hope it prompts others to build something better.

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

This is not a published method. If it helped your work, cite the software with its version number: Cao S, Paredez A, Laursen W. *ZN Viewer: microscopy image viewer and fluorescence analysis.* https://doi.org/10.5281/zenodo.25735212 (this DOI stands for all versions; the page lists the one of each version, 2.8.8 is [10.5281/zenodo.25735213](https://doi.org/10.5281/zenodo.25735213)). The button **Cite this repository** on the right of this page gives it in other formats. See also [How to cite](docs/ZN_Viewer_2.8_Methods_Citation.md).

## For developers

Install [Node.js](https://nodejs.org), then:

```bash
git clone https://github.com/shenxicao/zn-viewer.git
cd zn-viewer
npm ci
npm start
```

Edit `src/`, never `viewer.html`: `npm start` rebuilds it. Tests:

```bash
npm test                                   # numerical routines
node tests/quick.js                        # the short set: half a minute, the same on Mac, Windows and Linux
node tests/view3d_test.js                  # 3D view
node tests/seg3d_test.js                   # 3D objects
node tests/count_test.js                   # counting cells in a color picture
node tests/merge_test.js                   # separate channel files into one
python3 tests/make_samples.py dev/fixtures --nd2-only   # computed ND2 files for the next two
node tests/exports_test.js                 # pictures and movies
node tests/space_test.js                   # workspaces
python3 tests/make_tiffs.py /tmp/tiffs && node tests/tiff_test.js /tmp/tiffs
python3 tests/make_track.py /tmp/track && node tests/track_test.js /tmp/track
python3 tests/make_motion.py /tmp/motion && node tests/motion_test.js /tmp/motion   # drift correction and finding cells
python3 tests/addon_check.py /tmp/addons && node tests/addon_test.js /tmp/addons/two.tif   # add-ons, stimuli, Find
node tests/addbatch_test.js /tmp/addons/two.tif   # an add-on on a folder, sample tables
node tests/addon_line_test.js /tmp/addons/nuclei.tif   # line profile, nuclear to cytoplasmic ratio
node tests/addon_events_test.js /tmp/addons/events.tif   # spontaneous calcium events
node tests/addedit_test.js /tmp/addons/two.tif   # writing and sharing your own add-ons
node tests/tabs_test.js /tmp/addons/two.tif && node tests/custom_test.js   # tabs and Customize
node tests/proof_test.js   # fingerprints and Verify
node tests/addons_all.js      # every listed add-on on its sample; with an ID, only that one
node tests/shop_test.js && node tests/addon_issue_test.js   # Add-ons window, links, MCP; the check on GitHub
node tests/samples_test.js && node tests/tips_test.js && node tests/source_test.js   # samples, tips, source code
node tests/published_test.js --live - -   # downloads the published examples (100 MB)
python3 tests/make_masks.py /tmp/masks && PY=python3 node tests/regions_test.js /tmp/masks   # ImageJ regions, masks, label images
node tests/bands_test.js          # band intensity, on computed gels with known amounts
node tests/gel_test.js GEL.tif   # the gel window; needs a picture of a gel with 8 lanes
```

The Python helpers need NumPy and tifffile; `addon_check.py` also needs SciPy and scikit-image, `make_masks.py` scikit-image and roifile. The other tests take your own recordings as arguments; see the first lines of each file.

## License

[MIT](LICENSE): use it, change it and share it for any purpose, including commercial work. Just keep the license text with copies of the code.
