# Eddie Cavallin’s website

Open `index.html` in a browser to preview the site. The HTML, styles, icons, interactive figures, and saved record covers are local. This is a static HTML adaptation of [Academic Pages](https://github.com/academicpages/academicpages.github.io). GitHub Actions builds the site for GitHub Pages. The four saved records work without a Discogs token. No Ruby or Jekyll installation is needed.

## Editing the site

To change the wording on your Mac, choose **File → Open Folder…** in VS Code and select the unzipped website folder in Downloads. Open the HTML file for the page you want to change. Press **⌘F** and search for a few words from the page. Replace the text between the HTML tags, leaving the tags and link addresses in place.

For example, to edit `<p>I study protein folding.</p>`, replace only `I study protein folding.` To rename a link, edit the words between `<a href="…">` and `</a>`. To change its destination, edit the URL inside the quotes.

Press **⌘S** to save. Double-click `index.html` in Finder to preview the site, then refresh the browser with **⌘R** after each edit. The homepage summaries and full project descriptions are separate. Saving locally does not publish your changes.

### Which file to edit

- `index.html` contains the biography, illustrated research summaries, and awards and honors.
- `publications.html` groups articles, preprints, and the senior thesis separately.
- `research.html` forwards old bookmarks to the homepage research section or the corresponding project page. It also provides a project list for visitors without JavaScript.
- `rhinonet.html`, `dreamfold.html`, and `voxpocket.html` are standalone project pages. The homepage and publication titles link to them directly. Each page loads only its own figures.
- `about.html` contains the Personal page, including the featured records in display order. `shelf.js` refreshes their details from Discogs.
- `cv.html` displays the CV inside the site and offers links to open or download the original PDF. To update your CV, replace `Eddie-Cavallin-CV.pdf` in this folder, keeping the filename unchanged.
- The navigation and profile appear in each content page so they also work offline. Keep shared links and job titles consistent across the HTML files.
- `stylesheet.css` contains site adjustments to the bundled theme. `site.js` follows the device theme until a visitor selects light or dark mode.
- To publish an additional page, PDF, or image, include its path in `FILES` in `scripts/build_site.py`. Only the listed files and the generated record data are deployed.

## RhinoNet figures

`rhinonet-architecture.svg` is a vector export of the paper’s architecture diagram (`main_architecture_only.pdf`). The architecture figure opens in the site’s image viewer. Use the magnifier or click the image to zoom. Close the viewer with ×, Escape, or a click outside the image. Without JavaScript the link opens the original SVG. The home and research page thumbnails still use `rhino.png`.

The interactive figure follows the patient 21 example in [Figures 6 and A4 of the RhinoNet preprint](https://arxiv.org/html/2610.23898v1). The control and 5-FU endpoints are measured cultures in the decoder training set. The three intermediate cultures were withheld from decoder training. A and C are two replicates of the SN-38 condition. Play moves the orange dot between these samples. The fades compare populations and do not imply elapsed biological time or a correspondence between cells.

The overview uses the saved two-dimensional PHATE map (20 neighbors) of all 1,678 culture embeddings. The path was checked in the 32-dimensional latent space using a symmetrized, distance-weighted 20-nearest-neighbor graph. The shortest path runs through culture indices 440, 462, 480, 482 and 448. The measured cell counts are 742, 735, 585, 505 and 622. The held-out cell clouds match the ground truth in all three saved reconstruction runs.

All five stops compare measured cells with the first reconstruction from the seed 0 evaluation. The three held-out reconstructions come from the saved intermediate clouds. The original run saved the two training endpoints as plots and scores, so their cells were regenerated with the same 32-dimensional embeddings, decoder checkpoint and evaluation noise. The replay used five draws per culture in the original evaluation order (440, 448, 462, 480, 482), with the noise scaled by each measured culture’s standard deviation and shifted by its mean. Across all five cultures, the means and standard deviations of Earth mover’s distance and Chamfer distance agreed with the recorded values to within 0.000001. The transitions cross-fade the five pairs of populations. There are no extra decoder evaluations between stops.

For a common coordinate system across stops, the cell plots use a joint two-dimensional PHATE projection of 3,189 measured and 3,189 generated cells with all 44 features, five neighbors, 2,000 landmarks, metric MDS with SMACOF and seed 0. The view is rotated to fit the frame. Each marker has a single 32-color scale across both plots and all five stops, clipped to the pooled second and 98th percentiles.

`cultures.js` contains only display coordinates, indices for the highlighted branch and path, and binned color values. `phenoscape.js` handles the controls. No raw feature matrix, decoder or model weights are bundled.

## DreamFold figures

`dreamfold-architecture.jpg` is the full-resolution Figure 1 from the [DreamFold paper](https://doi.org/10.1002/pro.70794). The diagram and folding pathways link open in the same image viewer. The animation opens with a preview of Path I and plays from frame 0. The browser tab icon uses the same TrpCage backbone as the preview (Path I, frame 14), with thicker lines for legibility at small sizes.

The two TrpCage examples use models 0 through 30 from `inference_trajectories/trpcage/27.pdb` (Path I, collapse first) and `4.pdb` (Path II, helix first) in the [DreamFold data archive](https://doi.org/10.5281/zenodo.17369797) by Alan Ianeselli, Jewon Im, Eddie Cavallin and Mark B. Gerstein (2025). Both files continue through model 50. These examples illustrate the order of events reported in the [paper](https://doi.org/10.1002/pro.70794), which is also the source of the percentages. The original published figure is linked separately.

`trpcage.js` stores the 20 Cα positions per model in ångströms, centered and aligned between consecutive frames by rigid least-squares fitting, then rounded to 0.01 Å. `dreamfold.js` draws the backbone cartoon in the browser. Purple tracks the segment that forms the α-helix. The ribbon width is a visual cue based on local geometry. Between saved frames, the renderer interpolates coordinates and adjusts adjacent distances to keep the chain connected. Larger movements take longer to play. The frame numbers index saved models and do not measure physical time.

Use the arrow keys on the slider to visit individual saved frames. Switching paths preserves the slider position. If JavaScript is unavailable, the original figure remains visible.

## VoxPocket animation

The homepage links to `voxpocket.html`. The 15-second animation shows aldolase A (1ZAJ, chain A). Play the guided animation or select Protein, Grid, Prediction, Reference, or Overlap to inspect a single view. The bar follows the animation between views. Drag it to pause and scrub, or use the arrow keys on the slider to jump between views. Reset returns to the original overlap view. Each view has its own caption. The Dice score and color key summarize the overlap between the predicted and reference pockets. The animation illustrates one prediction from different angles. The camera moves while the underlying protein structure stays fixed.

`aldolase.js` contains the backbone, secondary structure, ligand and voxel data. `rotate.js` draws the protein, voxel grid, predicted pocket, reference pocket and overlap. The prediction threshold is 0.30. The homepage thumbnails and the fallback image for browsers without JavaScript use the original PyMOL renders.

## Discogs collection

This version uses [GitHub Pages with GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). The Personal page features four records and links to the [full Discogs collection](https://www.discogs.com/user/ecav22/collection). To change the selection or order, edit the release links and their contents inside `<div class="shelf">` in `about.html`. Keep the corresponding local artwork in `covers/`.

## Publishing

The [website](https://eddiecavallin.github.io/) is served from the [organization’s Pages repository](https://github.com/eddiecavallin/eddiecavallin.github.io). Push changes to `main` to publish them. In **Settings → Pages**, keep the source set to **GitHub Actions**. Under **Actions → Update Discogs and publish site**, check both the build and deploy jobs. Use **Run workflow** to rebuild manually.

The saved record shelf works without a secret. For optional live updates, add a Discogs personal access token as the repository Actions secret `DISCOGS_TOKEN`. Never commit the token. Uncomment the schedule in `.github/workflows/pages.yml` to refresh hourly.

**Privacy.** The public feed includes only the releases linked from the Personal page. The full collection link uses the visibility settings on Discogs. Each entry includes the release ID, title, artist, year, available country, label and cover link. Ratings, notes, dates added, prices and folder names are excluded. Visitors’ browsers may load cover images from Discogs.

## How updating works

- Add or remove a record in Discogs as usual. With the token configured, the workflow checks on default-branch pushes and manual runs, and at 17 minutes past each hour if the schedule is enabled. The page keeps the selection and order set in `about.html` when the collection changes. Scheduled runs and Pages caching can add a delay.
- GitHub runs `scripts/build_site.py`, which reads all pages and writes display fields to `_site/records.json`. Only the site files go into the deployment. Generated data is never committed to the repository.
- The Personal page reads that file on load. An open tab checks again every 15 minutes while visible. The original selection is available offline, with JavaScript disabled, or if the feed is unavailable or too old. A cover that cannot load falls back to local artwork when available.
- If a sync fails, the deployment stops and the previous site stays live. Check the failed build under Actions. For an authentication error, replace the repository secret and rerun the workflow. A missing workflow usually means the hidden `.github` folder was omitted or Actions is disabled.
- [GitHub may pause schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) after 60 days of inactivity in a public repository. Re-enable the workflow from the Actions tab if needed.

## Credits

Layout and base CSS adapted from [Academic Pages](https://github.com/academicpages/academicpages.github.io), a fork of [Minimal Mistakes](https://mmistakes.github.io/minimal-mistakes/). The bundled [stylesheet](https://academicpages.github.io/assets/css/main.css) has its source map reference removed. Its MIT notice is in `assets/academicpages/LICENSE.txt`. The project thumbnails retain the hover interaction from [Jon Barron’s template](https://github.com/jonbarron/jonbarron.github.io).

Icons from [Font Awesome Free 6.7.2](https://fontawesome.com/) by Fonticons, Inc., distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `assets/icons/LICENSE.txt`.

This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.
