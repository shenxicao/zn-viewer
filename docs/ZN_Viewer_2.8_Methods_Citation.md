# ZN Viewer 2.8 — How to cite it and text for Methods

This document is for manuscripts, theses and reviewer questions. The full technical description, with every formula and default, is in `ZN_Viewer_2.8_Methods_and_References.txt`, which is installed with the program. Before using the text below, check the version shown in Help (F1) and the settings in the `_record.txt` file written beside each export. Edit the wording to match what was actually done.

## 1. Citing the software

ZN Viewer is custom laboratory software with no publication of its own, so cite it as software with its version number. Suggested wording:

> Calcium imaging data were analysed with ZN Viewer v[version] (Cao S, Paredez A, Laursen W, and contributors; University of Washington; https://github.com/shenxicao/zn-viewer).

Reference list:

> Cao S, Paredez A, Laursen W. ZN Viewer: microscopy image viewer and fluorescence analysis. Version [version] (2027). https://doi.org/10.5281/zenodo.25735212

Most journals also ask for the following:

- **Code availability.** From version 2.8.8 each release is stored on Zenodo with its own DOI. The address https://doi.org/10.5281/zenodo.25735212 stands for all versions and lists them; version 2.8.8 is https://doi.org/10.5281/zenodo.25735213. Cite the DOI of the version you used. For an older version, name the version number and the address above.
- **AI assistance.** The program code was written with the help of an AI model (Claude, Anthropic) under the direction of the Paredez and Laursen laboratories, which specified and tested its behaviour. Word this according to the journal's policy on AI-generated code.
- **Processing disclosure.** List every step applied to published images, using sections 2 and 3 below.

*Before submission, confirm the author statement.*

## 2. Ready-to-use Methods text (calcium imaging)

Choose the sentences that apply and fill in the brackets.

**Data import.**
> Raw [Zeiss ZEN .czi / Nikon NIS-Elements .nd2 / Leica .lif / Bruker Prairie View OME-TIFF] files were read directly in ZN Viewer v2.8 without conversion or resampling. Frame times and stimulus signals ([valve events recorded by ZEN / analog output recorded by NIS-Elements / voltage recording saved by Prairie View]) were taken from the acquisition metadata. [Frame times were not stored in the file; an interval of [x] s per frame was entered.]

**Regions of interest.**
> [Sensilla/cells] were outlined as elliptical ROIs, either drawn manually or detected automatically from baseline fluorescence and stimulus-evoked responses, and all ROIs were checked by eye. ROI fluorescence F was the arithmetic mean of the raw pixel values whose centres fell inside each ROI, measured at full resolution in [channel, Z section]. [Pixels at the edge were weighted by the part inside the ROI, on a grid of 4 × 4 points per pixel.] [The pixel size, [x] µm, was entered by hand, because the file held none.]

**Background.**
> Background was subtracted frame by frame, using either the mean of a background ROI placed on non-responsive tissue or the 2nd percentile of all pixels in each frame. The 2nd percentile (linear interpolation between ranks) is computed on the whole frame before any cropping or binning.

**Motion correction (if used).**
> Lateral drift was corrected by rigid registration (refs. 13 and 14). Every frame was band-pass filtered and matched to an average picture of the movie by cross-correlation, computed with the Fourier transform and refined to 0.05 pixels; the average was rebuilt in three rounds. [n] frames without a clear match took their shift from the neighboring frames. Each ROI [except the background ROI] was measured on the original pixels at its position plus that frame's shift. The largest drift was [x] pixels.

**Automatic detection of active cells (if used).**
> Candidate cells were found on a correlation map (after ref. 15). Frames were averaged over about 0.5 s, the running mean over 30 s and the local mean around each pixel were subtracted, and only rises were kept. For each pixel, the variance over time of the mean of a disk of [r] µm radius was divided by the mean variance of the pixels in the disk, after removing what they share with the brightness of the whole field. Maxima at least [4] robust standard deviations above the median of the map and at least [1.2] radii apart were taken as cells and checked by eye.

**Following individual cells (if used).**
> Individual moving cells were followed by rigid template matching (translation[, rotation]) with normalized cross-correlation (refs. 2–4), and each ROI was measured at its per-frame position.

**Reference channel (if used).**
> To cancel movement and focus changes, the background-subtracted fluorescence of each ROI was divided by that of the calcium-insensitive [tdTomato] channel in the same ROI, and changes are given as ΔR/R0.

**ΔF/F0 and stimulus responses.**

> Traces are shown as ΔF/F0 with [a separate F0 for each stimulus, the mean of the resting frames within [5] s before its onset / one F0 for the whole recording, the mean of time points [a–b]].

> Fluorescence changes were expressed as ΔF/F0 = 100 × (F − F0)/F0. For each stimulus event, F0 was the mean of the immediately preceding resting period (up to [5] s), and the response window extended [3] s beyond the end of the stimulus. For each ROI and event, the following were calculated:
> - peak ΔF/F0 (the largest signed change in the response window);
> - time to peak;
> - signed area under the curve (trapezoidal rule);
> - onset latency: the first of [2] consecutive frames above [3] standard deviations of the baseline, measured from stimulus onset [plus a delay of [d] s for solution delivery, which also shifted the response window].
>
> [No bleaching correction was applied. / A bleaching trend was removed using a [rest-median / exponential / linear] fit to resting periods, as described in the software documentation.]

**Stimulus times entered by hand (if used).**
> Stimulus times were not stored in the image files and were entered from [the experiment log / the control software].

**Averaged trials (if used).**
> Repeated presentations of a stimulus were aligned to its onset and averaged. Each trial used the mean of its own pre-stimulus period as F0. Bands show ± SEM over [n trials / n regions from N animals].

**Add-ons (if used).**
> [Colocalization] was calculated with the ZN Viewer add-on [Two-channel colocalization] v[1.0.0] [as Pearson's correlation and Manders' M1 and M2 with Otsu thresholds]. Cite the references listed in the add-on and in its processing record.

**Responder classification (if used).**
> ROIs were classified as responders when ΔF/F0 [rose above / fell below] the larger of [x] % and [3] standard deviations of the baseline for at least [2] consecutive frames within the response window.

**Figures.**
> Display ranges were adjusted linearly and identically across the whole image. Traces are shown [overlaid / stacked on a common scale / as a heat map of ΔF/F0 per ROI]. Display settings do not affect the measured values.

**3D views (if used).**
> Confocal stacks were displayed in ZN Viewer v2.8 by GPU ray casting as [maximum-intensity projections / volume renderings]. [Autofluorescent material was hidden by its ratio between [channel A] and [channel B]; no values were subtracted.] [Objects were defined as touching voxels above a threshold of [x] ([Otsu's method / set by eye]). [Touching objects were separated by a watershed on the Euclidean distance transform [11, 12], where the neck was narrower than [70] % of the smaller part.]] 3D views were used for illustration, not for intensity measurements.

## 3. What to disclose

| Always state | Disclose if used | Do not |
|---|---|---|
| Software and version; ROI definition; channel and Z plane; background method; F0 definition and windows | Automatic ROI detection; drift correction or cell following (interpolated positions); bleaching-trend correction and its model; Fast (binned) measurements instead of full resolution | Measure intensities on bleach-corrected, 8-bit or JPEG exports |

General guidance on image processing and reporting: refs. 9 and 10.

## 4. References

1. Miura K (2020) Bleach correction ImageJ plugin for compensating the photobleaching of time-lapse sequences. *F1000Research* 9:1494. doi:10.12688/f1000research.27171.1
2. Zitová B, Flusser J (2003) Image registration methods: a survey. *Image and Vision Computing* 21(11):977–1000. doi:10.1016/S0262-8856(03)00137-9
3. Lewis JP (1995) Fast template matching. *Vision Interface 95*, pp. 120–123.
4. Matthews I, Ishikawa T, Baker S (2003) The template update problem. *Proceedings of the British Machine Vision Conference (BMVC 2003)*.
5. Chen H, Hughes DD, Chan TA, Sedat JW, Agard DA (1996) IVE (Image Visualization Environment): a software platform for all three-dimensional microscopy applications. *J Struct Biol* 116(1):56–60. doi:10.1006/jsbi.1996.0010
6. Schneider CA, Rasband WS, Eliceiri KW (2012) NIH Image to ImageJ: 25 years of image analysis. *Nat Methods* 9(7):671–675. doi:10.1038/nmeth.2089
7. Schindelin J, et al. (2012) Fiji: an open-source platform for biological-image analysis. *Nat Methods* 9(7):676–682. doi:10.1038/nmeth.2019
8. Wong B (2011) Points of view: Color blindness. *Nat Methods* 8(6):441. doi:10.1038/nmeth.1618
9. Rossner M, Yamada KM (2004) What's in a picture? The temptation of image manipulation. *J Cell Biol* 166(1):11–15. doi:10.1083/jcb.200406019
10. Schmied C, et al. (2024) Community-developed checklists for publishing images and image analyses. *Nat Methods* 21(2):170–181. doi:10.1038/s41592-023-01987-9
11. Felzenszwalb PF, Huttenlocher DP (2012) Distance transforms of sampled functions. *Theory of Computing* 8:415–428. doi:10.4086/toc.2012.v008a019
12. Vincent L, Soille P (1991) Watersheds in digital spaces: an efficient algorithm based on immersion simulations. *IEEE Trans Pattern Anal Mach Intell* 13(6):583–598. doi:10.1109/34.87344
13. Pnevmatikakis EA, Giovannucci A (2017) NoRMCorre: An online algorithm for piecewise rigid motion correction of calcium imaging data. *J Neurosci Methods* 291:83–94. doi:10.1016/j.jneumeth.2017.07.031
14. Pachitariu M, et al. (2016) Suite2p: beyond 10,000 neurons with standard two-photon microscopy. *bioRxiv* 061507. doi:10.1101/061507
15. Smith SL, Häusser M (2010) Parallel processing of visual space by neighboring neurons in mouse visual cortex. *Nat Neurosci* 13(9):1144–1149. doi:10.1038/nn.2620

The software's methods file records that these references were checked against PubMed or the publishers' pages. Check them again against the journal's reference style before submission.
