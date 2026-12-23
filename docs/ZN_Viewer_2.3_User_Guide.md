# ZN Viewer 2.3 — User Guide

ZN Viewer opens Zeiss ZEN (.czi), Nikon NIS-Elements (.nd2), Leica (.lif), DeltaVision (.dv/.r3d) and TIFF image stacks. It measures fluorescence in regions of interest (ROIs) over time, and links the measurements to the stimulus signals saved with the movie. It never changes the original image files.

## 1. Install

| System | File | How to install |
|---|---|---|
| macOS, Apple silicon (M1 and later) | `ZN-Viewer-2.3.0-mac-arm64.dmg` | Open the .dmg and drag **ZN Viewer 2.3** to Applications. The first time, right-click the app and choose **Open**, because the app is signed locally and not notarized by Apple. |
| macOS, Intel | `ZN-Viewer-2.3.0-mac-x64.dmg` | Same as above. |
| Windows 10/11, 64-bit | `ZN-Viewer-2.3.0-win-x64.exe` (installer) or `…-win-x64.zip` (no install) | Run the installer, or unzip and start `ZN Viewer.exe`. If Windows SmartScreen warns about an unknown publisher, click **More info → Run anyway**. |
| Linux, 64-bit | `ZN-Viewer-2.3.0-linux-x86_64.AppImage`, `…-linux-amd64.deb` or `…-linux-x64.tar.gz` | AppImage: `chmod +x` the file, then run it. Debian/Ubuntu: `sudo apt install ./ZN-Viewer-2.3.0-linux-amd64.deb`. tar.gz: unpack and run `zn-viewer`. |

Large movies need memory. 16 GB RAM is enough for a 27 GB CZI (4512 × 4512 pixels, 2 channels, 652 frames) when you draw a search area first.

## Workspaces

The buttons at the top of the settings panel choose what is shown:

| Workspace | For | Shows |
|---|---|---|
| **Calcium** | Time-lapse with stimuli | Regions, traces, responses, export, display |
| **3D** | Confocal Z stacks | 3D view, segmentation, projection, display |
| **Tracking** | Moving cells | Crop box and Follow cell, side-by-side panels, marks, display |
| **All** | Anything else | Every section |

- A file opens in the workspace that fits it: Z stacks in 3D, time-lapses in Calcium, DeltaVision time-lapses in Tracking, and single images and DeltaVision Z stacks in All. Saved ROIs open Calcium; a saved cell track opens Tracking.
- If you choose another workspace, ZN Viewer remembers it for that file and uses it for similar files (same file type; stack, time-lapse or single image).
- In 3D, **Slices** returns to single sections. That choice is remembered too, so later stacks then open as slices.
- Switching changes no ROI, measurement or setting. **Layout** on the toolbar adds, removes or reorders sections separately for each workspace.

## 2. Open data

- **File › Open image** (Ctrl/⌘+O) or **File › Open folder**, or drag a file or folder onto the window.
- Click a file in the list on the left. Use **PgUp/PgDn** to step through the folder.
- Each Zeiss scene or Nikon XY position is opened on its own, chosen when the file opens.
- **Bruker / Prairie View** and other series with one file per image appear as one row in the list and open as one movie. Keep the .xml and VoltageRecording .csv files in the same folder: they hold the frame times and the stimulus signal.
- **Plain TIFF stacks** do not say whether their pages are Z sections or time points. In Calcium and Tracking, click **Read them as time points** at the top of the settings panel and type the seconds per frame. ZN Viewer remembers both for that file.
- ROIs and settings save themselves beside the image as `<image>.rois.json`. Copy that file with the image to keep your work.

## 3. Typical calcium-imaging workflow

1. **Mark the regions.** In **Regions**, draw ROIs with **Oval / Box / Freehand**. ROIs drawn in ZEN and saved in the CZI load automatically. **Find regions automatically** (optional, folded) searches for bright or responding spots, inside an area you draw if you like. Check what it finds.
2. **Use the processing bar.** The bar above the plot lists every step in the order it is applied: **Stimulus, Background, Reference, Trend, F₀, Responses**. Steps in use are highlighted. Click one to change it. While the plot is hidden, the bar sits in the Regions section.
   - **Stimulus:** the recorded signal that marks the stimulus, for example the Nikon analog output or the ZEN valve events. With several valves, also set the **Rest valve**.
   - **Background:** off, a background ROI (tick **bkg** beside an ROI drawn on empty tissue), or the 2nd-percentile pixel of each frame.
   - **Reference (optional, two or more channels):** divides by a channel that does not respond, such as tdTomato, in the same ROI. This cancels movement and focus changes that affect both channels. ΔF/F0 then becomes ΔR/R0.
   - **Trend (optional):** removes slow bleaching. **Check** shows the fit.
   - **F₀:** one window for the whole recording, or a separate F0 **before each stimulus**.
   - **Responses (optional):** see step 8.
