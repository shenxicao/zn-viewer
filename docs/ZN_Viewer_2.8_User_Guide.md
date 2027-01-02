# ZN Viewer 2.8 — User Guide

ZN Viewer opens Zeiss ZEN (.czi), Nikon NIS-Elements (.nd2), Leica (.lif), DeltaVision (.dv/.r3d) and TIFF image stacks. It measures fluorescence in regions of interest (ROIs) over time, and links the measurements to the stimulus signals saved with the movie. It never changes the original image files.

## 1. Install

ZN Viewer needs macOS 11 or newer, Windows 10 or 11 (64-bit), or a 64-bit Linux desktop.

| System | File | How to install |
|---|---|---|
| macOS, Apple silicon (M1 and later) | [`ZN-Viewer-Mac-Apple-silicon.dmg`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Apple-silicon.dmg) | Open the .dmg and drag **ZN Viewer 2.8** onto **Applications**. The first time you open it, macOS stops it, because the program is not checked by Apple (that needs a paid account). Click **Done**, open **System Settings → Privacy & Security**, scroll down to **Security**, click **Open Anyway** and enter your Mac password; if it asks once more, click **Open**. The button stays for about an hour after you tried to open the program. You do this once for each version. |
| macOS, Intel | [`ZN-Viewer-Mac-Intel.dmg`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Mac-Intel.dmg) | Same as above. Not yet tried on a real Intel Mac. |
| Windows 10/11, 64-bit | [`ZN-Viewer-Windows.exe`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Windows.exe) (installer) or [`ZN-Viewer-Windows-no-install.zip`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Windows-no-install.zip) | Run the installer, or unzip and start `ZN Viewer.exe`. If Windows says that it protected your PC, click **More info**, then **Run anyway**. |
| Linux, 64-bit | [`ZN-Viewer-Linux.AppImage`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.AppImage), [`ZN-Viewer-Linux.deb`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.deb) or [`ZN-Viewer-Linux.tar.gz`](https://github.com/shenxicao/zn-viewer/releases/latest/download/ZN-Viewer-Linux.tar.gz) | AppImage: `chmod +x` the file, then run it. Debian/Ubuntu: `sudo apt install ./ZN-Viewer-Linux.deb`. tar.gz: unpack to a folder without a space in its path and run `zn-viewer`. If it does not start and names a sandbox or "zygote", run `sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox` in this folder once. |

Which Mac do you have? Open the Apple menu → **About This Mac**. *Chip: Apple M…* is Apple silicon, *Processor: Intel* is Intel. The links always give the newest version. Then click **Try a sample image** on the start page to see what the program does without a file of your own.

Large movies need memory. 16 GB RAM is enough for a 27 GB CZI (4512 × 4512 pixels, 2 channels, 652 frames) when you draw a search area first.

## Workspaces

The buttons at the top of the settings panel choose what is shown:

| Workspace | For | Shows |
|---|---|---|
| **Image** | Any picture | Brightness and color, crop, channels side by side, counting, distances, regions and export |
| **Calcium** | Time-lapse with stimuli | Regions, traces, responses, export, display |
| **3D** | Confocal Z stacks | 3D view, segmentation, projection, display |
| **Tracking** | Moving cells | Crop box and Follow cell, side-by-side panels, marks, display |

- A file opens in the workspace that fits it: Z stacks in 3D, time-lapses in Calcium, DeltaVision time-lapses in Tracking, and single images and DeltaVision Z stacks in Image. A time-lapse or stack with saved ROIs opens in Calcium; a saved cell track opens Tracking.
- If you choose another workspace, ZN Viewer remembers it for that file and uses it for similar files (same file type; stack, time-lapse or single image).
- **Image** is also the tab ZN Viewer goes back to when you take another tab away. Up to version 2.8.8 it was called **All** and listed every built-in section. If you had arranged that tab yourself, it stays the way you left it. Functions for time-lapses are in Calcium. **+** beside the tabs lists every tab, including each add-on, and its search (Ctrl+K, or Cmd+K on a Mac) leads to the right place.
- In 3D, **Slices** returns to single sections. That choice is remembered too, so later stacks then open as slices.
- Switching changes no ROI, measurement or setting. **Layout** on the toolbar adds, removes or reorders sections separately for each workspace.

## Make the settings panel yours (new in 2.7)

**The tabs.** Every task and every tool has a tab at the top of the settings panel: Calcium, 3D, Tracking, Gel, each add-on you use, and tabs of your own. Click **+ Functions** to open more, to get or write add-ons, to remove them, or to create a tab. **×** on a tab only takes it out of the row.

**Pages.** Below the tabs, one row of pages splits the settings of a tab, for example Display, Crop, Measure, Regions and Export in Image. A click changes the page, and each tab remembers its own.

**Customize**, the small icon at the end of that row, lists every section of the tab that is open. Untick what you do not use, move sections with ▲▼, and open a section with ▸ to choose single functions. Each tab keeps its own choice.

**Save as my own tab** adds a tab with your name for it, for example *Staining*, that starts with what is shown now. ZN Viewer remembers which tab you used for a kind of file and opens similar files in it.

Hiding a function changes no setting and no result. The steps that are applied to the curves (background, reference, trend, F₀) always stay visible above the plot. A crop box, a followed cell or a photobleaching correction that is in use brings its controls back. **Find a function** also finds hidden functions and shows them again.

## Figures from several images (new in 2.8.9)

The **Figure** tab puts several images into one figure: one row for each image, one column for each channel, and the merge in the last column. The idea comes from [FluoPanel](https://github.com/Boh04/FluoPanel) by [вoн](https://github.com/Boh04).

1. Click **Add images…**, or drop files on the window. **Add the open image** takes the image you see with its section, colors, brightness and gamma. The images need the same number of channels in the same order; a figure holds up to 24 images.
2. Name the rows and the channels. For a stack choose a section or a projection, for a time-lapse the time point, for a file with several images which one.
3. **Drag the box** in any panel to choose the area shown enlarged, for every image on its own. Drag its lower right corner to change its size, which is the same in all images.
4. Choose the width, the size of the text and the resolution, then save **PowerPoint**, **SVG** or **PNG**. In PowerPoint and SVG every panel, name, box and scale bar is an object of its own.

- **Brightness.** Every channel has one range for all images, so rows can be compared. If you untick **Same brightness in every image**, the figure and its record say that intensities cannot be compared.
- **Scale bars** need the size of a pixel. If a file holds none, open it and type the size under **File info**.
- **The record** beside the figure names every file, section, brightness and enlarged area. The image files are only read.
- **Going on later.** ZN Viewer keeps the last figure on this computer: **Continue the last figure**.

## Gel figures (new in 2.7)

The **Gel** tab turns a picture of a DNA or protein gel into a labelled figure: straighten, crop, name the lanes, label the marker, export PNG, TIFF, SVG or PowerPoint. The figure takes the place of the image, and the steps are in the settings panel. The functions come from [GelFigure](https://github.com/BiosickQiuence/GelFigure) 2.0.3 by poplarity, BiosickQiuence and contributors (MIT License).

If the open image is a single TIFF, PNG, JPG or BMP picture, it is used at once; the file itself is not changed. Click another picture in the file list to go on with the next gel. Your work is stored on this computer: open the same picture again, or use **Recent projects**, to continue. Other tabs show the image as usual.

- **Check the marker.** GelFigure starts with a common marker, not with yours. Choose your marker before you use the sizes.
- **Confirm the ladder.** The ladder is guessed from its bands, and the guess can be wrong, for example when a protein gel is read as DNA. Until you confirm it or choose your own, the Review list and the check before export say that the sizes are not reliable. For a protein gel, change the gel type first.
- **Nothing is uploaded.** The Gel tab has no internet access. GelFigure's optional AI service would send the gel to a company, so it is switched off here. It is available on the GelFigure website.
- **Keep the original image** and save a `.gelfig` project if you want to continue later. If you use the figure in a paper, name GelFigure as well as ZN Viewer.

### Measure bands (new in 2.8.7)

**Measure bands**, beside *Figure* and *Raw image* at the top of the Gel tab, gives the intensity of every band (densitometry). The bands are found for you and drawn on the gel, and the profile of the chosen lane stands beside it. The table below has the band volume, its part of the lane, and its value relative to a reference lane.

1. Check the lanes. A lane should lie on the middle of its bands and be a little narrower than they are. If the lanes of the figure do not fit the bands, a yellow note says so and offers the lanes found from the bands; one click takes them over, also in the figure, and undo brings the old ones back. If you have not typed any names yet, this is done when the view opens, and **Back to the … lanes of the figure** undoes it. The rim of the wells and the border of a gel are left out; check the first and last band all the same. **Change the lanes** goes to the raw image; **Lane width** is in the panel.
2. Check the bands. Drag an upper or lower edge, double-click to add a band, press Delete to remove one. **Same band in every lane** also measures the lanes where a band is weak or missing.
3. Choose the **Reference lane**, and the **Loading control** if there is one on the same picture.
4. **Save table (CSV)**. It has one line per band, with the pixel positions and the settings, so the measurement can be repeated. Its record is saved with it.

*How it is calculated.* The profile is the mean gray value of every pixel row over the lane width. The background is a straight line between the two edges of the band, as with the line tool of ImageJ, one straight line under all bands that touch, or a rolling ball. If an outer edge of touching bands lies on signal, the shared line goes through the lowest valleys instead, and the table says "Edge on signal": drag that edge to where the profile is flat, or add the missing band. Band volume = sum of profile minus background, times the lane width in pixels. A pixel row that two touching bands share counts half for each (up to 2.8.8 it was counted in both, which made touching bands up to about 2.5 % too high with the rolling ball or without background, and changed nothing with the straight line). Relative = volume divided by the volume of the same row in the reference lane; with a loading control, each volume is first divided by the control band of its own lane. The stored pixel values are used; contrast, gamma and inversion of the figure play no part.

- **Saturated bands** are orange and get no relative value, because their real intensity is unknown. Use a shorter exposure.
- **JPEG and 8-bit pictures** can be measured, but a warning is shown. Use the original TIFF of the imaging system.
- **Bands close together:** look at the valley between them. If it is still above the background, a straight line under each band ends in that valley and takes away part of both bands, so they read too low. In computed lanes the loss of the smaller band was 10 to 15 % when the valley had a tenth of its height, and more than half when it had two thirds. The program marks such bands and offers one line under the bands that touch, or the rolling ball, with the edges unchanged. Compare shares and order with both. The table names the height of the valley (`valley_to_neighbor_percent`, of the smaller peak).
- The rolling ball is not always closer to the truth: on a sloping or humped background the straight line is more exact.
- Very weak bands (near the noise) can be off by 20 % or more. Do not compare different gels or exposures directly, and check with a dilution series that the signal is linear.
- For dark bands on a light gel you can choose **Optical density** instead of the gray value. It is log10(largest possible value / gray value), not calibrated with a step tablet.

## Electrode recordings

The **Recordings** tab opens electrode recordings and shows them where the image is.

1. Click **Open…**, choose files in the list on the left, or drop them on the window. **Add…** puts further recordings below, such as repeats or other concentrations.
2. **Stacked** gives every trace its own row; **Overlaid** lays the sweeps of a channel on top of each other. Scroll to zoom in time, drag to move, Alt + scroll changes the height, double-click shows all.
3. **Mark a stimulus**, then drag over a trace. A mark counts for all recordings unless you tick **New marks only for the trace I drag on**. **From the file** takes the comments stored in the recording.
4. **Cells, groups, concentrations…** says what each recording is. Repeats of one cell get one name; the statistics count cells.
5. Choose an **Analysis**. It runs again after every change, and what it found is marked on the traces.

| Format | State |
| --- | --- |
| pCLAMP .abf (1 and 2), .atf | Values compared with pyABF on 83 public files |
| Spike2 .smr, WinWCP .wcp, AxoGraph .axgd/.axgx, Igor .ibw/.pxp, Intan .rhd, NWB .nwb | Values compared with Neo, igor2 or h5py on a few public files each |
| WAV, tables (.csv, .txt, .tsv) | Compared with files of known content |
| HEKA .dat | Read, but checked on one public file by its shape only. Compare one value with PatchMaster first |
| WinEDR .edr | Written from the description of the format, never tried on a real file |
| Spike2 .smrx, LabChart .adicht, Origin, MATLAB .mat, Intan .rhs | Not read. Export from the program as .smr, text or WAV |

Syntech AutoSpike files have no published description. If your version can export text or WAV, open that. The recordings themselves are never changed.

## Find a function, or add one

Not sure where something is? Click **+ Functions** beside the tabs (Ctrl+K, or Cmd+K on a Mac) and type what you want to do, such as *compare two channels*. The list has these kinds of answers:

- **Built in:** a click opens the tab with the control and highlights it.
- **Add-on:** **Get** downloads a small extra function from the ZN Viewer page on GitHub. Afterwards it has its own tab at the top of the settings panel.
- **Not available yet:** for common questions it cannot answer, such as averaging across animals, ZN Viewer says so and names what comes closest.
- **Regions from an add-on** (from 2.8.9): an add-on that finds cells can hand them back as regions. The results say how many it found. **Use as regions** puts them on the image, or adds them to or replaces the ones that are there. Move, change, delete, measure and save them like regions you drew. The record names the add-on and its settings. Check the outlines before you measure, and delete what is wrong.
- **Your own:** let your own AI write it. **1. Copy request** copies text that says what you typed, describes the kind of image that is open (size, channels, stimulus names; no file name, no pixels) and explains the add-on format. Paste it into the AI you use, then put its answer back with **2. Paste add-on…**. Test the result on an image whose answer you know.

**Copy my analysis for a check** copies the settings, data checks and response table as text, with region and stimulus names, so an AI or a colleague can look for problems. ZN Viewer itself sends nothing.

### Use an add-on (changed in 2.8.9)

Every add-on has a tab at the top of the settings panel. Its settings are there, and the image stays free.

- Up to six settings are shown. Channels, files and values that must be typed are always shown; **More settings** holds the others and says how many you changed.
- If a region or line is missing, it says so. **Draw a region** or **Draw a line** gives you the tool.
- **Run** calculates. The results open under the image, pictures and plots on the left, notes and tables on the right. Drag the upper edge to give them more room. **×** hides them and **Show results** brings them back.
- An add-on that needs less than two seconds calculates again when you change a setting, a region or a line. Slower ones, and those that make a new image, wait for **Run**. When the results no longer fit the settings or the section shown, a line above them says so.
- Results stay when you go to another tab, and a calculation goes on there. Opening another image removes them; the settings stay.
- **Results on the image:** a result picture as large as the image is also drawn on the image itself. **On the image** switches it off, the slider beside it makes it fainter. It is hidden while you look at another section or time point, and pale while the settings no longer fit.
- **Find an object:** click a row of a table with positions, and the object is ringed on the image. Click an object on the image, and its row is marked.
- **Reset settings** brings back the starting values.

**Count spots** and **Percentage of positive cells** also have controls you can drag. The number stays beside them, so a value can be typed and used again.

- **Sliders** cover the useful range and are linked to the number beside them. A larger value can still be typed. The result is calculated on the whole image while you drag when that takes less than a second, otherwise when you let go. Double-click the name to set it back.
- **Hold: before**, above the results, shows the image without them as long as you press it. The image itself is never changed.
- **Measure on the image:** click it, then drag across one typical spot or nucleus. The size goes into the field, and the record says that it was measured. Esc cancels.
- **Cutoff in a histogram:** drag the line. For the threshold of nuclei, the histogram shows the pixels of the stain, and the pixels above the line are tinted while you drag. For the cutoff of a marker, it shows the cells of the last run, and every cell gets a green or blue dot. The add-on calculates the result while you drag, or when you let go. For nuclei the preview shows the raw pixels, while the add-on smooths them first, so edges can differ a little.

### Run an add-on on many images

Open the add-on, choose the settings on one image, then click **Run on a folder…**.

1. **Choose folder…** lists the images. Untick those you do not want.
2. **Sample table** (optional): a CSV with a column `file` and any others, such as `animal`, `group`, `sex` or `treatment`. **Make one…** saves a table with the file names filled in, ready for Excel. For files with several positions, add a column `position`. After the run, ZN Viewer names table lines that fit no position and positions without a line.
3. **Preview 3** runs the first three ticked images so that you can check the settings. Nothing is saved.
4. **Run** asks where to put the results and makes a new folder there. It holds one joined table for all images, `images.csv` (every image, with the reason if it was skipped, and warnings), `calculated_values.csv` (for example the automatic threshold of each image), result pictures and the record.

The same settings are used for every image. Automatic thresholds are still found for each image separately; to compare groups by a fixed threshold, choose typed values. Regions must have been drawn and saved in each image beforehand. Average the images of one animal before you compare groups.

The sample table also works for time-lapses: choose it under **Export**, and **Batch CSV** adds its columns to the combined tables.

### Line profile, nuclear to cytoplasmic ratio, spontaneous events

- **Line profile:** draw one or more lines with the Measure tool (**M**), then run the add-on. It plots every channel along each line. A wider line averages out noise. On a folder it uses the lines saved in each image.
- **Nuclear to cytoplasmic ratio:** needs a nuclear stain and a second channel. It finds the nuclei, then compares each nucleus with a ring around it. Check the picture first: the rings must stay inside the cells. Draw a background region without cells and choose **Regions ticked bkg** if you can, because the ratio depends strongly on the background. Touching nuclei are divided at their waist; untick **Divide touching nuclei** to keep them as one.
- **Spontaneous calcium events:** needs a time-lapse with regions. It finds events in each curve without a stimulus and gives their number, rate, amplitude, duration and area. Look at the plots, and at **negative events** in the table: they show how often noise or movement passes the threshold. **Sensitivity** has three fixed choices: Balanced is the start, Sensitive finds more weak events but marks more noise, Strict the opposite; **Typed values** lets you set the limits. Use one choice for all recordings you compare. An event is not followed into a stimulus or across a pause in the recording: it is cut there, counted, and left out of the mean values (column `cut_by`). Set the baseline window several times longer than your longest event. It cannot run on a folder yet.

### Short tips for new users (new in 2.8.3)

The first time a file is open in **Calcium**, **3D**, **Tracking** or an add-on, a small card at the top of the settings panel explains the main steps, with an outline around the button it talks about. It covers nothing and changes no setting, and you can work normally while it is there. **Skip** closes it for this workspace and **No more tips** for all of them. **Help > Show the tips again** brings them back.

### Try it with a sample image (new in 2.8.3)

**Try a sample image** on the start page lists 25 samples: calcium imaging, 3D, tracking, gel, electrode recordings, and one for every add-on of the list. The first tip of a workspace, the tab of an add-on and Help lead to them too. Regions, stimuli and lines are already drawn where they are needed.

The samples are **synthetic**: computed by the scripts in `examples/`, not recorded. Each file name starts with `synthetic_`, so the word is also in the records and exported file names. While a sample is open, a card in the settings panel says what to try and what the correct answer is (for a gel, a message says it). You can therefore also use the samples to check that a function works correctly on your computer.

ZN Viewer copies a sample into its own data folder before it opens it. Your files and folders are not touched, and what you draw on a sample is kept. **Start over** brings it back as it was. **Back to my file** returns to the image you had open.

### Published data (new in 2.8.3)

The second page of the same list holds 8 real images from published studies: counting nuclei, nucleus to cytoplasm (with and without a drug), nuclei in 3D, EdU-positive cells, FRAP, calcium with a ratio sensor, and a kymograph. They are **not part of ZN Viewer**. When you press **Download**, ZN Viewer reads only the parts it needs from the public archive where the authors put them (Broad Bioimage Benchmark Collection or Zenodo, at most 36 MB), makes an ordinary TIFF, and checks it against a known fingerprint. Pixel values are not changed; joining, picking and cropping are stated for each image. After that, the image stays in the data folder of ZN Viewer and opens without the internet. Nothing about you or your files is sent.

Each example names its authors, paper and licence. Please cite them when you use an image. BBBC001 may not be used commercially. **Agrees with the source** is written only where the source gives a number and ZN Viewer met it. The settings were chosen after looking at the images, so these are demonstrations, not blind tests. The others show what a function does on real data, and say that there is no number to compare with.

### Check the source code of any function (new in 2.8.3)

Built-in functions and add-ons are treated the same. **+ Functions** (Ctrl+K, Cmd+K on a Mac) shows for each one how it was checked and has a **Source code** button. The tab of an add-on has the same button, and the sections of the settings panel have a small **</>**.

- **Left:** how the method works, how it was checked, and the references.
- **Right:** the code that runs. For a built-in function it is read from the running program, for an add-on it is its file. Comments in green say which formula the next lines calculate.
- **Copy for my AI** copies the stated method, the references and the code, with questions to check. Nothing is sent anywhere: you paste it into the AI you use.
- **Save as file…** keeps the code with your analysis. The **SHA-256** at the bottom is the same on every computer that has the same code, so two people can see that they used the same calculation.

"Checked against independent code" means that the results were compared with other software or a separate program. "Tested on computed images" means images with a known answer. "Unverified" means that nobody has stated a check, as with add-ons you add from a file. None of these replaces a test on your own kind of data. Add-ons on the list that you have not installed can be read before you get them.

### Objects, positive cells, movement, FRAP, branches and fibers (new in 2.8.3)

- **Count and measure objects:** finds objects brighter or darker than a threshold, or takes your regions, and gives number, area, area covered, length, width, roundness and brightness. Use it for cells, colonies, seeds, droplets or stained area. Objects that touch count as one; for round objects tick **Divide touching objects**. For very crowded cells segment them in Cellpose or StarDist and import the regions.
- **Percentage of positive cells:** compares the mean of each cell minus the background with a cutoff, for one or two markers. Cells are your regions or nuclei found in a stain. Take the cutoff from a control without the marker and type it for every image; **Otsu between cells** always makes two groups, even when all cells are alike. *From 2.8.9 it also runs with an empty cutoff: every cell is measured and none is called positive. Do this on the control first, then drag the cutoff above most of its cells.*
  - **Touching nuclei** are divided where two dents of the outline face each other. The cuts are white in the picture. On 100 public images with nuclei marked by people (BBBC039, not used to choose the settings), 16 % of the nuclei were joined to another before dividing and 2 % after it; about 1 % were wrongly cut in two. Nuclei that lie largely on top of each other cannot be divided this way.
  - **Dim nuclei:** a message says how many dim objects were not counted. The threshold **Li** is lower and finds them, but in an image with an uneven background it also takes background. Look at the picture before you choose.
  - **Scale bar:** a white line and its label in the picture are found and ignored. A cell under them may be lost, so export images without a scale bar when you can.
  - The nuclear stain and the marker are suggested from the channel names, wavelengths or colors. Check them. Your own choice is kept for the next image with the same channels. If you added this add-on in an older version of ZN Viewer, click **Update** in its window first. Merged pictures from a microscope program have lost part of their brightness range; count on the separate channels when you have them (File, **Merge channel files…**).
- **Kymograph:** draw a line with the Measure tool (**M**) along the path in a time-lapse. The picture shows position from left to right and time from top to bottom. **Speed of the brightest spot** is only for one bright thing at a steady speed. The line does not follow the tissue: correct drift first.
- **FRAP recovery:** needs a region on the bleached spot, a region ticked **bkg**, and a region over the whole cell whose name begins with **ref**. It gives half-time and mobile fraction. Record until the curve is flat, or the mobile fraction is uncertain. It does not calculate a diffusion coefficient.
- **Sholl analysis:** draw a region on the cell body. Circles grow from its center and the crossings with branches are counted. The first circle lies just outside the region, so the region has to cover the whole cell body. Check in the picture that thin branches are above the threshold.
- **Fiber direction and alignment:** the main direction (0 is horizontal, counted counterclockwise) and the coherency, from 0 for no preferred direction to 1 for perfectly aligned. Compare only images taken in the same way.

### Speed of responses, regions active together, telling stimuli apart

These three add-ons use the curves of your regions in a time-lapse. Draw the regions, subtract the background and correct movement first.

- **Speed of responses:** needs stimuli. It gives rise time (10 to 90 % of the peak), time from onset to half of the peak, half-decay time and width at half of the peak, for every response and as a mean of trials. No times are given for responses that do not pass the limits, and the column **status** says why a value is missing. A rise shorter than two frames is too fast for the recording. These are times of the indicator and the cell together, not membrane time constants. With noisy curves and repeated trials, choose **Mean curve of each stimulus** under Measure: in a single noisy trial the peak is often a spike of noise, and the decay then looks far too short.
- **Regions active together:** Pearson correlation of every two regions as a heat map and a table. The chance level comes from shifting one curve in time. Regions that answer the same stimulus correlate even when they are not connected: choose **Without stimuli and responses** to leave these times out, and leave out enough time after each response for slow signals to end.
- **Tell two stimuli apart (ROC):** needs at least 4 trials of each stimulus in one recording. AUC 0.5 means that a response does not show which stimulus was given, 1 or 0 that it always does. Give the stimuli in turn or in random order, or bleaching can look like a difference. Trials in other files are not included. With more than 12 regions the result is a map of the image with each region in the color of its AUC.

### Sharpen, remove noise, subtract background

These three add-ons calculate a new image. **Calculate with** shows the graphics card or chip that will be used; without a suitable one the processor does the same calculation, which can take minutes instead of seconds. **Save and open…** writes the result as a new 32-bit TIFF. The original is not changed.

From 2.8.9 the new image is complete:

1. Under **Channels to process**, tick the channels. Each is calculated by itself. The others are kept as they are. Transmitted light is not ticked at first.
2. In a time-lapse with several sections, **Every section** or **Every time point** treats all of it. Untick it to try the settings on what is shown.
3. Click **Run**, look at the pictures, then **Save and open…**. The new image opens in the main view with all channels as an overlay.
4. For a second step, open the next add-on and do the same. Remove noise before you sharpen or subtract the background, and use the same order and settings for all images of a study.

A processed image has the label **Processed** beside its name. Its information panel and every record list the steps in order. Measure brightness, ratios and calcium signals on the original.

- **Sharpen a Z stack (deconvolution):** needs a Z stack with pixel size and section distance. Choose confocal or widefield, and fill in the NA, immersion and emission if the file does not hold them. Use the same number of rounds for all images of a study. Large widefield stacks may be calculated in parts; single points can then differ by up to about 7 % of the peak, and the result says so.
- **Remove noise (non-local means):** look at **What was removed**. If you recognize cells in it, lower the strength.
- **Subtract background (rolling ball):** choose a radius larger than the largest thing you want to keep.

Use the results to look at images and find outlines. Measure brightness, ratios and calcium signals in the original.

On a computer with two graphics cards, Windows decides which one a program gets. After you add one of these, ZN Viewer asks for the dedicated card from its next start on.

These add-ons are new. They were developed on one computer with Windows 11 and an NVIDIA RTX 3060 Laptop card and tried briefly on a Mac with an M4 chip.

### Records and the hash check (changed in 2.8.9)

**Every export tells how it was made.** Beside each file ZN Viewer writes `NAME.EXT_record.txt`: every setting, the regions, and the versions of ZN Viewer and of the add-on. The upper part is for reading; the lower part holds the same as JSON, for programs. Keep it with the file.

**The Hash check switch** in the top bar decides how much more is done. Its small mosaic is drawn from the hash of your latest export, so it looks different after each one.

| | **On** (from the start) | **Off** |
|---|---|---|
| Text file with all settings beside every export | yes | yes |
| SHA-256 of the raw file and of the result | yes | no |
| Copy of the record inside the file | PNG, TIFF, SVG, MP4, PowerPoint, PDF, ImageJ ROI sets | no |
| A copied or renamed file can be recognized later | yes | no |
| If the record cannot be written | the export stops and says why | a warning; the file is saved |

ZN Viewer remembers the choice. Each export keeps the mode it was started with, and files from the time when the check was on can always be verified.

- **To check files or find out how they were made, open the Hash check tab:** **Check files or find a record…** under **Export > More**, **File > More > Hash check…**, or **+** beside the tabs. Drop raw files and exported files into the window, as many as you like, or choose them. You can also paste a picture or a table that you copied from a slide or a sheet. Each file gets a card with its hash, drawn as a pattern: the same pattern means the same content.
  - *An exported file* shows the raw file it was made from, the settings, the add-on, and whether both are unchanged. If the raw file was moved or renamed, drop it too; it is recognized by its hash. When something has changed, you see the pattern of then and of now.
  - *A raw file* shows which exports were made from it. ZN Viewer knows those that it remembers on this computer, those in the same folder, and those you dropped with it.
  - *A record* shows all its files.
  - *A whole folder:* **Check a folder…**, or drop it. Everything in it and in the folders inside it is checked, up to 5000 files. Records are used for the check and not listed. The bar on top gives the answer for all files. With more than six files, each one becomes a small tile: files with a problem come first and are open, and a click on a number in the bar jumps to that group. Files that a record lists but that are gone are shown as **Not found**. Files without a record are counted apart, because nothing can be said about them. In a folder, a file above 200 MB is only read when a record mentions its name or size.
  - **Copy report** puts the result for all files on the clipboard as text.
- **The answers:**
  - *Unchanged*: the same file, byte for byte.
  - *Same content*: another program saved it again, but every pixel or every value of the table is still the same (numbers are compared to 6 digits). For example a CSV that was opened and saved in Excel.
  - *Changed* or *Not found*.
- **What is recognized without its record beside it:** a renamed or copied file, a picture pasted from a slide, a table pasted from a sheet. A screenshot, or a picture that was resized or saved as JPEG, is not.
- **Tables:** choose **Excel table, with the settings** or **CSV table** when saving. The Excel file has the data on the first sheet and the settings on the second. A CSV holds only the data, so that every program can read it.
- **Copy with settings** puts the settings below the copied table. **Copy** copies the table alone.
- **What a file tells others.** The copy inside a file never holds folders, your user name or the names of raw files. The text file beside it names the raw files, but no folders. To keep the record out of the files, untick **Also keep the record inside the file** in the Hash check tab.
- **Remembered exports:** records and hashes, no pixels, stay in the ZN Viewer folder of this computer. **Clear what is remembered…** removes them, and **Remember exports on this computer** switches this off. The files and the records beside them stay.
- **What made the result is kept with it.** An add-on leaves its code beside the results as `addon_NAME_VERSION.js.txt`, once per folder. To run it again, open it with **Add from a file…**. A folder run also leaves `…_regions_used.json`, the saved regions and marks of every image, and `…_sample_table_used.csv`. Hash check compares these copies like the results. The originals are yours to edit, so they are listed separately as *Same as used* or *Edited since*, and that does not count as a changed result. It also says whether the same code of the add-on is still installed.
- **On the day of the export, note the record code** (in the Hash check tab, under **Record code**) in your lab notebook, or send it to a colleague. A record made later has another code, so this shows that nobody exchanged the files and the record together.
- **What it covers:** every change after the export. Changes made to a file before the export are not visible to it.
- Very large raw files are read in the background; the progress is at the bottom of the window. The next export of the same file needs no second reading. The Hash check tab always reads the files again.
- One channel of an image can have up to 2 GB: about 32700 × 32700 pixels in 16 bit, 46300 × 46300 in 8 bit. All channels together have to fit in the memory of the computer. For a larger image, export a smaller copy or a part of it from the microscope software.
- A figure copied inside the Gel tab, and projects and styles saved there, have no record. The ZIP of a gel batch lists its own pictures inside, so its record holds only the ZIP.
- Records of earlier versions (`_fingerprint.json` with `_processing.txt`) can still be verified.

Without ZN Viewer: `shasum -a 256 FILE` (macOS, Linux) or `certutil -hashfile FILE SHA256` (Windows) gives the same hashes. The record code is the SHA-256 of the JSON part without the entry `code`, written with sorted names and without spaces (RFC 8785).

### The Add-ons window (new in 2.8.8)

Click **+ Functions** beside the tabs, then **All add-ons…**. Type a word or choose a field, such as *Cells and nuclei*. **Get** adds an add-on. Its name opens a page with the method, how it was checked, who made it and how to cite it.

- **Add from a link…** takes an add-on from a GitHub repository, file or gist. You see the code first. It stays marked as **not reviewed**: it cannot reach your files or the internet, but its numbers can be wrong, so try an image whose answer you know.
- **Large files.** An add-on can need a large file, such as a trained model. You see its size and where it comes from; it is downloaded once, after you click. If you got the file in another way, for example from a colleague, choose **I have this file…**. It is used only when its checksum fits.
- **Updates.** **Check for updates…** in the File menu lists new versions of ZN Viewer and of your add-ons together. **Update all add-ons** leaves out those whose numbers can change; for these you are asked one by one. Use one version for all images of a study: the record beside each result names it.
- **Withdrawn versions.** If a listed add-on turns out to be wrong, its version is withdrawn. ZN Viewer tells you when you have it.
- **With my AI…** For an AI chat, it copies a request. For an AI that works on your computer, such as Claude Code, Cursor or Codex, it shows the settings for a connection (MCP). The AI can then read the guide, run its add-on in ZN Viewer on computed samples, see the errors, and save the add-on when you agree. Code whose own check fails is not saved, unless you want to keep a draft. It gets none of your images, nothing runs until you set it up, and no network port is opened.

### Write, change and share your own add-ons (new in 2.6)

**+ Functions**, **Write an add-on…** opens an editor. Pick something to start from, change it, and click **Test** to run it on the open image. **Save and use** gives it a tab like any other add-on. To change an add-on from the list, open it and click **Make my own version…**; the original stays as it is.

Your add-ons are plain `.js` files in one folder on your computer (**Show folder**). You can copy files into it or edit them in another program; ZN Viewer reads them again before every run. No internet is needed.

**Share…** saves a copy that you can send to a colleague, who opens it with **Add from a file…**. **Offer it to everyone…**, or **Share…** beside your add-on in the list, checks it (reference, license, how it was tested, its own check) and then opens a form on GitHub with the text filled in. Short code is filled in too; longer code is copied, and you paste it once. You need a GitHub account, and the code is public there. It is checked again, and if it passes, everybody finds it under **Community, not reviewed**, usually within about ten minutes. Later a person reads the code and moves it to the main list. An add-on that fetches large files, and a new version of one on the main list, wait for that person. To take yours off, close your post on GitHub. You can also put the file in a GitHub repository of your own and send people the link.

### How far was an add-on checked?

Each add-on shows **Checked against independent code**, **Tested on computed images** or **Unverified**. Anything that you paste, open from a file or let an AI save has not been reviewed. If it brings a check of its own, ZN Viewer runs it on exactly this code before the first use and shows **Passes its own check, not reviewed** or **Its own check fails**; a failed check also stands above the results and in the record. Without one it is **Unverified**. **Method and references**, **Run its own check** recalculates examples whose answer is known.

Add-ons run separately from the program. They cannot open files, go online or change your image. They can still calculate wrongly, so check their numbers. The add-ons on the list come with the program, so you can add them without internet; online, you get the newest version. Add-ons **From the community** were offered by users: they pass their own check, and somebody has read the code. Those under **Community, not reviewed** passed the automatic check only; ZN Viewer reads this list when you click **Show them** or look for updates. The label stays in the window of the add-on and in the record of every result. The format is described in [`addons/FORMAT.md`](https://github.com/shenxicao/zn-viewer/blob/main/addons/FORMAT.md).

ZN Viewer goes online only when you click **Get**, **Update**, **Check for updates** or **Check now**, **Look up** for a link, **Download**, choose a language that is not on your computer yet, or open a link that opens your browser. If you said yes to it, ZN Viewer also asks GitHub once a day for the list of versions and the lists of add-ons; you can switch this off under File, **Check for updates…**.

## 2. Open data

- **File › Open image** (Ctrl/⌘+O) or **File › Open folder**, or drag a file or folder onto the window.
- Click a file in the list on the left. Use **PgUp/PgDn** to step through the folder.
- Each Zeiss scene or Nikon XY position is opened on its own, chosen when the file opens.
- **Bruker / Prairie View** and other series with one file per image appear as one row in the list and open as one movie. Keep the .xml and VoltageRecording .csv files in the same folder: they hold the frame times and the stimulus signal.
- **A movie saved as numbered single images** (`frame_0001.tif`, `frame_0002.tif` …; TIFF, PNG, JPEG or BMP): open any one of them. With ten or more, ZN Viewer asks at the top of the settings panel whether they belong to one movie. For fewer, use **File → Open image sequence…**. They become one row in the list and one movie, in the order of their numbers. Missing numbers are reported. The files stay as they are, and **Read as single images** under File info takes the movie apart again.
- **Videos** (MP4, MOV, AVI) open like a time-lapse. Every frame has the time that the file stores for it, also when the camera did not record at an even rate. The file itself is not changed. H.264, VP9, Motion JPEG and uncompressed videos open; HEVC, which many phones use, opens when the computer can decode it. For other kinds ZN Viewer says what to do. Videos are compressed for the eye: use them for positions and movement, not to compare exact intensities.
- **Channels saved as separate files** (`slide1_DAPI.tif`, `slide1_GFP.tif` …): **File → Merge channel files…**, choose one TIFF file per channel, and save one multi-channel OME-TIFF. ZN Viewer first checks that the files belong together and says why if they do not. Files that do not record where they were taken have to be confirmed by you. The values are copied without change, and the saved file is compared with the source files pixel by pixel.
- **Zeiss files** open with the colors, brightness and gamma set in ZEN. **Use automatic** under Display scaling gives automatic brightness. Files compressed with JPEG XR are read.
- **Leica tile scans:** the tiles are put together at their stage positions and shown first; the single tiles stay in the Series list. File info says how the direction of the stage was found.
- **No pixel size in the file:** type it under **File info** (with the Z step for a stack). ZN Viewer keeps it for this file, and records say that it was typed in.
- **Plain TIFF stacks** do not say whether their pages are Z sections or time points. In Calcium and Tracking, and for 100 pages or more in every tab, click **Read them as time points** at the top of the settings panel and type the seconds per frame. ZN Viewer remembers both for that file.
- ROIs and settings save themselves beside the image as `<image>.rois.json`. Copy that file with the image to keep your work.

## 3. Typical calcium-imaging workflow

The Calcium tab has four pages: **Regions**, **Stimulus, F₀**, **Results** and **Display**. **Measure** stays at the bottom of every page. The first page starts with two large buttons, **Correct drift** and **Find cells**. Tabs of your own list the same controls one below the other.

1. **Mark the regions.** In **Regions**, draw ROIs with **Oval / Box / Freehand**. ROIs drawn in ZEN and saved in the CZI load automatically. **Find cells** (optional) searches for bright or responding spots, inside an area you draw if you like. Check what it finds. **The quickest way to good results: draw three to five typical cells first**, a dim one among them. Find cells then takes the size and the clearness from them (**Like my regions**), keeps yours and adds the others. Move the slider **Fewer – More** until it fits. Without examples, set **r**, under **More options**, to the radius of your cells; the start value of 6.5 µm is too large for small ones. **Cells look** decides a lot: *bright* for cells that glow as a whole, *dark in the center* for cells with a dark nucleus and a bright rim, as many neurons with GCaMP. Not sure? **Compare on this image** shows side by side what is found as bright cells, by dark centers and with the correlation map; click the one whose rings sit on your cells. In a large movie the correlation map is added with a click, because it reads every time point. **Combine them…** puts the results together, each cell once: finds closer than one radius count as one cell. Point at a line to see only what that search adds, untick what you do not want, then accept. Later, **Tick** in the region list selects all regions found in one way, to look at them or to delete them together. Regions that only the correlation map found were active by selection, so leave them out when you report the share of cells that respond. Check the result: with dark centers, texture can look like a cell. If cells are missed, lower **thr** to 0.1. Recordings without a stimulus, or cells too dim to see: set **Find from** to *correlation map*. The correlation map separates cells that nearly touch; if it splits one cell into two, set **Spacing** to *one diameter*. If the tissue moves, correct the drift first.
2. **Use the processing bar.** The bar above the plot lists every step in the order it is applied: **Stimulus, Background, Reference, Trend, F₀, Responses**. Steps in use are highlighted. Click one to go to its settings. While the plot is hidden, the bar sits on the Regions page.
   - **Stimulus:** the recorded signal that marks the stimulus, for example the Nikon analog output or the ZEN valve events. With several valves, also set the **Rest valve**.
   - **Background:** off, a background ROI (tick **bkg** beside an ROI drawn on empty tissue), or the 2nd-percentile pixel of each frame.
   - **Reference (optional, two or more channels):** divides by a channel that does not respond, such as tdTomato, in the same ROI. This cancels movement and focus changes that affect both channels. ΔF/F0 then becomes ΔR/R0.
   - **Trend (optional):** removes slow bleaching. **Check** shows the fit.
   - **F₀:** one window for the whole recording, or a separate F0 **before each stimulus**.
   - **Responses (optional):** see step 8.
3. **Name the valves (optional).** In **Signals ▾** above the plot, type a name beside each signal, such as NaCl, KCl or Water. The names are saved with this recording and written into its tables. In the next recording, ZN Viewer offers the last names but does not use them by itself.
4. **Check the windows on the plot.** Gray bars marked F0 show the baseline frames, and colored bars show the response windows. *From 2.8.9 you can drag them:* the F₀ window, the response window, the delay, the threshold line and the marked stimuli. The curves follow while you drag, the numbers in the panel change with them, and a double-click sets a value back. The tables for stimuli and for the check without a stimulus open beside the plot instead of over it.
5. **Movement (optional).** If the tissue moves, click **Correct drift** at the top of the Regions page. You can do this before there is any ROI. The shift of the whole field is measured in every time point and shown as a curve under **Movement**; time points without a clear match are marked red. In a picture that is mostly one long structure, such as an antenna, the shift along it is less certain than across it; the program says so. From then on, every ROI moves with the tissue, also one you draw later, and **Find cells** works on the corrected pictures. Your file stays as it is, and values are read from its original pixels. Tick **Hold the tissue still on screen** and play the movie to check the result. The background ROI stays put unless you tick **incl. background**. Click the button again to undo. Use **Follow moving cell** to track a single cell instead.
6. **Measure.** Click **Measure**. Choose **Full resolution** in Export for final numbers; Fast mode may average pixel blocks on very large movies.
7. **Look at the result.** The plot under the image offers:
   - **Overlaid**, **Stacked** or **Heat map** views. Rows follow the **Regions** order: draw order, name, peak, stimulus peak, or position along the tissue.
   - Scroll to zoom the time axis, and double-click to show the whole recording.
   - **⤢ Big** enlarges the plot.
   - **Pop out ↗** opens a separate plot window in the same theme, view and row order, with its own view menu and PNG/SVG export in the same colors.
8. **Responses per stimulus.** On the **Results** page, **Response matrix** gives, for every ROI and stimulus: local F0, peak, lowest and mean ΔF/F0, time to peak, signed area under the curve and onset latency. Optional settings, under **Responses**:
   - **Delay** moves the response window later, for example while the solution travels to the tissue. One value applies to all stimuli.
   - **Mark** flags increases, decreases or both. Set the smallest change (%), the SD multiple and how long it must last. With one ROI selected, the threshold is drawn as dashed lines, and a triangle shows where the response starts. This is a threshold, not a significance test. An onset time alone does not show that a cell responded: slow drift can also cross 3 SD, so set a minimum change that suits your data.
   - **Check on times without a stimulus…** applies the same rule to times when nothing was given, and shows both shares side by side, with the number of windows used. The windows have the length of your stimuli, start well after a stimulus (you can change how long), and do not overlap. Windows in which the brightness drifts are left out. A high share without a stimulus means that noise, slow changes or spontaneous activity often pass your rule: raise the threshold, ask for a longer time beyond it, or use a longer baseline. If much of the share comes from one moment in which most regions pass together, the window names that moment: look at the movie there, since the whole picture may have changed. When few windows are available, it also says how high the share could still be: none of 5 windows does not rule out 45 %, none of 29 rules out 10 %. With fewer than 5 windows it gives no number and says how much more rest would be needed; recordings with one stimulus are often too short. When responses are marked, the processing record of an export holds the same numbers.
9. **Export.** On the **Results** page, under **Export**:
   - Raw table: every ROI, channel and frame.
   - Responses CSV.
   - Batch CSV for a whole folder; it can resume where it stopped.

   Movies (**Save movie**) are MP4 for QuickTime, PowerPoint and Keynote, or AVI for Fiji.

   Every table comes with a `_record.txt` that lists the settings, and an Excel table has them on its second sheet too. Keep it with the data.

### Coming from ImageJ or Fiji: regions, masks and label images (new in 2.8.2)

**Import regions…** (under Oval / Box / Freehand, or in the File menu) reads:

- ImageJ regions: `.roi`, `RoiSet.zip`, or regions kept inside a TIFF. You can also drop `.roi` and `.zip` files on the image.
- Label images from Cellpose, StarDist, ilastik and others (TIFF or PNG): every number becomes one region.
- Black and white masks: every separate patch becomes one region.

Then measure as usual: curves, ΔF/F0 and responses for every cell. The mask must have the same size as the image, or be a whole number of times smaller. Lines, points and text are left out, with a note. ImageJ slice positions are not used. For Cellpose, save the masks as PNG or TIFF; `_seg.npy` is not read.

**Save regions…** writes a RoiSet for the ROI Manager, a 16-bit label image with a table of names, or a mask.

| In ImageJ / Fiji | In ZN Viewer |
|---|---|
| ROI Manager, Open… / Save… | **Import regions…** and **Save regions…**, under Oval / Box / Freehand |
| ROI Manager list | **Region list**: names, order, show or hide. Regions save themselves beside the image |
| ROI Manager, Multi Measure; Plot Z-axis Profile | Automatic: the curves of all regions appear under the image. **Measure** refreshes them |
| Set Measurements, Results table | **Intensity table…**, **Raw table…**, **Responses…** in Export |
| ΔF/F₀ in Excel or a macro | Plot menu **ΔF/F0**, with **F₀** in the bar above the plot |
| Subtract Background | A region on an empty place with **bkg** ticked, or the darkest pixels of each frame. This subtracts one value per frame; it is not a rolling ball |
| Bleach Correction | **Trend** in the bar above the plot (changes the curves, not the image) |
| Brightness/Contrast | **Display scaling**. Changes the look only, there is no Apply that alters the numbers |
| Z Project… | **Projections** in the Image tab |
| Make Montage, Split Channels | **Side-by-side panels** |
| Analyze Particles on a mask | **Import regions…**: every separate patch of the mask becomes a region. For objects in a Z stack: **3D** tab |
| Create Mask from regions | **Save regions…**, Mask or Label image |
| Straight line, Measure; Cell Counter | **Scoring & measuring** in the Image tab |
| Set Scale… | Read from the microscope file |
| Macro, Plugins | **+ Functions**: ready add-ons, or write your own |

### Stimuli that are not in the file

Click **+ Mark stimulus** in the bar above the plot and drag across the time when the stimulus was on. Click **Done marking** when finished. For exact times, choose **Table / CSV…** under **Stimulus**: type onset and offset in seconds, a name, and if you like a concentration and trial number, or import a CSV. The first line of the CSV names the columns, for example:

```
onset_s,offset_s,stimulus,concentration
20,25,Octanol,1e-3
45,50,Water,
```

`duration_s` works instead of `offset_s`, and `onset_frame`, `offset_frame` count frames from 1. If a table has both and they do not agree, for example because it comes from a recording with another frame rate, ZN Viewer asks which one to use.

### Average repeated stimuli

Click **Average trials**. Stimuli with the same name are lined up at their onset and averaged; the band is ± SEM. Choose one region (n = trials) or all regions (n = regions). **Save table…** and **Save plot…** (SVG or PNG) also write the settings beside the file. Regions from one animal are not independent animals, so report the number of animals separately.

### Data check

If something may affect the numbers, **Data check** appears in the bar above the plot: saturated pixels, too few baseline frames, F₀ close to the background, or a drifting baseline. These are hints; nothing is left out. When the curves and the response matrix use a different F₀ or trend setting, the matrix says so and **Match the curves** makes them agree.

### Channels side by side, colors and gamma (new in 2.8.9)

- Click the button with four squares in the toolbar, or press **D**. Every channel gets a panel, and the merge one more. Zoom or drag in any panel; all show the same place. A picture you save or copy, and a movie, show the panels as well.
- Under **Display scaling**, choose any color or type its six digits, for example `#FF8000`. Right-click a channel button for the color stored in the file.
- **Gamma** below 1 brightens faint parts, above 1 darkens them. It changes the look only. State it when you publish the picture; the record names it.

### Viewing a Z stack in 3D

Click the cube button in the toolbar. Press **Esc** or **Close 3D** to go back.

- **Move it:** drag to turn, right-drag or Shift-drag to move, scroll to zoom, double-click to fit. **View from** gives front, side and top views.
- **Maximum** shows the brightest value along each line of sight. **Volume** lets nearer structures cover those behind; adjust **Opacity** and **Shading**.
- **Cut front** removes the nearest part, so you can look inside. **Z sections** limits the depth.
- **Brightness and color:** use Display scaling as usual. 3D keeps its own range, so the 2D view does not change. Raise **Minimum** to hide haze.
- **Channels:** click a name in the bar to show or hide it. Up to four channels are drawn.
- **Transmitted light (TD)** starts hidden. When you turn it on, the specimen appears in its natural dark color on an even light background, behind the fluorescence. **Transmitted** sets how strong it is. **Style** also offers **Inverted** (bright on black) and **As recorded**. **Hide loose specks** leaves out small dirt in the background, which would turn into gray streaks when you turn the stack; untick it to see everything. To hide what is still faintly visible, raise the TD channel's **Minimum** in Display scaling. It has almost no depth information, so it looks stretched along z when you turn the stack.
- **Background:** from black to white. White suits printed figures. With and without TD, each keeps its own setting.
- **Detail:** Standard averages neighboring pixels in large stacks. Full uses every pixel and needs more graphics memory.
- **Save:** a picture (PNG) or a 360° rotation movie (MP4), each with a record of the settings.

**Autofluorescence** (needs two fluorescence channels) hides material such as scales that glows in both channels at a nearly fixed ratio. Cells with a different ratio stay. The display range is then reset to what is left, so weak tissue signal becomes visible.

- **Hide** takes the commonest ratio among bright voxels. If that is not the scales, use **Pick by click** and click a scale.
- **Reach** also hides dimmer material; **Color range** accepts a wider ratio.
- Always tick **Show hidden part only** once to make sure that no cells are being hidden. A cell whose ratio is close to that of the scales cannot be told apart.
- Nothing is subtracted: hidden voxels are left out, and the rest keep their values. Signal that lies in the same voxels as a scale is hidden too.

**Segment** opens a second row of tools:

- **Lasso:** choose **Cut out** or **Keep only**, then draw around a part. It acts through the whole visible depth, so turn the stack first to find a good angle, or limit the depth with **Cut front** and **Z sections**. **Undo** and **Restore** bring parts back.
- **Find objects:** choose the channel and click **Find objects**. Touching voxels above the threshold form one object. **Auto** sets the threshold with Otsu's method; adjust it with the slider and check the result with **Show: Objects in color**.
- **Select:** click an object to select it, click again to deselect. Then use **Selected only** or **Hide selected**.
- **Split touching** cuts objects apart where a narrow neck joins them; the slider next to it splits more to the right. It suits rounded parts such as cell bodies. Tightly stacked scales come apart in groups, not one by one, and long or branched parts may break into pieces, so check the colors. You can also raise the threshold or cut with the lasso.
- **Save ▾** adds a table of objects (volume, position, mean and maximum of each channel) and a label stack (TIFF).

Segmentation (lasso, autofluorescence, objects and selection) saves itself beside the image as `<image>.3d.json` and comes back when you open the image in 3D again. The file holds the settings and steps, and ZN Viewer repeats them, so a large stack needs a few seconds. **Remove**, **Restore** and **Bring back** clear it.

3D pictures are for illustration. For intensities, use the original sections or the object table.

## 4. Appearance

The half-filled circle in the toolbar opens **Appearance**; it is also in the File menu, and on a Mac in the View menu. The choices are the same in every tab.

- Theme: **Follow system** (light or dark as your computer is set, and it changes with it), Light, Dark or Midnight. If you chose a theme in an older version, it stays.
- Accent color.
- Interface size: 90–125 %.
- Image background color.
- Curve width, ROI outline width, label size and color.
- Hiding labels that would overlap.

**Reset appearance** restores the defaults. None of these settings change any measurement.

### Updates and older versions

From version 2.8.7, **Check for updates…** in the File menu (on a Mac also in the ZN Viewer menu) asks GitHub for the newest version and shows what changed. Nothing about you, your files or your results is sent. ZN Viewer can also look once a day; it asks you first.

- **Quick update.** Most fixes change only one part of the program, about 1.5 MB. ZN Viewer downloads that part, compares its SHA-256 with the published one, and uses it from the next start. The installed version is not changed. This is the same on Mac, Windows and Linux, and there is no new warning from the system. If the new version does not start properly, the installed one is used the next time.
- **Full update.** When other parts changed too, **Download** gets the installer in your browser. Quit ZN Viewer and install it like the first time.
- **Linux AppImage.** From version 2.8.9 the AppImage also carries the address of its updates, so [AppImageUpdate](https://github.com/AppImage/AppImageUpdate) and programs that use it can bring it up to date. They fetch only the parts that changed.
- **Older versions.** Under **Other versions** you can go back to the installed version or to a quick update that is still on this computer. All published versions stay on GitHub. To keep two full versions next to each other, rename the old program before you install the new one (Mac), or use the Windows package without installation, the AppImage or the `.tar.gz`.
- **What stays.** Your add-ons, own tabs, settings and regions stay with every update, also add-ons that you never put online. Each release is tested with the settings and add-ons of older versions. ZN Viewer also keeps a plain copy of your setup in `my-setup.json`, next to the `addons` folder (**Show folder** opens that one).
- An older version does not know newer settings. Before you save regions with it, keep a copy of the `.rois.json` files.

### Language (new in 2.8.5)

Click **Language / 语言** on the start page or in the File menu and choose 简体中文 (Simplified Chinese). ZN Viewer takes the newer one of the translation on GitHub and the copy that came with the program. After an update of ZN Viewer the translation is brought up to date by itself. If you changed the file yourself, yours stays in use until you click **Update**, and is then kept beside the new one as `zh-CN.changed-1.json`. You can go back to English, or remove the translation, in the same window. **Look for languages online** shows new languages and updates.

- Only the screen changes. Tables, processing records, plots, region names and file names stay as they are, so results can be compared.
- The search in **+ Functions** and in Help understand Chinese words.
- A new text can appear in English until its translation is updated.

## 5. Useful shortcuts

| Key | Action |
|---|---|
| ← → / ↑ ↓ | Previous/next time point / Z section |
| Space | Play |
| Ctrl/⌘ + wheel, + / − | Zoom the image |
| F | Fit to window |
| A | Auto contrast for all channels |
| 1–9 | Show/hide channel |
| D | Channels side by side |
| R | Draw ROI |
| M | Measure |
| Ctrl/⌘ + Z | Undo ROI edit |
| F1 (Mac: ⌘/) | Full help, with search |

## 6. Good practice

- Measure on the original files. Bleach-corrected, 8-bit or JPEG exports are for display only.
- Check detected ROIs by eye before analysis, especially ROIs chosen because they respond.
- Report the ZN Viewer version and the settings from the `_record.txt` file. See *ZN_Viewer_2.8_Methods_Citation.md*.

## 7. Troubleshooting

- **The app will not open on macOS:** after the warning, open **System Settings → Privacy & Security**, scroll down to **Security** and click **Open Anyway** (on macOS 14 and older, right-click the app and choose **Open**). Or run `xattr -dr com.apple.quarantine "/Applications/ZN Viewer 2.8.app"`.
- **A huge movie is slow:** draw a search area first. The viewer then keeps only that area in memory, at finer resolution.
- **"Choose the file or folder in ZN Viewer first":** for safety the app only reads and writes inside folders you opened. Open the folder with File › Open folder.