3. **Name the valves (optional).** In **Signals ▾** above the plot, type a name beside each signal, such as NaCl, KCl or Water. The names appear on screen and are remembered for later files.
4. **Check the windows on the plot.** Gray bars marked F0 show the baseline frames, and colored bars show the response windows.
5. **Drift (optional).** If the tissue moves, click **Correct drift**: the ROIs then follow the measured shift of the whole field. The background ROI stays put unless you tick **incl. background**. ROIs that already follow their own cell keep their track unless you choose to replace it. Click the button again to undo; replaced tracks come back. Use **Follow moving cell** to track a single cell instead.
6. **Measure.** Click **Measure**. Choose **Full resolution** in Export for final numbers; Fast mode may average pixel blocks on very large movies.
7. **Look at the result.** The plot under the image offers:
   - **Overlaid**, **Stacked** or **Heat map** views. Rows follow the **Regions** order: draw order, name, peak, stimulus peak, or position along the tissue.
   - Scroll to zoom the time axis, and double-click to show the whole recording.
   - **⤢ Big** enlarges the plot.
   - **Pop out ↗** opens a separate plot window in the same theme, view and row order, with its own view menu and PNG/SVG export in the same colors.
8. **Responses per stimulus.** **Response matrix** gives, for every ROI and stimulus: local F0, peak, lowest and mean ΔF/F0, time to peak, signed area under the curve and onset latency. Optional settings, under **Responses** in the bar:
   - **Delay** moves the response window later, for example while the solution travels to the tissue. One value applies to all stimuli.
   - **Mark** flags increases, decreases or both. Set the smallest change (%), the SD multiple and how long it must last. With one ROI selected, the threshold is drawn as dashed lines, and a triangle shows where the response starts. This is a threshold, not a significance test. An onset time alone does not show that a cell responded: slow drift can also cross 3 SD, so set a minimum change that suits your data.
9. **Export.** In the **Export** tab:
   - Raw CSV: every ROI, channel and frame.
   - Responses CSV.
   - Batch CSV for a whole folder; it can resume where it stopped.

   Movies (**Save movie**) are MP4 for QuickTime, PowerPoint and Keynote, or AVI for Fiji.

   Every table comes with a `_processing.txt` record of the settings. Keep it with the data.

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

## 4. Appearance (Look tab)

- Theme: Dark, Midnight or Light.
- Accent color.
- Interface size: 90–125 %.
- Image background color.
- Curve width, ROI outline width, label size and color.
- Hiding labels that would overlap.

**Reset appearance** restores the defaults. None of these settings change any measurement.

## 5. Useful shortcuts

| Key | Action |
|---|---|
| ← → / ↑ ↓ | Previous/next time point / Z section |
| Space | Play |
| Ctrl/⌘ + wheel, + / − | Zoom the image |
| F | Fit to window |
| A | Auto contrast for all channels |
| 1–5 | Show/hide channel |
| R | Draw ROI |
| M | Measure |
| Ctrl/⌘ + Z | Undo ROI edit |
| F1 (Mac: ⌘/) | Full help, with search |

## 6. Good practice

- Measure on the original files. Bleach-corrected, 8-bit or JPEG exports are for display only.
- Check detected ROIs by eye before analysis, especially ROIs chosen because they respond.
- Report the ZN Viewer version and the settings from the `_processing.txt` file. See *ZN_Viewer_2.3_Methods_Citation.md*.

## 7. Troubleshooting

- **The app will not open on macOS:** right-click it and choose **Open**, or run `xattr -dr com.apple.quarantine "/Applications/ZN Viewer 2.3.app"`.
- **A huge movie is slow:** draw a search area first. The viewer then keeps only that area in memory, at finer resolution.
- **"Choose the file or folder in ZN Viewer first":** for safety the app only reads and writes inside folders you opened. Open the folder with File › Open folder.
