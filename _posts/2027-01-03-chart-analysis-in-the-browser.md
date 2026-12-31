---
layout: post
title: "How I Fit a Chart Layout Detector in the Browser, in Under 13 MB"
date: 2027-01-03 09:00:00+0900
permalink: /blog/2026/chart-analysis-in-the-browser/
thumbnail: assets/img/posts/chart-analysis-in-the-browser-thumbnail.png
og_image: /assets/img/posts/chart-analysis-in-the-browser-social.png
featured: false
tags: charts low-vision open-source AI
categories: projects
author: Yotam Sechayk
audio: /assets/audio/posts/2027-01-03-chart-analysis-in-the-browser.mp3
audio_note: "Synthetic narration"
giscus_comments: true
related_posts: true
related_publications: false
toc:
  beginning: true
  sidebar: left
bibliography: external_refs
description: "The On-Cursor Visual Context app can now find the axes and the legend of a chart you upload, right in the browser. Everything it needs for this is a download of just under 13 MB. I describe what I tried first, how a small model that never gets the image itself as input made this size possible, how well it does on real charts, and where it still fails."
_styles: >
  .post-figure {
    margin: 2.5rem 0;
  }
  .post-figure svg {
    display: block;
    width: 100%;
    height: auto;
    font-family: inherit;
  }
  .post-figure figcaption {
    margin-top: 0.75rem;
    font-size: 0.95rem;
    color: var(--global-text-color-light);
  }
  .post-figure .fig-desktop {
    display: block;
  }
  .post-figure .fig-mobile {
    display: none;
  }
  @media (max-width: 520px) {
    .post-figure .fig-desktop {
      display: none;
    }
    .post-figure .fig-mobile {
      display: block;
    }
  }
---

A chart spreads its meaning over the whole picture.
The bar I want to read is in one place, the numbers that give it a value are at the edge, and the legend that gives it a name is often in a corner.
I have albinism and low vision, and I read charts with magnification.
Once a chart is large enough for me to read, the axes and the legend are usually somewhere outside my view.

Our CHI 2026 paper {% cite sechayk2026visualcontext %} brings that context to the cursor.
With Dynamic Context, the nearest axis labels and the legend follow the pointer, so I can read a value without leaving the place I'm looking at.
You can [try it in your browser](https://visual-context.github.io/app/).

{% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-cursor.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A magnified area chart of girls' names in the app. The chart is dimmed except for a square around the cursor. Inside the square, crosshairs mark the cursor's position, a strip on the left shows the values 8,000 to 12,000, a strip at the bottom shows the years 2011 and 2012, and the legend with Amelia, Isla and Olivia sits in the top right corner." %}

<div class="caption">Dynamic Context on an uploaded chart. The strips with the values, the years and the legend are cut out of the chart and shown around the cursor. The app found all three by itself.</div>

However, the app can only bring the axes and the legend to the cursor if it knows where they are.
For the example charts, we had marked them in advance.
For a chart you upload, you had to draw three boxes yourself.

**The app now finds the axes and the legend on its own, inside the browser, so your chart is never sent to a server.**
Everything it needs for this is a download of just under 13 MB.
That includes a model that finds the text, a small model I trained to decide which text belongs to the axes and the legend, a model that reads the names of the axes, and the software that runs all three.

An earlier version needed about 275 MB just for the model that finds the text, so at first it wasn't small enough.
Even an established detector from NVIDIA, which scores about the same on real charts when it runs on a graphics card, would be a download of about 57 MB.
This post is about how I got it to fit, what I tried that didn't work, and where it still goes wrong.

## Three boxes, and no server

The task sounds small.
Given a picture of a chart, return up to three boxes: one around the labels of the horizontal axis, one around the labels of the vertical axis, and one around the legend.
If a part doesn't exist, the answer has to be "none", because a pie chart has no axes and many charts have no legend.

{% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-dialog.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The upload dialog of the app, titled Mark the chart's axes and legend. A button reads Detect automatically, next to a menu set to Accurate. A message says that the horizontal axis, vertical axis and legend were found and asks to check the boxes. Below, the chart has a red box around the vertical axis labels, a blue box around the years and a green box around the legend. The blue box is selected and has eight small handles for changing its size." %}

<div class="caption">The upload dialog after pressing "Detect automatically". Any box can be moved, resized or redrawn by hand.</div>

The limits came from where the app lives.
It is a static page on GitHub Pages, which can't run a large model for its visitors, and I didn't want people to upload their charts to a service just to be able to read them.
Everything therefore has to be small enough to download, and fast enough to run on an ordinary computer without a graphics card.

## Asking a model that already exists

The obvious first attempt was to take an existing model and ask it where the axes and the legend are.
Many recent models accept a question in words and answer with a box.
I tried 16 of them, including Florence-2 {% cite xiao2023florence2 --file external_refs %}, OWLv2 {% cite minderer2023owlv2 --file external_refs %} and several small vision-language models, on 90 charts.

No model got all three parts right on more than 6% of the charts.
Five of the 90 charts have no axes and no legend, so a model that never finds anything also gets 6%.

The failure had a useful side, though.
Florence-2 could not tell me which text was the axis, but it was very good at finding the text.
When I passed its text boxes to a set of simple rules, 67% of the charts came out right.
With a much smaller text detector and the same rules, it was 78%.

| Approach                                    | Size   | All parts right |
| ------------------------------------------- | ------ | --------------- |
| Best of 16 models, asked for the parts      | varies | 6%              |
| Florence-2 finds the text, rules decide     | 275 MB | 67%             |
| Small detector finds the text, rules decide | 10 MB  | 78%             |

<div class="caption">Results on the same 90 charts. The sizes are approximate downloads. Some of the charts were also used to develop the rules, so 78% is an optimistic number.</div>

Existing models can already find the text in a chart, so **what I still needed was a way to decide which text belongs to the axes and which to the legend.**
Florence-2 was also too slow for this, at about 20 seconds per chart without a graphics card.

## Reading the layout with rules

People had worked on this long before the current models.
ReVision {% cite savva2011revision --file external_refs %} recovered data from pictures of charts in 2011.
FigureSeer {% cite siegel2016figureseer --file external_refs %} used the regular layout of axes and legends to read figures in research papers.
Poco and Heer {% cite poco2017reverse --file external_refs %} first find the text in a chart, then give each piece a role, and work out the axes and the legend from there.

That last idea fits the browser well, because each step can be small.
The app therefore splits the work into three parts.
A **text detector** finds where there is text, without reading it.
Then **rules**, or later a small model, decide what each piece of text is for.
At the end, a **text reader** reads only the names of the axes, so that the app can show them at the cursor.

For the first part I used the smallest detector of the PaddleOCR project {% cite cui2025paddleocr --file external_refs %}, a file of 1.8 MB.
Then came rules that say what an axis looks like.
Its labels line up. They are evenly spaced, they span the chart, and they all face the same thing at the same distance.

To learn which of these rules matter, I switched them off one at a time.

<figure class="post-figure" id="fig-cues">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-cues-d" viewBox="0 0 760 308" role="img" aria-labelledby="fig-cues-d-title fig-cues-d-desc" focusable="false">
<title id="fig-cues-d-title">What each rule is worth.</title>
<desc id="fig-cues-d-desc">Bar chart of the points lost when one rule is switched off: Cutting lines of text into labels 12.0, The option to say “no such axis” 11.3, Labels span the chart 10.0, Labels face the same thing 8.7, Labels sit near the picture’s edge 6.7, An axis line runs beside them 4.0, Labels are evenly spaced 3.3.</desc>
<style>
#fig-cues { --global-theme-color: #0b72c4; --global-bg-color-accent: #ececec; --c-v: #a61e4d; --c-h: #1864ab; --c-l: #1e7a36; }
html[data-theme="dark"] #fig-cues { --global-theme-color: #6bb8f5; --global-bg-color-accent: #2f2f31; --c-v: #f58ab0; --c-h: #7cbcf5; --c-l: #7ed492; }
#fig-cues .bg { fill: var(--global-bg-color); }
#fig-cues .t { fill: var(--global-text-color); font-size: 17px; }
#fig-cues .v { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-cues .bar { fill: var(--global-theme-color); }
#fig-cues .base { stroke: var(--global-divider-color); stroke-width: 1; }
</style>
<rect class="bg" x="0" y="0" width="760" height="308" />
<text class="t" x="308" y="36" text-anchor="end">Cutting lines of text into labels</text>
<path class="bar" d="M322,19 H694 a4,4 0 0 1 4,4 V37 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="706" y="36">12.0</text>
<text class="t" x="308" y="78" text-anchor="end">The option to say “no such axis”</text>
<path class="bar" d="M322,61 H672.1 a4,4 0 0 1 4,4 V79 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="684.1" y="78">11.3</text>
<text class="t" x="308" y="120" text-anchor="end">Labels span the chart</text>
<path class="bar" d="M322,103 H631.3 a4,4 0 0 1 4,4 V121 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="643.3" y="120">10.0</text>
<text class="t" x="308" y="162" text-anchor="end">Labels face the same thing</text>
<path class="bar" d="M322,145 H590.6 a4,4 0 0 1 4,4 V163 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="602.6" y="162">8.7</text>
<text class="t" x="308" y="204" text-anchor="end">Labels sit near the picture’s edge</text>
<path class="bar" d="M322,187 H527.9 a4,4 0 0 1 4,4 V205 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="539.9" y="204">6.7</text>
<text class="t" x="308" y="246" text-anchor="end">An axis line runs beside them</text>
<path class="bar" d="M322,229 H443.3 a4,4 0 0 1 4,4 V247 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="455.3" y="246">4.0</text>
<text class="t" x="308" y="288" text-anchor="end">Labels are evenly spaced</text>
<path class="bar" d="M322,271 H421.4 a4,4 0 0 1 4,4 V289 a4,4 0 0 1 -4,4 H322 Z" />
<text class="v" x="433.4" y="288">3.3</text>
<line class="base" x1="322" y1="10" x2="322" y2="304" />
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-cues-m" viewBox="0 0 340 448" role="img" aria-labelledby="fig-cues-m-title fig-cues-m-desc" focusable="false">
<title id="fig-cues-m-title">What each rule is worth.</title>
<desc id="fig-cues-m-desc">Bar chart of the points lost when one rule is switched off: Cutting lines of text into labels 12.0, The option to say “no such axis” 11.3, Labels span the chart 10.0, Labels face the same thing 8.7, Labels sit near the picture’s edge 6.7, An axis line runs beside them 4.0, Labels are evenly spaced 3.3.</desc>
<rect class="bg" x="0" y="0" width="340" height="448" />
<text class="t" x="8" y="30" text-anchor="start">Cutting lines of text into labels</text>
<path class="bar" d="M8,38 H274 a4,4 0 0 1 4,4 V56 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="286" y="55">12.0</text>
<text class="t" x="8" y="92" text-anchor="start">The option to say “no such axis”</text>
<path class="bar" d="M8,100 H258.2 a4,4 0 0 1 4,4 V118 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="270.2" y="117">11.3</text>
<text class="t" x="8" y="154" text-anchor="start">Labels span the chart</text>
<path class="bar" d="M8,162 H229 a4,4 0 0 1 4,4 V180 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="241" y="179">10.0</text>
<text class="t" x="8" y="216" text-anchor="start">Labels face the same thing</text>
<path class="bar" d="M8,224 H199.8 a4,4 0 0 1 4,4 V242 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="211.8" y="241">8.7</text>
<text class="t" x="8" y="278" text-anchor="start">Labels sit near the picture’s edge</text>
<path class="bar" d="M8,286 H154.8 a4,4 0 0 1 4,4 V304 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="166.8" y="303">6.7</text>
<text class="t" x="8" y="340" text-anchor="start">An axis line runs beside them</text>
<path class="bar" d="M8,348 H94 a4,4 0 0 1 4,4 V366 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="106" y="365">4.0</text>
<text class="t" x="8" y="402" text-anchor="start">Labels are evenly spaced</text>
<path class="bar" d="M8,410 H78.2 a4,4 0 0 1 4,4 V428 a4,4 0 0 1 -4,4 H8 Z" />
<text class="v" x="90.2" y="427">3.3</text>
<line class="base" x1="8" y1="10" x2="8" y2="444" />
</svg>
<figcaption>Percentage points lost when one rule is switched off and the rest are kept, on 150 real charts. The full set of rules got 82.0% of these charts right. The rules were designed on the same charts, so the numbers show which rules matter and not how well they do on new charts.</figcaption>
</figure>

The rule that mattered most cuts a line of text into separate labels.
A text detector often returns a whole legend, such as "■ 2013 ■ 2014 ■ 2015", as a single line of text.
Unless that line is cut into its entries, there is no legend to find.

The second most valuable rule is the option to say no.
Without it, the method finds the best axis in every chart, including the charts that have none.

The rules had a ceiling, however.
On 80 charts from scientific papers, I replaced the text detector's boxes with perfect ones.
The share of correct charts rose only from 70% to 75%.
Most of the remaining errors came from the rules themselves, and a new rule often covered only one more layout.

## Changing how I scored the results

Boxes are usually compared by overlap, which is the area two boxes share divided by the area they cover together.
A strip of axis labels is long and very thin, so a few extra pixels in height change its overlap a lot.
The app, however, adds a margin of 8 pixels around each axis strip before it shows it, so a box that is a few pixels too small can still show every label in full.

<figure class="post-figure" id="fig-overlap">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-overlap-d" viewBox="0 0 760 390" role="img" aria-labelledby="fig-overlap-d-title fig-overlap-d-desc" focusable="false">
<title id="fig-overlap-d-title">Two made-up answers, and what the app would show for each.</title>
<desc id="fig-overlap-d-desc">On the left, a box is taller than a row of year labels. It overlaps the labels by only 37 percent, but the app would show every year in full. On the right, a box covers the upper part of slanted month names. It overlaps them by 57 percent, but the app would cut the longer names off.</desc>
<style>
#fig-overlap { --global-theme-color: #0b72c4; --global-bg-color-accent: #ececec; --c-v: #a61e4d; --c-h: #1864ab; --c-l: #1e7a36; }
html[data-theme="dark"] #fig-overlap { --global-theme-color: #6bb8f5; --global-bg-color-accent: #2f2f31; --c-v: #f58ab0; --c-h: #7cbcf5; --c-l: #7ed492; }
#fig-overlap .bg { fill: var(--global-bg-color); }
#fig-overlap .h { fill: var(--global-text-color); font-size: 20px; font-weight: 700; }
#fig-overlap .t { fill: var(--global-text-color); font-size: 17px; }
#fig-overlap .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-overlap .yr { fill: var(--global-text-color); font-size: 26px; font-weight: 600; }
#fig-overlap .mo { fill: var(--global-text-color); font-size: 25px; font-weight: 600; }
#fig-overlap .ax { stroke: var(--global-text-color-light); stroke-width: 2; }
#fig-overlap .box { fill: var(--global-theme-color); fill-opacity: 0.12; stroke: var(--global-theme-color); stroke-width: 3; }
#fig-overlap .crop { fill: var(--global-bg-color-accent); stroke: var(--global-text-color-light); stroke-width: 1.5; }
</style>
<rect class="bg" x="0" y="0" width="760" height="390" /><text class="h" x="8" y="24">Overlap 37%</text>
<text class="t" x="8" y="48">Usually counted as wrong</text>
<line class="ax" x1="8" y1="114" x2="358" y2="114" /><text class="yr" x="51.8" y="143" text-anchor="middle">2011</text><text class="yr" x="139.2" y="143" text-anchor="middle">2012</text><text class="yr" x="226.8" y="143" text-anchor="middle">2013</text><text class="yr" x="314.2" y="143" text-anchor="middle">2014</text><rect class="box" x="8" y="108" width="350" height="51" />
<text class="t" x="8" y="238">What the app would show</text>
<clipPath id="fig-overlap-c1"><rect x="8" y="252" width="350" height="67" /></clipPath><rect class="crop" x="8" y="252" width="350" height="67" /><g clip-path="url(#fig-overlap-c1)"><text class="yr" x="51.8" y="295" text-anchor="middle">2011</text><text class="yr" x="139.2" y="295" text-anchor="middle">2012</text><text class="yr" x="226.8" y="295" text-anchor="middle">2013</text><text class="yr" x="314.2" y="295" text-anchor="middle">2014</text></g>
<text class="b" x="8" y="374">Every label is complete</text><text class="h" x="402" y="24">Overlap 57%</text>
<text class="t" x="402" y="48">Usually counted as right</text>
<line class="ax" x1="402" y1="64" x2="752" y2="64" /><text class="mo" transform="translate(406,90) rotate(48)">August</text><text class="mo" transform="translate(469.5,90) rotate(48)">September</text><text class="mo" transform="translate(533,90) rotate(48)">October</text><text class="mo" transform="translate(596.5,90) rotate(48)">November</text><text class="mo" transform="translate(660,90) rotate(48)">December</text><rect class="box" x="402" y="74" width="350" height="74" />
<text class="t" x="402" y="238">What the app would show</text>
<clipPath id="fig-overlap-c2"><rect x="402" y="252" width="350" height="90" /></clipPath><rect class="crop" x="402" y="252" width="350" height="90" /><g clip-path="url(#fig-overlap-c2)"><text class="mo" transform="translate(406,276) rotate(48)">August</text><text class="mo" transform="translate(469.5,276) rotate(48)">September</text><text class="mo" transform="translate(533,276) rotate(48)">October</text><text class="mo" transform="translate(596.5,276) rotate(48)">November</text><text class="mo" transform="translate(660,276) rotate(48)">December</text></g>
<text class="b" x="402" y="374">The month names are cut off</text>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-overlap-m" viewBox="0 0 340 800" role="img" aria-labelledby="fig-overlap-m-title fig-overlap-m-desc" focusable="false">
<title id="fig-overlap-m-title">Two made-up answers, and what the app would show for each.</title>
<desc id="fig-overlap-m-desc">On the left, a box is taller than a row of year labels. It overlaps the labels by only 37 percent, but the app would show every year in full. On the right, a box covers the upper part of slanted month names. It overlaps them by 57 percent, but the app would cut the longer names off.</desc>
<rect class="bg" x="0" y="0" width="340" height="800" /><text class="h" x="4" y="24">Overlap 37%</text>
<text class="t" x="4" y="48">Usually counted as wrong</text>
<line class="ax" x1="4" y1="114" x2="334" y2="114" /><text class="yr" x="45.2" y="143" text-anchor="middle">2011</text><text class="yr" x="127.8" y="143" text-anchor="middle">2012</text><text class="yr" x="210.2" y="143" text-anchor="middle">2013</text><text class="yr" x="292.8" y="143" text-anchor="middle">2014</text><rect class="box" x="4" y="108" width="330" height="51" />
<text class="t" x="4" y="238">What the app would show</text>
<clipPath id="fig-overlap-c3"><rect x="4" y="252" width="330" height="67" /></clipPath><rect class="crop" x="4" y="252" width="330" height="67" /><g clip-path="url(#fig-overlap-c3)"><text class="yr" x="45.2" y="295" text-anchor="middle">2011</text><text class="yr" x="127.8" y="295" text-anchor="middle">2012</text><text class="yr" x="210.2" y="295" text-anchor="middle">2013</text><text class="yr" x="292.8" y="295" text-anchor="middle">2014</text></g>
<text class="b" x="4" y="374">Every label is complete</text><text class="h" x="4" y="430">Overlap 57%</text>
<text class="t" x="4" y="454">Usually counted as right</text>
<line class="ax" x1="4" y1="470" x2="334" y2="470" /><text class="mo" transform="translate(8,496) rotate(48)">August</text><text class="mo" transform="translate(66.5,496) rotate(48)">September</text><text class="mo" transform="translate(125,496) rotate(48)">October</text><text class="mo" transform="translate(183.5,496) rotate(48)">November</text><text class="mo" transform="translate(242,496) rotate(48)">December</text><rect class="box" x="4" y="480" width="330" height="74" />
<text class="t" x="4" y="644">What the app would show</text>
<clipPath id="fig-overlap-c4"><rect x="4" y="658" width="330" height="90" /></clipPath><rect class="crop" x="4" y="658" width="330" height="90" /><g clip-path="url(#fig-overlap-c4)"><text class="mo" transform="translate(8,682) rotate(48)">August</text><text class="mo" transform="translate(66.5,682) rotate(48)">September</text><text class="mo" transform="translate(125,682) rotate(48)">October</text><text class="mo" transform="translate(183.5,682) rotate(48)">November</text><text class="mo" transform="translate(242,682) rotate(48)">December</text></g>
<text class="b" x="4" y="780">The month names are cut off</text>
</svg>
<figcaption>Two answers I made up to show the problem. A common cut-off for a correct box is an overlap of 50%. By that rule the answer for the years is wrong and the one for the months is correct, although only the years are complete at the cursor.</figcaption>
</figure>

My own first rules for scoring had a similar problem, because they judged boxes almost to the pixel and ignored that margin.
I replaced them with one question: if the app used these boxes, would it show the right labels, complete, wherever the cursor is?
A chart counts as right only if this holds for all of its parts, and if the app shows nothing for the parts that don't exist.

The new score gave a different ranking.
On the same 189 charts, with the same predictions, a large detector went from 14.3 points behind my rules to 8.5 points ahead of them.
**Its boxes would have shown people the right labels on more of the charts all along,** and the old score hid that.

## A small model that never sees the picture

The rules already reduced a chart to a set of text boxes and measured things about them.
What if a model learned the decision, and only the decision?

This is the method the app calls "Accurate".
You can step through it on one of the app's example charts.

<figure class="post-figure" id="fig-steps">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-steps-d" viewBox="0 0 1345 1112" role="img" aria-labelledby="fig-steps-d-title fig-steps-d-desc" focusable="false">
<title id="fig-steps-d-title">How the app finds the axes and the legend of one chart.</title>
<desc id="fig-steps-d-desc">A stacked area chart of three girls' names from 2009 to 2014. Each of its 22 pieces of text has a box around it. Three larger boxes mark the vertical axis labels on the left, the horizontal axis labels at the bottom, and the legend at the top right.</desc>
<style>
#fig-steps { --global-theme-color: #0b72c4; --global-bg-color-accent: #ececec; --c-v: #a61e4d; --c-h: #1864ab; --c-l: #1e7a36; }
html[data-theme="dark"] #fig-steps { --global-theme-color: #6bb8f5; --global-bg-color-accent: #2f2f31; --c-v: #f58ab0; --c-h: #7cbcf5; --c-l: #7ed492; }
#fig-steps .grid { stroke: var(--global-divider-color); stroke-opacity: 0.35; stroke-width: 1.5; }
#fig-steps .axis { fill: none; stroke: var(--global-text-color); stroke-width: 3; }
#fig-steps .s1 { fill: #2f7fc1; fill-opacity: 0.6; }
#fig-steps .s2 { fill: #2f7fc1; fill-opacity: 0.32; }
#fig-steps .s3 { fill: #2f7fc1; fill-opacity: 0.12; }
#fig-steps text { fill: var(--global-text-color); }
#fig-steps .tick { font-size: 29px; font-weight: 600; }
#fig-steps .lg { font-size: 29px; font-weight: 600; }
#fig-steps .name { font-size: 34px; font-weight: 700; }
#fig-steps .cap { font-size: 27px; font-weight: 700; }
#fig-steps .call { font-weight: 700; paint-order: stroke; stroke: var(--global-bg-color); stroke-width: 10px; stroke-linejoin: round; }
#fig-steps .found { fill: none; stroke: var(--global-text-color); stroke-width: 3; }
#fig-steps .only { fill: var(--global-text-color); fill-opacity: 0.22; stroke: var(--global-text-color); stroke-width: 3; }
#fig-steps .sample { fill: var(--global-theme-color); }
#fig-steps .r-yl { fill: var(--c-v); fill-opacity: 0.2; stroke: var(--c-v); stroke-width: 4; }
#fig-steps .r-xl { fill: var(--c-h); fill-opacity: 0.2; stroke: var(--c-h); stroke-width: 4; }
#fig-steps .r-leg { fill: var(--c-l); fill-opacity: 0.2; stroke: var(--c-l); stroke-width: 4; }
#fig-steps .r-ttl { fill: none; stroke: var(--global-text-color-light); stroke-width: 4; stroke-dasharray: 2 8; stroke-linecap: round; }
#fig-steps .part { fill-opacity: 0.12; stroke-width: 7; }
#fig-steps .p-v { fill: var(--c-v); stroke: var(--c-v); }
#fig-steps .p-h { fill: var(--c-h); stroke: var(--c-h); }
#fig-steps .p-l { fill: var(--c-l); stroke: var(--c-l); }
#fig-steps .c-v { fill: var(--c-v); }
#fig-steps .c-h { fill: var(--c-h); }
#fig-steps .c-l { fill: var(--c-l); }
#fig-steps .chipt { fill: var(--global-bg-color); font-weight: 700; }
#fig-steps:not([data-step]) .l-model, #fig-steps:not([data-step]) .l-roles { display: none; }
#fig-steps[data-step] svg g[class^="l-"] { display: none; }
#fig-steps[data-step="1"] .l-chart, #fig-steps[data-step="2"] .l-chart, #fig-steps[data-step="2"] .l-text, #fig-steps[data-step="3"] .l-model, #fig-steps[data-step="4"] .l-roles, #fig-steps[data-step="4"] .l-chart, #fig-steps[data-step="5"] .l-chart, #fig-steps[data-step="5"] .l-boxes { display: inline !important; }
#fig-steps .steps-ui { margin-top: 1rem; }
#fig-steps .steps-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
#fig-steps .steps-row button { min-height: 44px; min-width: 44px; padding: 0.4rem 0.9rem; font: inherit; color: var(--global-text-color); background: var(--global-bg-color); border: 2px solid var(--global-text-color-light); border-radius: 6px; cursor: pointer; }
#fig-steps .steps-row button[aria-pressed="true"] { background: var(--global-theme-color); color: var(--global-bg-color); border-color: var(--global-theme-color); font-weight: 700; }
#fig-steps .steps-row button:focus-visible { outline: 3px solid var(--global-text-color); outline-offset: 2px; }
#fig-steps .steps-say { margin: 0.75rem 0 0; min-height: 4.5em; }
</style>
<g class="l-chart">
<line class="grid" x1="178" y1="1006" x2="1108" y2="1006" />
<line class="grid" x1="178" y1="908.7" x2="1108" y2="908.7" />
<line class="grid" x1="178" y1="811.5" x2="1108" y2="811.5" />
<line class="grid" x1="178" y1="714.2" x2="1108" y2="714.2" />
<line class="grid" x1="178" y1="616.9" x2="1108" y2="616.9" />
<line class="grid" x1="178" y1="519.7" x2="1108" y2="519.7" />
<line class="grid" x1="178" y1="422.4" x2="1108" y2="422.4" />
<line class="grid" x1="178" y1="325.1" x2="1108" y2="325.1" />
<line class="grid" x1="178" y1="227.8" x2="1108" y2="227.8" />
<line class="grid" x1="178" y1="130.6" x2="1108" y2="130.6" />
<line class="grid" x1="178" y1="82" x2="178" y2="1006" />
<line class="grid" x1="364" y1="82" x2="364" y2="1006" />
<line class="grid" x1="550" y1="82" x2="550" y2="1006" />
<line class="grid" x1="736" y1="82" x2="736" y2="1006" />
<line class="grid" x1="922" y1="82" x2="922" y2="1006" />
<line class="grid" x1="1108" y1="82" x2="1108" y2="1006" />
<path class="s1" d="M178,829 L364,800 L550,760 L736,662 L922,735 L1108,747 L1108,1006 L922,1006 L736,1006 L550,1006 L364,1006 L178,1006 Z" />
<path class="s2" d="M178,737 L364,685 L550,622 L736,492 L922,564 L1108,552 L1108,747 L922,735 L736,662 L550,760 L364,800 L178,829 Z" />
<path class="s3" d="M178,483 L364,428 L550,381 L736,270 L922,340 L1108,322 L1108,552 L922,564 L736,492 L550,622 L364,685 L178,737 Z" />
<path class="axis" d="M178,82 V1006 H1108" />
<text class="tick" x="160" y="1016" text-anchor="end" textLength="15" lengthAdjust="spacingAndGlyphs">0</text>
<text class="tick" x="160" y="918.7" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">2,000</text>
<text class="tick" x="160" y="821.5" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">4,000</text>
<text class="tick" x="160" y="724.2" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">6,000</text>
<text class="tick" x="160" y="626.9" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">8,000</text>
<text class="tick" x="160" y="529.7" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">10,000</text>
<text class="tick" x="160" y="432.4" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">12,000</text>
<text class="tick" x="160" y="335.1" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">14,000</text>
<text class="tick" x="160" y="237.8" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">16,000</text>
<text class="tick" x="160" y="140.6" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">18,000</text>
<text class="tick" x="178" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2009</text>
<text class="tick" x="364" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2010</text>
<text class="tick" x="550" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2011</text>
<text class="tick" x="736" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2012</text>
<text class="tick" x="922" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2013</text>
<text class="tick" x="1108" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2014</text>
<text class="name" x="643" y="40" text-anchor="middle" textLength="598" lengthAdjust="spacingAndGlyphs">Popular Girls' Names in the U.K.</text>
<text class="name" x="643" y="1091" text-anchor="middle">Year</text>
<text class="name" transform="translate(37,543) rotate(-90)" text-anchor="middle" textLength="255" lengthAdjust="spacingAndGlyphs">Number of Girls</text>
<rect class="s1" x="1183" y="102" width="42" height="15" /><text class="lg" x="1242" y="119" textLength="79" lengthAdjust="spacingAndGlyphs">Amelia</text>
<rect class="s2" x="1183" y="147" width="42" height="15" /><text class="lg" x="1242" y="164" textLength="40" lengthAdjust="spacingAndGlyphs">Isla</text>
<rect class="s3" x="1183" y="192" width="42" height="15" /><text class="lg" x="1242" y="209" textLength="65" lengthAdjust="spacingAndGlyphs">Olivia</text>
</g>
<g class="l-text">
<rect class="found" x="339" y="10" width="608" height="36" rx="3" />
<rect class="found" x="1237" y="96" width="89" height="26" rx="3" />
<rect class="found" x="62" y="116" width="103" height="33" rx="3" />
<rect class="found" x="1238" y="141" width="49" height="26" rx="3" />
<rect class="found" x="1237" y="186" width="75" height="26" rx="3" />
<rect class="found" x="62" y="214" width="103" height="32" rx="3" />
<rect class="found" x="62" y="311" width="103" height="32" rx="3" />
<rect class="found" x="62" y="408" width="103" height="33" rx="3" />
<rect class="found" x="10" y="411" width="33" height="265" rx="3" />
<rect class="found" x="62" y="505" width="103" height="33" rx="3" />
<rect class="found" x="78" y="603" width="87" height="32" rx="3" />
<rect class="found" x="78" y="700" width="87" height="33" rx="3" />
<rect class="found" x="77" y="797" width="88" height="33" rx="3" />
<rect class="found" x="78" y="894" width="87" height="33" rx="3" />
<rect class="found" x="139" y="992" width="26" height="29" rx="3" />
<rect class="found" x="698" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="884" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="140" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="326" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="512" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="1070" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="602" y="1064" width="83" height="33" rx="3" />
</g>
<g class="l-model">
<rect class="only" x="341" y="12" width="604" height="32" rx="3" />
<rect class="only" x="1239" y="98" width="85" height="22" rx="3" />
<rect class="only" x="64" y="118" width="99" height="29" rx="3" />
<rect class="only" x="1240" y="143" width="45" height="22" rx="3" />
<rect class="only" x="1239" y="188" width="71" height="22" rx="3" />
<rect class="only" x="64" y="216" width="99" height="28" rx="3" />
<rect class="only" x="64" y="313" width="99" height="28" rx="3" />
<rect class="only" x="64" y="410" width="99" height="29" rx="3" />
<rect class="only" x="12" y="413" width="29" height="261" rx="3" />
<rect class="only" x="64" y="507" width="99" height="29" rx="3" />
<rect class="only" x="80" y="605" width="83" height="28" rx="3" />
<rect class="only" x="80" y="702" width="83" height="29" rx="3" />
<rect class="only" x="79" y="799" width="84" height="29" rx="3" />
<rect class="only" x="80" y="896" width="83" height="29" rx="3" />
<rect class="only" x="141" y="994" width="22" height="25" rx="3" />
<rect class="only" x="700" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="886" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="142" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="328" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="514" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="1072" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="604" y="1066" width="79" height="29" rx="3" />
<rect class="sample" x="1180" y="99" width="49" height="21" rx="2" />
<rect class="sample" x="1180" y="144" width="48" height="21" rx="2" />
<text class="call" x="643" y="480" text-anchor="middle" font-size="31">22 boxes with 72 numbers each.</text><text class="call" x="643" y="522" text-anchor="middle" font-size="31">The model never gets the picture.</text><text class="call" x="1160" y="262" text-anchor="start" font-size="31">2 colour</text><text class="call" x="1160" y="298" text-anchor="start" font-size="31">samples</text>
</g>
<g class="l-roles">
<rect class="r-ttl" x="338" y="9" width="610" height="38" rx="4" />
<rect class="r-leg" x="1236" y="95" width="91" height="28" rx="4" />
<rect class="r-yl" x="61" y="115" width="105" height="35" rx="4" />
<rect class="r-leg" x="1237" y="140" width="51" height="28" rx="4" />
<rect class="r-leg" x="1236" y="185" width="77" height="28" rx="4" />
<rect class="r-yl" x="61" y="213" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="310" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="407" width="105" height="35" rx="4" />
<rect class="r-ttl" x="9" y="410" width="35" height="267" rx="4" />
<rect class="r-yl" x="61" y="504" width="105" height="35" rx="4" />
<rect class="r-yl" x="77" y="602" width="89" height="34" rx="4" />
<rect class="r-yl" x="77" y="699" width="89" height="35" rx="4" />
<rect class="r-yl" x="76" y="796" width="90" height="35" rx="4" />
<rect class="r-yl" x="77" y="893" width="89" height="35" rx="4" />
<rect class="r-yl" x="138" y="991" width="28" height="31" rx="4" />
<rect class="r-xl" x="697" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="883" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="139" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="325" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="511" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="1069" y="1018" width="79" height="31" rx="4" />
<rect class="r-ttl" x="601" y="1063" width="85" height="35" rx="4" />
<text class="call" x="186" y="78" text-anchor="start" font-size="31">10 vertical axis labels</text><text class="call" x="712" y="1094" text-anchor="start" font-size="31">6 horizontal axis labels</text><text class="call" x="1160" y="262" text-anchor="start" font-size="31">3 legend</text><text class="call" x="1160" y="298" text-anchor="start" font-size="31">entries</text><text class="call" x="956" y="40" text-anchor="start" font-size="31">chart title</text><text class="call" x="588" y="1092" text-anchor="end" font-size="31">axis name</text>
</g>
<g class="l-boxes">
<rect class="part p-h" x="136.9" y="1015.9" width="1013.2" height="35.2" rx="4" />
<rect class="part p-v" x="58.9" y="112.9" width="109.2" height="911.2" rx="4" />
<rect class="part p-l" x="1156.6" y="89.7" width="188.4" height="128.7" rx="4" />
<rect class="chip c-v" x="190" y="118" width="230" height="44" rx="6" /><text class="chipt" x="305.0" y="150" text-anchor="middle" font-size="31">Vertical axis</text><rect class="chip c-h" x="760" y="960" width="270" height="44" rx="6" /><text class="chipt" x="895.0" y="992" text-anchor="middle" font-size="31">Horizontal axis</text><rect class="chip c-l" x="1200" y="228" width="140" height="44" rx="6" /><text class="chipt" x="1270.0" y="260" text-anchor="middle" font-size="31">Legend</text>
</g>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-steps-m" viewBox="0 0 527 660" role="img" aria-labelledby="fig-steps-m-title fig-steps-m-desc" focusable="false">
<title id="fig-steps-m-title">How the app finds the axes and the legend of one chart.</title>
<desc id="fig-steps-m-desc">A stacked area chart of three girls' names from 2009 to 2014. Each of its 22 pieces of text has a box around it. Three larger boxes mark the vertical axis labels on the left, the horizontal axis labels at the bottom, and the legend at the top right. This narrow version shows only two corners of the chart: the legend, and the point where the two axes meet.</desc>
<text class="cap" x="0" y="26">Top right corner</text>
<svg x="0" y="40" width="527" height="200" viewBox="818 60 527 200">
<g class="l-chart">
<line class="grid" x1="178" y1="1006" x2="1108" y2="1006" />
<line class="grid" x1="178" y1="908.7" x2="1108" y2="908.7" />
<line class="grid" x1="178" y1="811.5" x2="1108" y2="811.5" />
<line class="grid" x1="178" y1="714.2" x2="1108" y2="714.2" />
<line class="grid" x1="178" y1="616.9" x2="1108" y2="616.9" />
<line class="grid" x1="178" y1="519.7" x2="1108" y2="519.7" />
<line class="grid" x1="178" y1="422.4" x2="1108" y2="422.4" />
<line class="grid" x1="178" y1="325.1" x2="1108" y2="325.1" />
<line class="grid" x1="178" y1="227.8" x2="1108" y2="227.8" />
<line class="grid" x1="178" y1="130.6" x2="1108" y2="130.6" />
<line class="grid" x1="178" y1="82" x2="178" y2="1006" />
<line class="grid" x1="364" y1="82" x2="364" y2="1006" />
<line class="grid" x1="550" y1="82" x2="550" y2="1006" />
<line class="grid" x1="736" y1="82" x2="736" y2="1006" />
<line class="grid" x1="922" y1="82" x2="922" y2="1006" />
<line class="grid" x1="1108" y1="82" x2="1108" y2="1006" />
<path class="s1" d="M178,829 L364,800 L550,760 L736,662 L922,735 L1108,747 L1108,1006 L922,1006 L736,1006 L550,1006 L364,1006 L178,1006 Z" />
<path class="s2" d="M178,737 L364,685 L550,622 L736,492 L922,564 L1108,552 L1108,747 L922,735 L736,662 L550,760 L364,800 L178,829 Z" />
<path class="s3" d="M178,483 L364,428 L550,381 L736,270 L922,340 L1108,322 L1108,552 L922,564 L736,492 L550,622 L364,685 L178,737 Z" />
<path class="axis" d="M178,82 V1006 H1108" />
<text class="tick" x="160" y="1016" text-anchor="end" textLength="15" lengthAdjust="spacingAndGlyphs">0</text>
<text class="tick" x="160" y="918.7" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">2,000</text>
<text class="tick" x="160" y="821.5" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">4,000</text>
<text class="tick" x="160" y="724.2" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">6,000</text>
<text class="tick" x="160" y="626.9" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">8,000</text>
<text class="tick" x="160" y="529.7" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">10,000</text>
<text class="tick" x="160" y="432.4" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">12,000</text>
<text class="tick" x="160" y="335.1" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">14,000</text>
<text class="tick" x="160" y="237.8" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">16,000</text>
<text class="tick" x="160" y="140.6" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">18,000</text>
<text class="tick" x="178" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2009</text>
<text class="tick" x="364" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2010</text>
<text class="tick" x="550" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2011</text>
<text class="tick" x="736" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2012</text>
<text class="tick" x="922" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2013</text>
<text class="tick" x="1108" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2014</text>
<text class="name" x="643" y="40" text-anchor="middle" textLength="598" lengthAdjust="spacingAndGlyphs">Popular Girls' Names in the U.K.</text>
<text class="name" x="643" y="1091" text-anchor="middle">Year</text>
<text class="name" transform="translate(37,543) rotate(-90)" text-anchor="middle" textLength="255" lengthAdjust="spacingAndGlyphs">Number of Girls</text>
<rect class="s1" x="1183" y="102" width="42" height="15" /><text class="lg" x="1242" y="119" textLength="79" lengthAdjust="spacingAndGlyphs">Amelia</text>
<rect class="s2" x="1183" y="147" width="42" height="15" /><text class="lg" x="1242" y="164" textLength="40" lengthAdjust="spacingAndGlyphs">Isla</text>
<rect class="s3" x="1183" y="192" width="42" height="15" /><text class="lg" x="1242" y="209" textLength="65" lengthAdjust="spacingAndGlyphs">Olivia</text>
</g>
<g class="l-text">
<rect class="found" x="339" y="10" width="608" height="36" rx="3" />
<rect class="found" x="1237" y="96" width="89" height="26" rx="3" />
<rect class="found" x="62" y="116" width="103" height="33" rx="3" />
<rect class="found" x="1238" y="141" width="49" height="26" rx="3" />
<rect class="found" x="1237" y="186" width="75" height="26" rx="3" />
<rect class="found" x="62" y="214" width="103" height="32" rx="3" />
<rect class="found" x="62" y="311" width="103" height="32" rx="3" />
<rect class="found" x="62" y="408" width="103" height="33" rx="3" />
<rect class="found" x="10" y="411" width="33" height="265" rx="3" />
<rect class="found" x="62" y="505" width="103" height="33" rx="3" />
<rect class="found" x="78" y="603" width="87" height="32" rx="3" />
<rect class="found" x="78" y="700" width="87" height="33" rx="3" />
<rect class="found" x="77" y="797" width="88" height="33" rx="3" />
<rect class="found" x="78" y="894" width="87" height="33" rx="3" />
<rect class="found" x="139" y="992" width="26" height="29" rx="3" />
<rect class="found" x="698" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="884" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="140" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="326" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="512" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="1070" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="602" y="1064" width="83" height="33" rx="3" />
</g>
<g class="l-model">
<rect class="only" x="341" y="12" width="604" height="32" rx="3" />
<rect class="only" x="1239" y="98" width="85" height="22" rx="3" />
<rect class="only" x="64" y="118" width="99" height="29" rx="3" />
<rect class="only" x="1240" y="143" width="45" height="22" rx="3" />
<rect class="only" x="1239" y="188" width="71" height="22" rx="3" />
<rect class="only" x="64" y="216" width="99" height="28" rx="3" />
<rect class="only" x="64" y="313" width="99" height="28" rx="3" />
<rect class="only" x="64" y="410" width="99" height="29" rx="3" />
<rect class="only" x="12" y="413" width="29" height="261" rx="3" />
<rect class="only" x="64" y="507" width="99" height="29" rx="3" />
<rect class="only" x="80" y="605" width="83" height="28" rx="3" />
<rect class="only" x="80" y="702" width="83" height="29" rx="3" />
<rect class="only" x="79" y="799" width="84" height="29" rx="3" />
<rect class="only" x="80" y="896" width="83" height="29" rx="3" />
<rect class="only" x="141" y="994" width="22" height="25" rx="3" />
<rect class="only" x="700" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="886" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="142" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="328" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="514" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="1072" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="604" y="1066" width="79" height="29" rx="3" />
<rect class="sample" x="1180" y="99" width="49" height="21" rx="2" />
<rect class="sample" x="1180" y="144" width="48" height="21" rx="2" />
<text class="call" x="1130" y="232" text-anchor="end" font-size="31">2 colour samples</text>
</g>
<g class="l-roles">
<rect class="r-ttl" x="338" y="9" width="610" height="38" rx="4" />
<rect class="r-leg" x="1236" y="95" width="91" height="28" rx="4" />
<rect class="r-yl" x="61" y="115" width="105" height="35" rx="4" />
<rect class="r-leg" x="1237" y="140" width="51" height="28" rx="4" />
<rect class="r-leg" x="1236" y="185" width="77" height="28" rx="4" />
<rect class="r-yl" x="61" y="213" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="310" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="407" width="105" height="35" rx="4" />
<rect class="r-ttl" x="9" y="410" width="35" height="267" rx="4" />
<rect class="r-yl" x="61" y="504" width="105" height="35" rx="4" />
<rect class="r-yl" x="77" y="602" width="89" height="34" rx="4" />
<rect class="r-yl" x="77" y="699" width="89" height="35" rx="4" />
<rect class="r-yl" x="76" y="796" width="90" height="35" rx="4" />
<rect class="r-yl" x="77" y="893" width="89" height="35" rx="4" />
<rect class="r-yl" x="138" y="991" width="28" height="31" rx="4" />
<rect class="r-xl" x="697" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="883" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="139" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="325" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="511" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="1069" y="1018" width="79" height="31" rx="4" />
<rect class="r-ttl" x="601" y="1063" width="85" height="35" rx="4" />
<text class="call" x="1130" y="232" text-anchor="end" font-size="31">legend entries</text>
</g>
<g class="l-boxes">
<rect class="part p-h" x="136.9" y="1015.9" width="1013.2" height="35.2" rx="4" />
<rect class="part p-v" x="58.9" y="112.9" width="109.2" height="911.2" rx="4" />
<rect class="part p-l" x="1156.6" y="89.7" width="188.4" height="128.7" rx="4" />
<rect class="chip c-l" x="1000" y="180" width="140" height="44" rx="6" /><text class="chipt" x="1070.0" y="212" text-anchor="middle" font-size="31">Legend</text>
</g>
</svg>
<text class="cap" x="0" y="290">Bottom left corner</text>
<svg x="0" y="304" width="527" height="352" viewBox="0 752 527 352">
<g class="l-chart">
<line class="grid" x1="178" y1="1006" x2="1108" y2="1006" />
<line class="grid" x1="178" y1="908.7" x2="1108" y2="908.7" />
<line class="grid" x1="178" y1="811.5" x2="1108" y2="811.5" />
<line class="grid" x1="178" y1="714.2" x2="1108" y2="714.2" />
<line class="grid" x1="178" y1="616.9" x2="1108" y2="616.9" />
<line class="grid" x1="178" y1="519.7" x2="1108" y2="519.7" />
<line class="grid" x1="178" y1="422.4" x2="1108" y2="422.4" />
<line class="grid" x1="178" y1="325.1" x2="1108" y2="325.1" />
<line class="grid" x1="178" y1="227.8" x2="1108" y2="227.8" />
<line class="grid" x1="178" y1="130.6" x2="1108" y2="130.6" />
<line class="grid" x1="178" y1="82" x2="178" y2="1006" />
<line class="grid" x1="364" y1="82" x2="364" y2="1006" />
<line class="grid" x1="550" y1="82" x2="550" y2="1006" />
<line class="grid" x1="736" y1="82" x2="736" y2="1006" />
<line class="grid" x1="922" y1="82" x2="922" y2="1006" />
<line class="grid" x1="1108" y1="82" x2="1108" y2="1006" />
<path class="s1" d="M178,829 L364,800 L550,760 L736,662 L922,735 L1108,747 L1108,1006 L922,1006 L736,1006 L550,1006 L364,1006 L178,1006 Z" />
<path class="s2" d="M178,737 L364,685 L550,622 L736,492 L922,564 L1108,552 L1108,747 L922,735 L736,662 L550,760 L364,800 L178,829 Z" />
<path class="s3" d="M178,483 L364,428 L550,381 L736,270 L922,340 L1108,322 L1108,552 L922,564 L736,492 L550,622 L364,685 L178,737 Z" />
<path class="axis" d="M178,82 V1006 H1108" />
<text class="tick" x="160" y="1016" text-anchor="end" textLength="15" lengthAdjust="spacingAndGlyphs">0</text>
<text class="tick" x="160" y="918.7" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">2,000</text>
<text class="tick" x="160" y="821.5" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">4,000</text>
<text class="tick" x="160" y="724.2" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">6,000</text>
<text class="tick" x="160" y="626.9" text-anchor="end" textLength="77" lengthAdjust="spacingAndGlyphs">8,000</text>
<text class="tick" x="160" y="529.7" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">10,000</text>
<text class="tick" x="160" y="432.4" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">12,000</text>
<text class="tick" x="160" y="335.1" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">14,000</text>
<text class="tick" x="160" y="237.8" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">16,000</text>
<text class="tick" x="160" y="140.6" text-anchor="end" textLength="93" lengthAdjust="spacingAndGlyphs">18,000</text>
<text class="tick" x="178" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2009</text>
<text class="tick" x="364" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2010</text>
<text class="tick" x="550" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2011</text>
<text class="tick" x="736" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2012</text>
<text class="tick" x="922" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2013</text>
<text class="tick" x="1108" y="1043" text-anchor="middle" textLength="67" lengthAdjust="spacingAndGlyphs">2014</text>
<text class="name" x="643" y="40" text-anchor="middle" textLength="598" lengthAdjust="spacingAndGlyphs">Popular Girls' Names in the U.K.</text>
<text class="name" x="643" y="1091" text-anchor="middle">Year</text>
<text class="name" transform="translate(37,543) rotate(-90)" text-anchor="middle" textLength="255" lengthAdjust="spacingAndGlyphs">Number of Girls</text>
<rect class="s1" x="1183" y="102" width="42" height="15" /><text class="lg" x="1242" y="119" textLength="79" lengthAdjust="spacingAndGlyphs">Amelia</text>
<rect class="s2" x="1183" y="147" width="42" height="15" /><text class="lg" x="1242" y="164" textLength="40" lengthAdjust="spacingAndGlyphs">Isla</text>
<rect class="s3" x="1183" y="192" width="42" height="15" /><text class="lg" x="1242" y="209" textLength="65" lengthAdjust="spacingAndGlyphs">Olivia</text>
</g>
<g class="l-text">
<rect class="found" x="339" y="10" width="608" height="36" rx="3" />
<rect class="found" x="1237" y="96" width="89" height="26" rx="3" />
<rect class="found" x="62" y="116" width="103" height="33" rx="3" />
<rect class="found" x="1238" y="141" width="49" height="26" rx="3" />
<rect class="found" x="1237" y="186" width="75" height="26" rx="3" />
<rect class="found" x="62" y="214" width="103" height="32" rx="3" />
<rect class="found" x="62" y="311" width="103" height="32" rx="3" />
<rect class="found" x="62" y="408" width="103" height="33" rx="3" />
<rect class="found" x="10" y="411" width="33" height="265" rx="3" />
<rect class="found" x="62" y="505" width="103" height="33" rx="3" />
<rect class="found" x="78" y="603" width="87" height="32" rx="3" />
<rect class="found" x="78" y="700" width="87" height="33" rx="3" />
<rect class="found" x="77" y="797" width="88" height="33" rx="3" />
<rect class="found" x="78" y="894" width="87" height="33" rx="3" />
<rect class="found" x="139" y="992" width="26" height="29" rx="3" />
<rect class="found" x="698" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="884" y="1019" width="76" height="29" rx="3" />
<rect class="found" x="140" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="326" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="512" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="1070" y="1019" width="77" height="29" rx="3" />
<rect class="found" x="602" y="1064" width="83" height="33" rx="3" />
</g>
<g class="l-model">
<rect class="only" x="341" y="12" width="604" height="32" rx="3" />
<rect class="only" x="1239" y="98" width="85" height="22" rx="3" />
<rect class="only" x="64" y="118" width="99" height="29" rx="3" />
<rect class="only" x="1240" y="143" width="45" height="22" rx="3" />
<rect class="only" x="1239" y="188" width="71" height="22" rx="3" />
<rect class="only" x="64" y="216" width="99" height="28" rx="3" />
<rect class="only" x="64" y="313" width="99" height="28" rx="3" />
<rect class="only" x="64" y="410" width="99" height="29" rx="3" />
<rect class="only" x="12" y="413" width="29" height="261" rx="3" />
<rect class="only" x="64" y="507" width="99" height="29" rx="3" />
<rect class="only" x="80" y="605" width="83" height="28" rx="3" />
<rect class="only" x="80" y="702" width="83" height="29" rx="3" />
<rect class="only" x="79" y="799" width="84" height="29" rx="3" />
<rect class="only" x="80" y="896" width="83" height="29" rx="3" />
<rect class="only" x="141" y="994" width="22" height="25" rx="3" />
<rect class="only" x="700" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="886" y="1021" width="72" height="25" rx="3" />
<rect class="only" x="142" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="328" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="514" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="1072" y="1021" width="73" height="25" rx="3" />
<rect class="only" x="604" y="1066" width="79" height="29" rx="3" />
<rect class="sample" x="1180" y="99" width="49" height="21" rx="2" />
<rect class="sample" x="1180" y="144" width="48" height="21" rx="2" />
<text class="call" x="196" y="900" text-anchor="start" font-size="31">72 numbers each</text>
</g>
<g class="l-roles">
<rect class="r-ttl" x="338" y="9" width="610" height="38" rx="4" />
<rect class="r-leg" x="1236" y="95" width="91" height="28" rx="4" />
<rect class="r-yl" x="61" y="115" width="105" height="35" rx="4" />
<rect class="r-leg" x="1237" y="140" width="51" height="28" rx="4" />
<rect class="r-leg" x="1236" y="185" width="77" height="28" rx="4" />
<rect class="r-yl" x="61" y="213" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="310" width="105" height="34" rx="4" />
<rect class="r-yl" x="61" y="407" width="105" height="35" rx="4" />
<rect class="r-ttl" x="9" y="410" width="35" height="267" rx="4" />
<rect class="r-yl" x="61" y="504" width="105" height="35" rx="4" />
<rect class="r-yl" x="77" y="602" width="89" height="34" rx="4" />
<rect class="r-yl" x="77" y="699" width="89" height="35" rx="4" />
<rect class="r-yl" x="76" y="796" width="90" height="35" rx="4" />
<rect class="r-yl" x="77" y="893" width="89" height="35" rx="4" />
<rect class="r-yl" x="138" y="991" width="28" height="31" rx="4" />
<rect class="r-xl" x="697" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="883" y="1018" width="78" height="31" rx="4" />
<rect class="r-xl" x="139" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="325" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="511" y="1018" width="79" height="31" rx="4" />
<rect class="r-xl" x="1069" y="1018" width="79" height="31" rx="4" />
<rect class="r-ttl" x="601" y="1063" width="85" height="35" rx="4" />
<text class="call" x="190" y="800" text-anchor="start" font-size="31">vertical axis labels</text><text class="call" x="140" y="1094" text-anchor="start" font-size="31">horizontal labels</text>
</g>
<g class="l-boxes">
<rect class="part p-h" x="136.9" y="1015.9" width="1013.2" height="35.2" rx="4" />
<rect class="part p-v" x="58.9" y="112.9" width="109.2" height="911.2" rx="4" />
<rect class="part p-l" x="1156.6" y="89.7" width="188.4" height="128.7" rx="4" />
<rect class="chip c-v" x="180" y="790" width="230" height="44" rx="6" /><text class="chipt" x="295.0" y="822" text-anchor="middle" font-size="31">Vertical axis</text><rect class="chip c-h" x="230" y="955" width="270" height="44" rx="6" /><text class="chipt" x="365.0" y="987" text-anchor="middle" font-size="31">Horizontal axis</text>
</g>
</svg>
</svg>
<figcaption>The steps of the Accurate method on one of the app's example charts. The boxes are the app's real output. I redrew the chart itself for this page, so that it follows the light and dark theme and stays sharp when you zoom in. On a narrow screen you see two corners of the chart, because its 22 labels would be too small to read.</figcaption>
</figure>

The model is a small transformer {% cite vaswani2017attention --file external_refs %}.
For every text box, it gets a row of 72 numbers that were measured on the picture beforehand.
They say where the box is, how large it is, whether there is a line or a colour sample next to it, and how well it lines up with the other boxes.
The model never gets the picture itself.

It then compares every box with every other box.
This suits the problem, because a label is rarely an axis label on its own.
We can tell that "2012" is an axis label because "2011" and "2013" stand beside it.
The model can't read the years, but it gets a row of similar boxes with even gaps between them.

<figure class="post-figure" id="fig-model">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-model-d" viewBox="0 0 760 680" role="img" aria-labelledby="fig-model-d-title fig-model-d-desc" focusable="false">
<title id="fig-model-d-title">What the small model gets and what it decides, for the label 2012.</title>
<desc id="fig-model-d-desc">Three pictures of the example chart. The first enlarges the label 2012 and shows some of its measurements in pixels: 66 wide and 19 high, 119 to the label on its left, 120 to the label on its right, and 11 to the tick mark above it. The second fades the chart and joins 2012 with lines to all other boxes. The thickest lines go to the axis name Year and to the other years. The third colours every box by its role: vertical axis label, horizontal axis label, or legend entry.</desc>
<style>
#fig-model { --fk-panel: #ececec; --fk-tag: #4a4a4a; --fk-tagt: #ffffff; --fk-ours: #0b72c4; --fk-line: #4a4a4a; --fk-arrow: #8c8c8c; --fk-v: #a61e4d; --fk-h: #1864ab; --fk-l: #1e7a36; }
html[data-theme="dark"] #fig-model { --fk-panel: #2f2f31; --fk-tag: #dedede; --fk-tagt: #161616; --fk-ours: #6bb8f5; --fk-line: #dedede; --fk-arrow: #9a9a9a; --fk-v: #f58ab0; --fk-h: #7cbcf5; --fk-l: #7ed492; }
#fig-model .t { fill: var(--global-text-color); font-size: 17px; }
#fig-model .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-model .panel { fill: var(--fk-panel); }
#fig-model .tag { fill: var(--fk-tag); }
#fig-model .ours { fill: var(--fk-ours); }
#fig-model .tagt { fill: var(--fk-tagt); font-size: 17px; font-weight: 700; }
#fig-model .paper { fill: #ffffff; stroke: #8c8c8c; stroke-width: 1; }
#fig-model .lead { fill: none; stroke: var(--fk-line); stroke-width: 2; }
#fig-model .arrow { fill: var(--fk-arrow); }
#fig-model .found { fill: none; stroke: #1c1c1c; stroke-width: 0.8; }
#fig-model .v { fill: #a61e4d; fill-opacity: 0.22; stroke: #a61e4d; stroke-width: 0.8; }
#fig-model .h { fill: #1864ab; fill-opacity: 0.22; stroke: #1864ab; stroke-width: 0.8; }
#fig-model .l { fill: #1e7a36; fill-opacity: 0.22; stroke: #1e7a36; stroke-width: 0.8; }
#fig-model .o { fill: none; stroke: #6b6b6b; stroke-width: 0.8; stroke-dasharray: 3 2; }
#fig-model .tv { fill: #a61e4d; }
#fig-model .th { fill: #1864ab; }
#fig-model .tl { fill: #1e7a36; }
#fig-model .w { fill: #ffffff; font-size: 17px; font-weight: 700; }
#fig-model .screen { fill: #d9d9d9; stroke: #3c3c3c; stroke-width: 2; }
#fig-model .node { fill: var(--fk-ours); }
#fig-model .edge { stroke: var(--fk-ours); stroke-width: 1.3; stroke-opacity: 0.7; }
#fig-model .chip { fill: var(--global-bg-color); stroke: var(--fk-ours); stroke-width: 2; }
#fig-model .me { fill: none; stroke: #0b72c4; stroke-width: 3; }
#fig-model .foundw { fill: #ffffff; fill-opacity: 0.6; stroke: #1c1c1c; stroke-width: 1.1; }
#fig-model .att { fill: none; stroke: #0b72c4; stroke-opacity: 0.75; }
#fig-model .dim { fill: none; stroke: #0b72c4; stroke-width: 2.5; }
#fig-model .ink { fill: #084f8a; font-size: 18px; font-weight: 700; }
#fig-model .lead2 { fill: none; stroke: #4a4a4a; stroke-width: 2; }
</style>
<rect class="panel" x="0" y="15" width="760" height="304.6" rx="12" />
<rect class="paper" x="17.5" y="32.5" width="725" height="239.6" />
<svg x="18" y="33" width="724" height="238.6" viewBox="474 938 522 172"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-zoom.png' | relative_url }}" x="470" y="900" width="530" height="210" preserveAspectRatio="none" />
<rect class="me" x="700" y="1021" width="72" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="886" y="1021" width="72" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="514" y="1021" width="73" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="604" y="1066" width="79" height="29" vector-effect="non-scaling-stroke" />
</svg>
<path class="dim" d="M178.7,165.5 H327.5 M178.7,159.5 v12 M327.5,159.5 v12" /><text class="ink" x="253.1" y="157.5" text-anchor="middle">119</text>
<path class="dim" d="M435.3,165.5 H585.4 M435.3,159.5 v12 M585.4,159.5 v12" /><text class="ink" x="510.4" y="157.5" text-anchor="middle">120</text>
<rect class="tag" x="16" y="0" width="281.3" height="30" rx="9" /><text class="tagt" x="156.7" y="21" text-anchor="middle">The label "2012", enlarged</text>
<path class="lead2" d="M381.4,77 V129.3" />
<rect class="tag" x="278.4" y="47" width="205.9" height="30" rx="9" /><text class="tagt" x="381.4" y="68" text-anchor="middle">11 to the tick mark</text>
<path class="lead2" d="M381.4,182.8 v22" />
<rect class="tag" x="359.4" y="202.8" width="105.6" height="30" rx="9" /><text class="tagt" x="412.2" y="223.8" text-anchor="middle">66 by 19</text>
<path class="lead2" d="M639.4,182.8 v22" />
<rect class="tag" x="505.7" y="202.8" width="228.3" height="30" rx="9" /><text class="tagt" x="619.9" y="223.8" text-anchor="middle">1 of 6 in an even row</text>
<text class="t" x="18" y="303.6" text-anchor="start">(a) Measure every box</text>
<rect class="panel" x="0" y="335.6" width="760" height="342.4" rx="12" />
<rect class="paper" x="17.5" y="353.1" width="345" height="285.4" /><svg x="18" y="353.6" width="344" height="284.4" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" opacity="0.3" /><path class="att" d="M736,1033.5 Q689.5,530.8 643,28" stroke-width="6.8" /><path class="att" d="M736,1033.5 Q1008.8,571.2 1281.5,109" stroke-width="8.2" /><path class="att" d="M736,1033.5 Q424.8,583 113.5,132.5" stroke-width="4.6" /><path class="att" d="M736,1033.5 Q999.2,593.8 1262.5,154" stroke-width="8.7" /><path class="att" d="M736,1033.5 Q1005.2,616.2 1274.5,199" stroke-width="10.5" /><path class="att" d="M736,1033.5 Q424.8,631.8 113.5,230" stroke-width="4.7" /><path class="att" d="M736,1033.5 Q424.8,680.2 113.5,327" stroke-width="4.7" /><path class="att" d="M736,1033.5 Q424.8,729 113.5,424.5" stroke-width="4.5" /><path class="att" d="M736,1033.5 Q381.2,788.5 26.5,543.5" stroke-width="12.2" /><path class="att" d="M736,1033.5 Q424.8,777.5 113.5,521.5" stroke-width="4.5" /><path class="att" d="M736,1033.5 Q428.8,826.2 121.5,619" stroke-width="4.7" /><path class="att" d="M736,1033.5 Q428.8,875 121.5,716.5" stroke-width="5.2" /><path class="att" d="M736,1033.5 Q428.5,923.5 121,813.5" stroke-width="5.7" /><path class="att" d="M736,1033.5 Q428.8,972 121.5,910.5" stroke-width="6.6" /><path class="att" d="M736,1033.5 Q444,1020 152,1006.5" stroke-width="11.8" /><path class="att" d="M736,1033.5 Q829,931.2 922,1033.5" stroke-width="18.9" /><path class="att" d="M736,1033.5 Q457.2,726.9 178.5,1033.5" stroke-width="14.5" /><path class="att" d="M736,1033.5 Q550.2,829.2 364.5,1033.5" stroke-width="15.5" /><path class="att" d="M736,1033.5 Q643.2,931.5 550.5,1033.5" stroke-width="17.3" /><path class="att" d="M736,1033.5 Q922.2,828.6 1108.5,1033.5" stroke-width="17.6" /><path class="att" d="M736,1033.5 Q689.8,1057 643.5,1080.5" stroke-width="25.9" /><rect class="foundw" x="338" y="9" width="610" height="38" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1236" y="95" width="91" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="115" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1237" y="140" width="51" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1236" y="185" width="77" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="213" width="105" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="310" width="105" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="407" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="9" y="410" width="35" height="267" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="504" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="602" width="89" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="699" width="89" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="76" y="796" width="90" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="893" width="89" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="138" y="991" width="28" height="31" vector-effect="non-scaling-stroke" /><rect class="me" x="697" y="1018" width="78" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="883" y="1018" width="78" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="139" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="325" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="511" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1069" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="601" y="1063" width="85" height="35" vector-effect="non-scaling-stroke" /></svg>
<rect class="paper" x="397.5" y="353.1" width="345" height="285.4" /><svg x="398" y="353.6" width="344" height="284.4" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="o" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="l" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="o" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="o" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg><rect class="tv" x="445.6" y="466.1" width="97.6" height="30" rx="9" /><text class="w" x="494.4" y="487.1" text-anchor="middle">Vertical</text><rect class="th" x="561.3" y="553.1" width="120" height="30" rx="9" /><text class="w" x="621.4" y="574.1" text-anchor="middle">Horizontal</text><rect class="tl" x="646.8" y="412.9" width="93.2" height="30" rx="9" /><text class="w" x="693.4" y="433.9" text-anchor="middle">Legend</text>
<text class="t" x="18" y="664" text-anchor="start">(b) Compare it with all other boxes</text>
<text class="t" x="398" y="664" text-anchor="start">(c) Choose one of 11 roles for every box</text>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-model-m" viewBox="0 0 340 878.5" role="img" aria-labelledby="fig-model-m-title fig-model-m-desc" focusable="false">
<title id="fig-model-m-title">What the small model gets and what it decides, for the label 2012.</title>
<desc id="fig-model-m-desc">Three pictures of the example chart. The first enlarges the label 2012 and shows some of its measurements in pixels: 66 wide and 19 high, 119 to the label on its left, 120 to the label on its right, and 11 to the tick mark above it. The second fades the chart and joins 2012 with lines to all other boxes. The thickest lines go to the axis name Year and to the other years. The third colours every box by its role: vertical axis label, horizontal axis label, or legend entry.</desc>
<rect class="panel" x="0" y="15" width="340" height="192" rx="12" />
<rect class="paper" x="11.5" y="32.5" width="317" height="131" />
<svg x="12" y="33" width="316" height="130" viewBox="505 926 462 190"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-zoom.png' | relative_url }}" x="470" y="900" width="530" height="210" preserveAspectRatio="none" />
<rect class="me" x="700" y="1021" width="72" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="886" y="1021" width="72" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="514" y="1021" width="73" height="25" vector-effect="non-scaling-stroke" />
<rect class="found" x="604" y="1066" width="79" height="29" vector-effect="non-scaling-stroke" />
</svg>
<path class="dim" d="M72.1,106.5 H141.4 M72.1,100.5 v12 M141.4,100.5 v12" /><text class="ink" x="106.7" y="102.5" text-anchor="middle">119</text>
<path class="dim" d="M198.6,106.5 H268.6 M198.6,100.5 v12 M268.6,100.5 v12" /><text class="ink" x="233.6" y="102.5" text-anchor="middle">120</text>
<rect class="tag" x="12" y="0" width="281.3" height="30" rx="9" /><text class="tagt" x="152.7" y="21" text-anchor="middle">The label "2012", enlarged</text>
<path class="lead2" d="M170,69 V89.7" />
<rect class="tag" x="67.1" y="41" width="205.9" height="30" rx="9" /><text class="tagt" x="170" y="62" text-anchor="middle">11 to the tick mark</text>
<path class="lead2" d="M170,115.1 v12" />
<rect class="tag" x="148" y="126.1" width="105.6" height="30" rx="9" /><text class="tagt" x="200.8" y="147.1" text-anchor="middle">66 by 19</text>
<text class="t" x="14" y="193" text-anchor="start">(a) Measure every box</text>
<rect class="panel" x="0" y="221" width="340" height="310.3" rx="12" />
<rect class="paper" x="11.5" y="234.5" width="317" height="262.3" /><svg x="12" y="235" width="316" height="261.3" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" opacity="0.3" /><path class="att" d="M736,1033.5 Q689.5,530.8 643,28" stroke-width="7.5" /><path class="att" d="M736,1033.5 Q1008.8,571.2 1281.5,109" stroke-width="9" /><path class="att" d="M736,1033.5 Q424.8,583 113.5,132.5" stroke-width="5" /><path class="att" d="M736,1033.5 Q999.2,593.8 1262.5,154" stroke-width="9.5" /><path class="att" d="M736,1033.5 Q1005.2,616.2 1274.5,199" stroke-width="11.4" /><path class="att" d="M736,1033.5 Q424.8,631.8 113.5,230" stroke-width="5.1" /><path class="att" d="M736,1033.5 Q424.8,680.2 113.5,327" stroke-width="5.1" /><path class="att" d="M736,1033.5 Q424.8,729 113.5,424.5" stroke-width="4.9" /><path class="att" d="M736,1033.5 Q381.2,788.5 26.5,543.5" stroke-width="13.3" /><path class="att" d="M736,1033.5 Q424.8,777.5 113.5,521.5" stroke-width="4.9" /><path class="att" d="M736,1033.5 Q428.8,826.2 121.5,619" stroke-width="5.1" /><path class="att" d="M736,1033.5 Q428.8,875 121.5,716.5" stroke-width="5.7" /><path class="att" d="M736,1033.5 Q428.5,923.5 121,813.5" stroke-width="6.2" /><path class="att" d="M736,1033.5 Q428.8,972 121.5,910.5" stroke-width="7.2" /><path class="att" d="M736,1033.5 Q444,1020 152,1006.5" stroke-width="12.9" /><path class="att" d="M736,1033.5 Q829,931.2 922,1033.5" stroke-width="20.5" /><path class="att" d="M736,1033.5 Q457.2,726.9 178.5,1033.5" stroke-width="15.8" /><path class="att" d="M736,1033.5 Q550.2,829.2 364.5,1033.5" stroke-width="16.9" /><path class="att" d="M736,1033.5 Q643.2,931.5 550.5,1033.5" stroke-width="18.9" /><path class="att" d="M736,1033.5 Q922.2,828.6 1108.5,1033.5" stroke-width="19.2" /><path class="att" d="M736,1033.5 Q689.8,1057 643.5,1080.5" stroke-width="28.2" /><rect class="foundw" x="338" y="9" width="610" height="38" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1236" y="95" width="91" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="115" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1237" y="140" width="51" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1236" y="185" width="77" height="28" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="213" width="105" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="310" width="105" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="407" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="9" y="410" width="35" height="267" vector-effect="non-scaling-stroke" /><rect class="foundw" x="61" y="504" width="105" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="602" width="89" height="34" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="699" width="89" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="76" y="796" width="90" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="77" y="893" width="89" height="35" vector-effect="non-scaling-stroke" /><rect class="foundw" x="138" y="991" width="28" height="31" vector-effect="non-scaling-stroke" /><rect class="me" x="697" y="1018" width="78" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="883" y="1018" width="78" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="139" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="325" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="511" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="1069" y="1018" width="79" height="31" vector-effect="non-scaling-stroke" /><rect class="foundw" x="601" y="1063" width="85" height="35" vector-effect="non-scaling-stroke" /></svg>
<text class="t" x="14" y="522.2" text-anchor="start">(b) Compare it with all other boxes</text>
<rect class="panel" x="0" y="545.2" width="340" height="331.3" rx="12" />
<rect class="paper" x="11.5" y="558.7" width="317" height="262.3" /><svg x="12" y="559.2" width="316" height="261.3" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="o" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="l" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="o" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="o" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg><rect class="tv" x="55.7" y="662.6" width="97.6" height="30" rx="9" /><text class="w" x="104.5" y="683.6" text-anchor="middle">Vertical</text><rect class="th" x="152.3" y="742.5" width="120" height="30" rx="9" /><text class="w" x="212.3" y="763.5" text-anchor="middle">Horizontal</text><rect class="tl" x="232.8" y="613.7" width="93.2" height="30" rx="9" /><text class="w" x="279.4" y="634.7" text-anchor="middle">Legend</text>
<text class="t" x="14" y="846.5" text-anchor="start">(c) Choose one of 11 roles for every</text><text class="t" x="14" y="867.5" text-anchor="start">box</text>
</svg>
<figcaption>From measurements to roles, for the label "2012". (a) Some of its 72 numbers: its size, the gaps to its neighbours and to the tick mark, in pixels, and the row it stands in. The app scales the distances to the text size of the chart. (b) A thicker line means that the model gives a box more weight when it updates what it knows about "2012", on average over its three copies and four layers. The thickest line is the short one to "Year". The extra row for the whole chart also gets a high weight and is not drawn. The lines don't explain the decision. (c) The model gives "2012" the role of a horizontal axis label with a probability of 97%. Dashed boxes are titles.</figcaption>
</figure>

For each pair of boxes, the model also gets 20 numbers about how the two relate to each other.
The lines in the figure show how much it combines the boxes, and not why it decides.
When I hid the other five years from it, "2012" still got the same role, and its own row of numbers already describes its neighbours.
At the end, the model chooses one of 11 roles for each box, such as axis label, legend entry, title or "other".
One extra row stands for the whole chart and answers a separate question: does this chart have a horizontal axis, a vertical axis and a legend at all?

The app runs three copies of the model and averages their answers, for a reason that I explain below.
Together they are a file of 3.8 MB.

Working from measurements keeps the model this small, but it also means that the model doesn't know what the words say.
This plays a part in some of the failures below.

The model does clean up after the text detector.
In the next chart, the detector took 11 of the 12 dots on the line for text.
The model gave all 11 the role "other", so none of them ended up in an axis.

{% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-dots.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A line chart of the oil price in 2020 with a round dot for each month. Eleven of the twelve dots have a dark pink box around them. The dot for July has none." %}

<div class="caption">Dots that the text detector mistook for text. The small model rejected all of them.</div>

### Learning from generated charts

A model needs examples.
For the model in the app, I only wanted training charts that I'm free to use, so they are all generated.
Nine chart libraries, among them matplotlib, Vega-Lite, Plotly and ECharts, and two renderers written for this project drew charts with random data, fonts, colours, languages and layouts.
Because the program draws the chart, it also knows where every label is.
The model in the app learned from 15,315 of these charts and from no real chart.
In them, the text detector found more than 370,000 boxes for it to learn from.

<figure class="post-figure" id="fig-data">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-data-d" viewBox="0 0 760 351.4" role="img" aria-labelledby="fig-data-d-title fig-data-d-desc" focusable="false">
<title id="fig-data-d-title">The 15,315 generated training charts by type, with one example of each.</title>
<desc id="fig-data-d-desc">Ten small charts, each with the number of training charts of its type. Bars: 5,302, Lines: 2,395, Scatter and bubble: 1,738, Distributions: 1,434, Areas: 1,186, Pies and donuts: 1,037, Several charts: 512, Heatmaps: 469, Bars with lines: 397, Other: 845.</desc>
<style>
#fig-data { --fk-panel: #ececec; --fk-tag: #4a4a4a; --fk-tagt: #ffffff; --fk-ours: #0b72c4; --fk-line: #4a4a4a; --fk-arrow: #8c8c8c; --fk-v: #a61e4d; --fk-h: #1864ab; --fk-l: #1e7a36; }
html[data-theme="dark"] #fig-data { --fk-panel: #2f2f31; --fk-tag: #dedede; --fk-tagt: #161616; --fk-ours: #6bb8f5; --fk-line: #dedede; --fk-arrow: #9a9a9a; --fk-v: #f58ab0; --fk-h: #7cbcf5; --fk-l: #7ed492; }
#fig-data .t { fill: var(--global-text-color); font-size: 17px; }
#fig-data .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-data .panel { fill: var(--fk-panel); }
#fig-data .tag { fill: var(--fk-tag); }
#fig-data .ours { fill: var(--fk-ours); }
#fig-data .tagt { fill: var(--fk-tagt); font-size: 17px; font-weight: 700; }
#fig-data .paper { fill: #ffffff; stroke: #8c8c8c; stroke-width: 1; }
#fig-data .lead { fill: none; stroke: var(--fk-line); stroke-width: 2; }
#fig-data .arrow { fill: var(--fk-arrow); }
#fig-data .found { fill: none; stroke: #1c1c1c; stroke-width: 0.8; }
#fig-data .v { fill: #a61e4d; fill-opacity: 0.22; stroke: #a61e4d; stroke-width: 0.8; }
#fig-data .h { fill: #1864ab; fill-opacity: 0.22; stroke: #1864ab; stroke-width: 0.8; }
#fig-data .l { fill: #1e7a36; fill-opacity: 0.22; stroke: #1e7a36; stroke-width: 0.8; }
#fig-data .o { fill: none; stroke: #6b6b6b; stroke-width: 0.8; stroke-dasharray: 3 2; }
#fig-data .tv { fill: #a61e4d; }
#fig-data .th { fill: #1864ab; }
#fig-data .tl { fill: #1e7a36; }
#fig-data .w { fill: #ffffff; font-size: 17px; font-weight: 700; }
#fig-data .screen { fill: #d9d9d9; stroke: #3c3c3c; stroke-width: 2; }
#fig-data .node { fill: var(--fk-ours); }
#fig-data .edge { stroke: var(--fk-ours); stroke-width: 1.3; stroke-opacity: 0.7; }
#fig-data .chip { fill: var(--global-bg-color); stroke: var(--fk-ours); stroke-width: 2; }
#fig-data .bar { fill: var(--fk-ours); }
</style>
<rect class="paper" x="0.5" y="0.5" width="141.4" height="101.3" /><svg x="1" y="1" width="140.4" height="100.3" viewBox="0 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="109.7" width="142.4" height="8" />
<text class="b" x="0" y="136.7" text-anchor="start">5,302</text>
<text class="t" x="0" y="157.7" text-anchor="start">Bars</text>
<rect class="paper" x="154.9" y="0.5" width="141.4" height="101.3" /><svg x="155.4" y="1" width="140.4" height="100.3" viewBox="420 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="154.4" y="109.7" width="64.3" height="8" />
<text class="b" x="154.4" y="136.7" text-anchor="start">2,395</text>
<text class="t" x="154.4" y="157.7" text-anchor="start">Lines</text>
<rect class="paper" x="309.3" y="0.5" width="141.4" height="101.3" /><svg x="309.8" y="1" width="140.4" height="100.3" viewBox="840 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="308.8" y="109.7" width="46.7" height="8" />
<text class="b" x="308.8" y="136.7" text-anchor="start">1,738</text>
<text class="t" x="308.8" y="157.7" text-anchor="start">Scatter, bubble</text>
<rect class="paper" x="463.7" y="0.5" width="141.4" height="101.3" /><svg x="464.2" y="1" width="140.4" height="100.3" viewBox="1260 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="463.2" y="109.7" width="38.5" height="8" />
<text class="b" x="463.2" y="136.7" text-anchor="start">1,434</text>
<text class="t" x="463.2" y="157.7" text-anchor="start">Distributions</text>
<rect class="paper" x="618.1" y="0.5" width="141.4" height="101.3" /><svg x="618.6" y="1" width="140.4" height="100.3" viewBox="1680 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="617.6" y="109.7" width="31.9" height="8" />
<text class="b" x="617.6" y="136.7" text-anchor="start">1,186</text>
<text class="t" x="617.6" y="157.7" text-anchor="start">Areas</text>
<rect class="paper" x="0.5" y="176.2" width="141.4" height="101.3" /><svg x="1" y="176.7" width="140.4" height="100.3" viewBox="0 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="285.4" width="27.9" height="8" />
<text class="b" x="0" y="312.4" text-anchor="start">1,037</text>
<text class="t" x="0" y="333.4" text-anchor="start">Pies, donuts</text>
<rect class="paper" x="154.9" y="176.2" width="141.4" height="101.3" /><svg x="155.4" y="176.7" width="140.4" height="100.3" viewBox="420 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="154.4" y="285.4" width="13.8" height="8" />
<text class="b" x="154.4" y="312.4" text-anchor="start">512</text>
<text class="t" x="154.4" y="333.4" text-anchor="start">Several charts</text>
<rect class="paper" x="309.3" y="176.2" width="141.4" height="101.3" /><svg x="309.8" y="176.7" width="140.4" height="100.3" viewBox="840 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="308.8" y="285.4" width="12.6" height="8" />
<text class="b" x="308.8" y="312.4" text-anchor="start">469</text>
<text class="t" x="308.8" y="333.4" text-anchor="start">Heatmaps</text>
<rect class="paper" x="463.7" y="176.2" width="141.4" height="101.3" /><svg x="464.2" y="176.7" width="140.4" height="100.3" viewBox="1260 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="463.2" y="285.4" width="10.7" height="8" />
<text class="b" x="463.2" y="312.4" text-anchor="start">397</text>
<text class="t" x="463.2" y="333.4" text-anchor="start">Bars with lines</text>
<rect class="paper" x="618.1" y="176.2" width="141.4" height="101.3" /><svg x="618.6" y="176.7" width="140.4" height="100.3" viewBox="1680 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="617.6" y="285.4" width="22.7" height="8" />
<text class="b" x="617.6" y="312.4" text-anchor="start">845</text>
<text class="t" x="617.6" y="333.4" text-anchor="start">Other</text>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-data-m" viewBox="0 0 340 952.1" role="img" aria-labelledby="fig-data-m-title fig-data-m-desc" focusable="false">
<title id="fig-data-m-title">The 15,315 generated training charts by type, with one example of each.</title>
<desc id="fig-data-m-desc">Ten small charts, each with the number of training charts of its type. Bars: 5,302, Lines: 2,395, Scatter and bubble: 1,738, Distributions: 1,434, Areas: 1,186, Pies and donuts: 1,037, Several charts: 512, Heatmaps: 469, Bars with lines: 397, Other: 845.</desc>
<rect class="paper" x="0.5" y="0.5" width="162" height="116" /><svg x="1" y="1" width="161" height="115" viewBox="0 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="124.4" width="163" height="8" />
<text class="b" x="0" y="151.4" text-anchor="start">5,302</text>
<text class="t" x="0" y="172.4" text-anchor="start">Bars</text>
<rect class="paper" x="177.5" y="0.5" width="162" height="116" /><svg x="178" y="1" width="161" height="115" viewBox="420 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="177" y="124.4" width="73.6" height="8" />
<text class="b" x="177" y="151.4" text-anchor="start">2,395</text>
<text class="t" x="177" y="172.4" text-anchor="start">Lines</text>
<rect class="paper" x="0.5" y="190.9" width="162" height="116" /><svg x="1" y="191.4" width="161" height="115" viewBox="840 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="314.9" width="53.4" height="8" />
<text class="b" x="0" y="341.9" text-anchor="start">1,738</text>
<text class="t" x="0" y="362.9" text-anchor="start">Scatter, bubble</text>
<rect class="paper" x="177.5" y="190.9" width="162" height="116" /><svg x="178" y="191.4" width="161" height="115" viewBox="1260 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="177" y="314.9" width="44.1" height="8" />
<text class="b" x="177" y="341.9" text-anchor="start">1,434</text>
<text class="t" x="177" y="362.9" text-anchor="start">Distributions</text>
<rect class="paper" x="0.5" y="381.4" width="162" height="116" /><svg x="1" y="381.9" width="161" height="115" viewBox="1680 0 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="505.3" width="36.5" height="8" />
<text class="b" x="0" y="532.3" text-anchor="start">1,186</text>
<text class="t" x="0" y="553.3" text-anchor="start">Areas</text>
<rect class="paper" x="177.5" y="381.4" width="162" height="116" /><svg x="178" y="381.9" width="161" height="115" viewBox="0 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="177" y="505.3" width="31.9" height="8" />
<text class="b" x="177" y="532.3" text-anchor="start">1,037</text>
<text class="t" x="177" y="553.3" text-anchor="start">Pies, donuts</text>
<rect class="paper" x="0.5" y="571.8" width="162" height="116" /><svg x="1" y="572.3" width="161" height="115" viewBox="420 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="695.7" width="15.7" height="8" />
<text class="b" x="0" y="722.7" text-anchor="start">512</text>
<text class="t" x="0" y="743.7" text-anchor="start">Several charts</text>
<rect class="paper" x="177.5" y="571.8" width="162" height="116" /><svg x="178" y="572.3" width="161" height="115" viewBox="840 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="177" y="695.7" width="14.4" height="8" />
<text class="b" x="177" y="722.7" text-anchor="start">469</text>
<text class="t" x="177" y="743.7" text-anchor="start">Heatmaps</text>
<rect class="paper" x="0.5" y="762.2" width="162" height="116" /><svg x="1" y="762.7" width="161" height="115" viewBox="1260 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="0" y="886.1" width="12.2" height="8" />
<text class="b" x="0" y="913.1" text-anchor="start">397</text>
<text class="t" x="0" y="934.1" text-anchor="start">Bars with lines</text>
<rect class="paper" x="177.5" y="762.2" width="162" height="116" /><svg x="178" y="762.7" width="161" height="115" viewBox="1680 300 420 300"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-types.jpg' | relative_url }}" width="2100" height="600" preserveAspectRatio="none" /></svg>
<rect class="bar" x="177" y="886.1" width="26" height="8" />
<text class="b" x="177" y="913.1" text-anchor="start">845</text>
<text class="t" x="177" y="934.1" text-anchor="start">Other</text>
</svg>
<figcaption>The 15,315 generated training charts by type, each with an example from the set. The data and the titles in them are invented. "Distributions" are histograms, box plots, violin plots and error bars. "Bars" include lollipop charts, and "Other" includes treemaps, maps, radar charts and Sankey diagrams.</figcaption>
</figure>

I wanted the training set to be varied and not only large.
About 9% of the charts have text in another language, such as Greek, Korean, Hebrew or Arabic.
Nearly half have no legend, and one in eight has no axes.

Each generated chart goes through the same text detector and the same measuring code that the app uses.
The model therefore learns from the detector's real mistakes, such as merged labels and dots that look like text, and not from perfect boxes that it would never get in the browser.

<figure class="post-figure" id="fig-training">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-training-d" viewBox="0 0 760 641" role="img" aria-labelledby="fig-training-d-title fig-training-d-desc" focusable="false">
<title id="fig-training-d-title">How the model is trained, and how the browser uses it.</title>
<desc id="fig-training-d-desc">Two rows of real pictures. Top row, training: a stack of generated charts, then one of them with a box around each piece of text, then the same boxes coloured by their true role: vertical axis, horizontal axis, legend, or none of these. Three small models learn from these roles. Bottom row, in the browser: your chart, then the same chart with a box around each piece of text, then the boxes coloured by the role that the models chose.</desc>
<style>
#fig-training { --fk-panel: #ececec; --fk-tag: #4a4a4a; --fk-tagt: #ffffff; --fk-ours: #0b72c4; --fk-line: #4a4a4a; --fk-arrow: #8c8c8c; --fk-v: #a61e4d; --fk-h: #1864ab; --fk-l: #1e7a36; }
html[data-theme="dark"] #fig-training { --fk-panel: #2f2f31; --fk-tag: #dedede; --fk-tagt: #161616; --fk-ours: #6bb8f5; --fk-line: #dedede; --fk-arrow: #9a9a9a; --fk-v: #f58ab0; --fk-h: #7cbcf5; --fk-l: #7ed492; }
#fig-training .t { fill: var(--global-text-color); font-size: 17px; }
#fig-training .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-training .panel { fill: var(--fk-panel); }
#fig-training .tag { fill: var(--fk-tag); }
#fig-training .ours { fill: var(--fk-ours); }
#fig-training .tagt { fill: var(--fk-tagt); font-size: 17px; font-weight: 700; }
#fig-training .paper { fill: #ffffff; stroke: #8c8c8c; stroke-width: 1; }
#fig-training .lead { fill: none; stroke: var(--fk-line); stroke-width: 2; }
#fig-training .arrow { fill: var(--fk-arrow); }
#fig-training .found { fill: none; stroke: #1c1c1c; stroke-width: 0.8; }
#fig-training .v { fill: #a61e4d; fill-opacity: 0.22; stroke: #a61e4d; stroke-width: 0.8; }
#fig-training .h { fill: #1864ab; fill-opacity: 0.22; stroke: #1864ab; stroke-width: 0.8; }
#fig-training .l { fill: #1e7a36; fill-opacity: 0.22; stroke: #1e7a36; stroke-width: 0.8; }
#fig-training .o { fill: none; stroke: #6b6b6b; stroke-width: 0.8; stroke-dasharray: 3 2; }
#fig-training .tv { fill: #a61e4d; }
#fig-training .th { fill: #1864ab; }
#fig-training .tl { fill: #1e7a36; }
#fig-training .w { fill: #ffffff; font-size: 17px; font-weight: 700; }
#fig-training .screen { fill: #d9d9d9; stroke: #3c3c3c; stroke-width: 2; }
#fig-training .node { fill: var(--fk-ours); }
#fig-training .edge { stroke: var(--fk-ours); stroke-width: 1.3; stroke-opacity: 0.7; }
#fig-training .chip { fill: var(--global-bg-color); stroke: var(--fk-ours); stroke-width: 2; }
</style>
<rect class="panel" x="0" y="15" width="760" height="254" rx="12" />
<rect class="panel" x="0" y="381" width="760" height="258" rx="12" />
<rect class="tag" x="16" y="0" width="385.4" height="30" rx="9" /><text class="tagt" x="208.7" y="21" text-anchor="middle">Training, beforehand, on my computer</text>
<rect class="ours" x="16" y="366" width="327.5" height="30" rx="9" /><text class="tagt" x="179.8" y="387" text-anchor="middle">In your browser, for every chart</text>
<rect class="paper" x="45.5" y="44.5" width="183" height="129.4" /><svg x="46" y="45" width="182" height="128.4" viewBox="0 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="37.5" y="53.5" width="183" height="129.4" /><svg x="38" y="54" width="182" height="128.4" viewBox="380 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="29.5" y="62.5" width="183" height="129.4" /><svg x="30" y="63" width="182" height="128.4" viewBox="760 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="21.5" y="71.5" width="183" height="129.1" /><svg x="22" y="72" width="182" height="128.1" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /></svg>
<rect class="paper" x="276.5" y="58.5" width="207" height="146" /><svg x="277" y="59" width="206" height="145" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /><rect class="found" x="129.5" y="3.5" width="404" height="32" vector-effect="non-scaling-stroke" /><rect class="found" x="209.5" y="55.5" width="244" height="25" vector-effect="non-scaling-stroke" /><rect class="found" x="40.5" y="85.5" width="49" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="144.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="1.5" y="151.5" width="29" height="184" vector-effect="non-scaling-stroke" /><rect class="found" x="544.5" y="178.5" width="73" height="27" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="202.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="205.5" width="66" height="27" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="231.5" width="64" height="23" vector-effect="non-scaling-stroke" /><rect class="found" x="543.5" y="257.5" width="61" height="23" vector-effect="non-scaling-stroke" /><rect class="found" x="48.5" y="261.5" width="41" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="285.5" width="103" height="26" vector-effect="non-scaling-stroke" /><rect class="found" x="518.2" y="286.1" width="24.8" height="20.7" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="320.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="385.6" y="351.8" width="16.3" height="17" vector-effect="non-scaling-stroke" /><rect class="found" x="58.5" y="379.5" width="31" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="228.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="437.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="128.5" y="391.5" width="18" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="332.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="4.5" y="443.5" width="238" height="19" vector-effect="non-scaling-stroke" /></svg>
<rect class="paper" x="531.5" y="58.5" width="207" height="146" /><svg x="532" y="59" width="206" height="145" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /><rect class="o" x="129.5" y="3.5" width="404" height="32" vector-effect="non-scaling-stroke" /><rect class="o" x="209.5" y="55.5" width="244" height="25" vector-effect="non-scaling-stroke" /><rect class="v" x="40.5" y="85.5" width="49" height="21" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="144.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="1.5" y="151.5" width="29" height="184" vector-effect="non-scaling-stroke" /><rect class="l" x="544.5" y="178.5" width="73" height="27" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="202.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="205.5" width="66" height="27" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="231.5" width="64" height="23" vector-effect="non-scaling-stroke" /><rect class="l" x="543.5" y="257.5" width="61" height="23" vector-effect="non-scaling-stroke" /><rect class="v" x="48.5" y="261.5" width="41" height="21" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="285.5" width="103" height="26" vector-effect="non-scaling-stroke" /><rect class="l" x="518.2" y="286.1" width="24.8" height="20.7" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="320.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="385.6" y="351.8" width="16.3" height="17" vector-effect="non-scaling-stroke" /><rect class="v" x="58.5" y="379.5" width="31" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="228.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="437.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="128.5" y="391.5" width="18" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="332.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="4.5" y="443.5" width="238" height="19" vector-effect="non-scaling-stroke" /></svg>
<path class="arrow" d="M239,128 h12 v-7 l14,12 l-14,12 v-7 h-12 Z" />
<path class="arrow" d="M494,128 h12 v-7 l14,12 l-14,12 v-7 h-12 Z" />
<text class="t" x="22" y="235" text-anchor="start">(a) Draw charts with</text><text class="t" x="22" y="256" text-anchor="start">random data</text>
<text class="t" x="277" y="235" text-anchor="start">(b) Find the text and</text><text class="t" x="277" y="256" text-anchor="start">measure it</text>
<text class="t" x="532" y="235" text-anchor="start">(c) Look up the true roles</text>
<rect class="paper" x="25.5" y="410.5" width="199" height="164.7" /><svg x="26" y="411" width="198" height="163.7" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /></svg>
<rect class="paper" x="280.5" y="410.5" width="199" height="164.7" /><svg x="281" y="411" width="198" height="163.7" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="found" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="found" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg>
<rect class="paper" x="535.5" y="410.5" width="199" height="164.7" /><svg x="536" y="411" width="198" height="163.7" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="o" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="l" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="o" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="o" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg>
<rect class="tv" x="563.4" y="475.8" width="97.6" height="30" rx="9" /><text class="w" x="612.2" y="496.8" text-anchor="middle">Vertical</text>
<rect class="th" x="577.9" y="528.8" width="120" height="30" rx="9" /><text class="w" x="637.9" y="549.8" text-anchor="middle">Horizontal</text>
<rect class="tl" x="638.8" y="445.2" width="93.2" height="30" rx="9" /><text class="w" x="685.4" y="466.2" text-anchor="middle">Legend</text>
<path class="arrow" d="M239,490 h12 v-7 l14,12 l-14,12 v-7 h-12 Z" />
<path class="arrow" d="M494,490 h12 v-7 l14,12 l-14,12 v-7 h-12 Z" />
<text class="t" x="22" y="607" text-anchor="start">(d) Take your chart</text>
<text class="t" x="277" y="607" text-anchor="start">(e) Find the text and</text><text class="t" x="277" y="628" text-anchor="start">measure it</text>
<text class="t" x="532" y="607" text-anchor="start">(f) Let the model choose</text><text class="t" x="532" y="628" text-anchor="start">the roles</text>
<path class="lead" d="M380.0,273 V377" />
<rect class="tag" x="279.3" y="310" width="201.5" height="30" rx="9" /><text class="tagt" x="380" y="331" text-anchor="middle">Same code in both</text>
<path class="arrow" d="M630,272 v10 h-7 l12,14 l12,-14 h-7 v-10 Z" />
<rect class="chip" x="601" y="299" width="44" height="44" rx="7" /><line class="edge" x1="623" y1="306.5" x2="637.5" y2="317.5" /><line class="edge" x1="623" y1="306.5" x2="631.8" y2="335.1" /><line class="edge" x1="623" y1="306.5" x2="614.2" y2="335.1" /><line class="edge" x1="623" y1="306.5" x2="608.5" y2="317.5" /><line class="edge" x1="637.5" y1="317.5" x2="631.8" y2="335.1" /><line class="edge" x1="637.5" y1="317.5" x2="614.2" y2="335.1" /><line class="edge" x1="637.5" y1="317.5" x2="608.5" y2="317.5" /><line class="edge" x1="631.8" y1="335.1" x2="614.2" y2="335.1" /><line class="edge" x1="631.8" y1="335.1" x2="608.5" y2="317.5" /><line class="edge" x1="614.2" y1="335.1" x2="608.5" y2="317.5" /><circle class="node" cx="623" cy="306.5" r="3.3" /><circle class="node" cx="637.5" cy="317.5" r="3.3" /><circle class="node" cx="631.8" cy="335.1" r="3.3" /><circle class="node" cx="614.2" cy="335.1" r="3.3" /><circle class="node" cx="608.5" cy="317.5" r="3.3" />
<rect class="chip" x="608" y="303" width="44" height="44" rx="7" /><line class="edge" x1="630" y1="310.5" x2="644.5" y2="321.5" /><line class="edge" x1="630" y1="310.5" x2="638.8" y2="339.1" /><line class="edge" x1="630" y1="310.5" x2="621.2" y2="339.1" /><line class="edge" x1="630" y1="310.5" x2="615.5" y2="321.5" /><line class="edge" x1="644.5" y1="321.5" x2="638.8" y2="339.1" /><line class="edge" x1="644.5" y1="321.5" x2="621.2" y2="339.1" /><line class="edge" x1="644.5" y1="321.5" x2="615.5" y2="321.5" /><line class="edge" x1="638.8" y1="339.1" x2="621.2" y2="339.1" /><line class="edge" x1="638.8" y1="339.1" x2="615.5" y2="321.5" /><line class="edge" x1="621.2" y1="339.1" x2="615.5" y2="321.5" /><circle class="node" cx="630" cy="310.5" r="3.3" /><circle class="node" cx="644.5" cy="321.5" r="3.3" /><circle class="node" cx="638.8" cy="339.1" r="3.3" /><circle class="node" cx="621.2" cy="339.1" r="3.3" /><circle class="node" cx="615.5" cy="321.5" r="3.3" />
<rect class="chip" x="615" y="307" width="44" height="44" rx="7" /><line class="edge" x1="637" y1="314.5" x2="651.5" y2="325.5" /><line class="edge" x1="637" y1="314.5" x2="645.8" y2="343.1" /><line class="edge" x1="637" y1="314.5" x2="628.2" y2="343.1" /><line class="edge" x1="637" y1="314.5" x2="622.5" y2="325.5" /><line class="edge" x1="651.5" y1="325.5" x2="645.8" y2="343.1" /><line class="edge" x1="651.5" y1="325.5" x2="628.2" y2="343.1" /><line class="edge" x1="651.5" y1="325.5" x2="622.5" y2="325.5" /><line class="edge" x1="645.8" y1="343.1" x2="628.2" y2="343.1" /><line class="edge" x1="645.8" y1="343.1" x2="622.5" y2="325.5" /><line class="edge" x1="628.2" y1="343.1" x2="622.5" y2="325.5" /><circle class="node" cx="637" cy="314.5" r="3.3" /><circle class="node" cx="651.5" cy="325.5" r="3.3" /><circle class="node" cx="645.8" cy="343.1" r="3.3" /><circle class="node" cx="628.2" cy="343.1" r="3.3" /><circle class="node" cx="622.5" cy="325.5" r="3.3" />
<path class="arrow" d="M630,354 v10 h-7 l12,14 l12,-14 h-7 v-10 Z" />
<text class="b" x="669" y="319" text-anchor="start">3 trained</text><text class="b" x="669" y="340" text-anchor="start">models</text>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-training-m" viewBox="0 0 340 1134.7" role="img" aria-labelledby="fig-training-m-title fig-training-m-desc" focusable="false">
<title id="fig-training-m-title">How the model is trained, and how the browser uses it.</title>
<desc id="fig-training-m-desc">Two rows of real pictures. Top row, training: a stack of generated charts, then one of them with a box around each piece of text, then the same boxes coloured by their true role: vertical axis, horizontal axis, legend, or none of these. Three small models learn from these roles. Bottom row, in the browser: your chart, then the same chart with a box around each piece of text, then the boxes coloured by the role that the models chose.</desc>
<rect class="panel" x="0" y="15" width="340" height="453.8" rx="12" />
<rect class="paper" x="37.5" y="42.5" width="135" height="95.5" /><svg x="38" y="43" width="134" height="94.5" viewBox="0 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="29.5" y="51.5" width="135" height="95.5" /><svg x="30" y="52" width="134" height="94.5" viewBox="380 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="21.5" y="60.5" width="135" height="95.5" /><svg x="22" y="61" width="134" height="94.5" viewBox="760 0 380 268"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-stack.jpg' | relative_url }}" width="1140" height="268" preserveAspectRatio="none" /></svg><rect class="paper" x="13.5" y="69.5" width="135" height="95.3" /><svg x="14" y="70" width="134" height="94.3" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /></svg>
<text class="t" x="184" y="89" text-anchor="start">(a) Draw charts</text><text class="t" x="184" y="110" text-anchor="start">with random data</text>
<path class="arrow" d="M88,168.3 v12 h-7 l12,14 l12,-14 h-7 v-12 Z" />
<rect class="paper" x="13.5" y="197.8" width="159" height="112.2" /><svg x="14" y="198.3" width="158" height="111.2" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /><rect class="found" x="129.5" y="3.5" width="404" height="32" vector-effect="non-scaling-stroke" /><rect class="found" x="209.5" y="55.5" width="244" height="25" vector-effect="non-scaling-stroke" /><rect class="found" x="40.5" y="85.5" width="49" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="144.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="1.5" y="151.5" width="29" height="184" vector-effect="non-scaling-stroke" /><rect class="found" x="544.5" y="178.5" width="73" height="27" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="202.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="205.5" width="66" height="27" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="231.5" width="64" height="23" vector-effect="non-scaling-stroke" /><rect class="found" x="543.5" y="257.5" width="61" height="23" vector-effect="non-scaling-stroke" /><rect class="found" x="48.5" y="261.5" width="41" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="545.5" y="285.5" width="103" height="26" vector-effect="non-scaling-stroke" /><rect class="found" x="518.2" y="286.1" width="24.8" height="20.7" vector-effect="non-scaling-stroke" /><rect class="found" x="49.5" y="320.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="385.6" y="351.8" width="16.3" height="17" vector-effect="non-scaling-stroke" /><rect class="found" x="58.5" y="379.5" width="31" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="228.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="437.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="128.5" y="391.5" width="18" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="332.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="found" x="4.5" y="443.5" width="238" height="19" vector-effect="non-scaling-stroke" /></svg>
<text class="t" x="184" y="230.3" text-anchor="start">(b) Find the text</text><text class="t" x="184" y="251.3" text-anchor="start">and measure it</text>
<path class="arrow" d="M88,313.5 v12 h-7 l12,14 l12,-14 h-7 v-12 Z" />
<rect class="paper" x="13.5" y="343" width="159" height="112.2" /><svg x="14" y="343.5" width="158" height="111.2" viewBox="0 0 662 466"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-train.png' | relative_url }}" width="662" height="466" preserveAspectRatio="none" /><rect class="o" x="129.5" y="3.5" width="404" height="32" vector-effect="non-scaling-stroke" /><rect class="o" x="209.5" y="55.5" width="244" height="25" vector-effect="non-scaling-stroke" /><rect class="v" x="40.5" y="85.5" width="49" height="21" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="144.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="1.5" y="151.5" width="29" height="184" vector-effect="non-scaling-stroke" /><rect class="l" x="544.5" y="178.5" width="73" height="27" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="202.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="205.5" width="66" height="27" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="231.5" width="64" height="23" vector-effect="non-scaling-stroke" /><rect class="l" x="543.5" y="257.5" width="61" height="23" vector-effect="non-scaling-stroke" /><rect class="v" x="48.5" y="261.5" width="41" height="21" vector-effect="non-scaling-stroke" /><rect class="l" x="545.5" y="285.5" width="103" height="26" vector-effect="non-scaling-stroke" /><rect class="l" x="518.2" y="286.1" width="24.8" height="20.7" vector-effect="non-scaling-stroke" /><rect class="v" x="49.5" y="320.5" width="40" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="385.6" y="351.8" width="16.3" height="17" vector-effect="non-scaling-stroke" /><rect class="v" x="58.5" y="379.5" width="31" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="228.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="437.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="128.5" y="391.5" width="18" height="21" vector-effect="non-scaling-stroke" /><rect class="h" x="332.5" y="391.5" width="27" height="21" vector-effect="non-scaling-stroke" /><rect class="o" x="4.5" y="443.5" width="238" height="19" vector-effect="non-scaling-stroke" /></svg>
<text class="t" x="184" y="375.5" text-anchor="start">(c) Look up the</text><text class="t" x="184" y="396.5" text-anchor="start">true roles</text>
<rect class="tag" x="12" y="0" width="267.9" height="30" rx="9" /><text class="tagt" x="146" y="21" text-anchor="middle">Training, on my computer</text>
<path class="arrow" d="M88,472.8 v10 h-7 l12,14 l12,-14 h-7 v-10 Z" />
<rect class="chip" x="59" y="500.8" width="44" height="44" rx="7" /><line class="edge" x1="81" y1="508.2" x2="95.5" y2="519.2" /><line class="edge" x1="81" y1="508.2" x2="89.8" y2="536.8" /><line class="edge" x1="81" y1="508.2" x2="72.2" y2="536.8" /><line class="edge" x1="81" y1="508.2" x2="66.5" y2="519.2" /><line class="edge" x1="95.5" y1="519.2" x2="89.8" y2="536.8" /><line class="edge" x1="95.5" y1="519.2" x2="72.2" y2="536.8" /><line class="edge" x1="95.5" y1="519.2" x2="66.5" y2="519.2" /><line class="edge" x1="89.8" y1="536.8" x2="72.2" y2="536.8" /><line class="edge" x1="89.8" y1="536.8" x2="66.5" y2="519.2" /><line class="edge" x1="72.2" y1="536.8" x2="66.5" y2="519.2" /><circle class="node" cx="81" cy="508.2" r="3.3" /><circle class="node" cx="95.5" cy="519.2" r="3.3" /><circle class="node" cx="89.8" cy="536.8" r="3.3" /><circle class="node" cx="72.2" cy="536.8" r="3.3" /><circle class="node" cx="66.5" cy="519.2" r="3.3" />
<rect class="chip" x="66" y="504.8" width="44" height="44" rx="7" /><line class="edge" x1="88" y1="512.2" x2="102.5" y2="523.2" /><line class="edge" x1="88" y1="512.2" x2="96.8" y2="540.8" /><line class="edge" x1="88" y1="512.2" x2="79.2" y2="540.8" /><line class="edge" x1="88" y1="512.2" x2="73.5" y2="523.2" /><line class="edge" x1="102.5" y1="523.2" x2="96.8" y2="540.8" /><line class="edge" x1="102.5" y1="523.2" x2="79.2" y2="540.8" /><line class="edge" x1="102.5" y1="523.2" x2="73.5" y2="523.2" /><line class="edge" x1="96.8" y1="540.8" x2="79.2" y2="540.8" /><line class="edge" x1="96.8" y1="540.8" x2="73.5" y2="523.2" /><line class="edge" x1="79.2" y1="540.8" x2="73.5" y2="523.2" /><circle class="node" cx="88" cy="512.2" r="3.3" /><circle class="node" cx="102.5" cy="523.2" r="3.3" /><circle class="node" cx="96.8" cy="540.8" r="3.3" /><circle class="node" cx="79.2" cy="540.8" r="3.3" /><circle class="node" cx="73.5" cy="523.2" r="3.3" />
<rect class="chip" x="73" y="508.8" width="44" height="44" rx="7" /><line class="edge" x1="95" y1="516.2" x2="109.5" y2="527.2" /><line class="edge" x1="95" y1="516.2" x2="103.8" y2="544.8" /><line class="edge" x1="95" y1="516.2" x2="86.2" y2="544.8" /><line class="edge" x1="95" y1="516.2" x2="80.5" y2="527.2" /><line class="edge" x1="109.5" y1="527.2" x2="103.8" y2="544.8" /><line class="edge" x1="109.5" y1="527.2" x2="86.2" y2="544.8" /><line class="edge" x1="109.5" y1="527.2" x2="80.5" y2="527.2" /><line class="edge" x1="103.8" y1="544.8" x2="86.2" y2="544.8" /><line class="edge" x1="103.8" y1="544.8" x2="80.5" y2="527.2" /><line class="edge" x1="86.2" y1="544.8" x2="80.5" y2="527.2" /><circle class="node" cx="95" cy="516.2" r="3.3" /><circle class="node" cx="109.5" cy="527.2" r="3.3" /><circle class="node" cx="103.8" cy="544.8" r="3.3" /><circle class="node" cx="86.2" cy="544.8" r="3.3" /><circle class="node" cx="80.5" cy="527.2" r="3.3" />
<path class="arrow" d="M88,558.8 v10 h-7 l12,14 l12,-14 h-7 v-10 Z" />
<text class="t" x="140" y="522.8" text-anchor="start">3 models learn the</text><text class="t" x="140" y="543.8" text-anchor="start">roles in (c) and choose</text><text class="t" x="140" y="564.8" text-anchor="start">them in (f)</text>
<rect class="panel" x="0" y="600.7673716012085" width="340" height="531.9" rx="12" />
<rect class="paper" x="13.5" y="628.3" width="159" height="131.6" /><svg x="14" y="628.8" width="158" height="130.6" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /></svg>
<text class="t" x="184" y="660.8" text-anchor="start">(d) Take your</text><text class="t" x="184" y="681.8" text-anchor="start">chart</text>
<path class="arrow" d="M88,763.4 v12 h-7 l12,14 l12,-14 h-7 v-12 Z" />
<rect class="paper" x="13.5" y="792.9" width="159" height="131.6" /><svg x="14" y="793.4" width="158" height="130.6" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="found" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="found" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="found" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="found" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="found" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg>
<text class="t" x="184" y="825.4" text-anchor="start">(e) Find the text</text><text class="t" x="184" y="846.4" text-anchor="start">and measure it,</text><text class="t" x="184" y="867.4" text-anchor="start">with the same</text><text class="t" x="184" y="888.4" text-anchor="start">code as (b)</text>
<path class="arrow" d="M88,928 v12 h-7 l12,14 l12,-14 h-7 v-12 Z" />
<rect class="paper" x="13.5" y="957.5" width="159" height="131.6" /><svg x="14" y="958" width="158" height="130.6" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="o" x="335" y="6" width="616" height="44" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="92" width="97" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="112" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="l" x="1234" y="137" width="57" height="34" vector-effect="non-scaling-stroke" /><rect class="l" x="1233" y="182" width="83" height="34" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="210" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="307" width="111" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="404" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="o" x="6" y="407" width="41" height="273" vector-effect="non-scaling-stroke" /><rect class="v" x="58" y="501" width="111" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="599" width="95" height="40" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="696" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="73" y="793" width="96" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="74" y="890" width="95" height="41" vector-effect="non-scaling-stroke" /><rect class="v" x="135" y="988" width="34" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="694" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="880" y="1015" width="84" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="136" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="322" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="508" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="h" x="1066" y="1015" width="85" height="37" vector-effect="non-scaling-stroke" /><rect class="o" x="598" y="1060" width="91" height="41" vector-effect="non-scaling-stroke" /></svg><rect class="tv" x="184" y="1026" width="97.6" height="30" rx="9" /><text class="w" x="232.8" y="1047" text-anchor="middle">Vertical</text><rect class="th" x="184" y="1060" width="120" height="30" rx="9" /><text class="w" x="244" y="1081" text-anchor="middle">Horizontal</text><rect class="tl" x="184" y="1094" width="93.2" height="30" rx="9" /><text class="w" x="230.6" y="1115" text-anchor="middle">Legend</text>
<text class="t" x="184" y="974" text-anchor="start">(f) Let the model</text><text class="t" x="184" y="995" text-anchor="start">choose the roles</text>
<rect class="ours" x="12" y="585.8" width="327.5" height="30" rx="9" /><text class="tagt" x="175.8" y="606.8" text-anchor="middle">In your browser, for every chart</text>
</svg>
<figcaption>Red boxes on the left are labels of the vertical axis, blue ones at the bottom belong to the horizontal axis, and green ones on the right to the legend. Dashed boxes have another role, such as a title. In training, the program that drew the chart knows the true roles (c). In the browser, the trained models have to choose them (f). The boxes are the real ones, drawn slightly larger so that they don't cover the text.</figcaption>
</figure>

This is the setup I trained the model with.

| Part         | Details                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------- |
| Architecture | Transformer with 4 layers, 4 attention heads and a width of 128, about 560,000 parameters |
| Optimizer    | AdamW, with a learning rate of up to 0.001                                                |
| Length       | 12,000 steps with 32 charts each, or about 25 epochs                                      |
| Time         | 6 to 8 minutes for each copy, or about 15 to 20 seconds per epoch                         |
| Hardware     | NVIDIA RTX 3070 with 8 GB of memory, of which PyTorch needed less than 1 GB               |
| Software     | Python 3.12.16, PyTorch 2.14.1, CUDA 13.0                                                 |

The finished model is saved in the ONNX format, which can be opened outside of Python, including in a browser.

### Checking progress on real charts

As usual, I kept the charts for training, validation and testing apart.
The training set is the 15,315 generated charts.
For validation during development, I used generated charts that the model hadn't seen, and 150 real charts.
The test set, with 338 other real charts, comes later in this post.

I trained each version of the model three times, changing nothing but the random start.

| Validation charts, all parts right | First version | Version in the app |
| ---------------------------------- | ------------- | ------------------ |
| Generated charts                   | 89.4%         | 89.1%              |
| 150 real charts                    | 78.0%         | 87.3%              |

<div class="caption">Each number is the average of three training runs. The two versions were scored on different generated charts, and the second set was harder for the rules. The 150 real charts were the same both times.</div>

The version in the app learned from almost six times as many charts, some of them with parts of a web page around them, and it trained for longer.
On the generated charts, the two versions look the same.
On the real charts, the score rises from 78.0% to 87.3%.
Even for a model that learns only from generated charts, it was therefore essential to validate on real ones.

The random start also mattered more than the generated charts showed.
On them, the three runs of the first version were within 0.3 points of each other, but on the real charts they got 74.7%, 78.0% and 81.3%.
That is why the app averages three copies.

## Fitting it into a web page

A method that works in a script still has to work in a browser tab.
The app is written in TypeScript with React.

<figure class="post-figure" id="fig-browser">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-browser-d" viewBox="0 0 760 599" role="img" aria-labelledby="fig-browser-d-title fig-browser-d-desc" focusable="false">
<title id="fig-browser-d-title">What happens in the browser when you press Detect automatically.</title>
<desc id="fig-browser-d-desc">A timeline of 0.8 seconds, drawn to scale. On the page, you press Detect automatically, and 0.8 seconds later the three boxes appear on the chart. In the background, finding the text takes 0.57 seconds with a text detector of 1.6 megabytes. Measuring the boxes and choosing their roles takes 0.12 seconds with the small model of 3.1 megabytes. Reading the axis names takes 0.07 seconds with a text reader of 4.1 megabytes. ONNX Runtime Web, 3.9 megabytes, runs the three models as WebAssembly. The sizes are those of the compressed downloads.</desc>
<style>
#fig-browser { --fk-panel: #ececec; --fk-tag: #4a4a4a; --fk-tagt: #ffffff; --fk-ours: #0b72c4; --fk-line: #4a4a4a; --fk-arrow: #8c8c8c; --fk-v: #a61e4d; --fk-h: #1864ab; --fk-l: #1e7a36; }
html[data-theme="dark"] #fig-browser { --fk-panel: #2f2f31; --fk-tag: #dedede; --fk-tagt: #161616; --fk-ours: #6bb8f5; --fk-line: #dedede; --fk-arrow: #9a9a9a; --fk-v: #f58ab0; --fk-h: #7cbcf5; --fk-l: #7ed492; }
#fig-browser .t { fill: var(--global-text-color); font-size: 17px; }
#fig-browser .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-browser .panel { fill: var(--fk-panel); }
#fig-browser .tag { fill: var(--fk-tag); }
#fig-browser .ours { fill: var(--fk-ours); }
#fig-browser .tagt { fill: var(--fk-tagt); font-size: 17px; font-weight: 700; }
#fig-browser .paper { fill: #ffffff; stroke: #8c8c8c; stroke-width: 1; }
#fig-browser .lead { fill: none; stroke: var(--fk-line); stroke-width: 2; }
#fig-browser .arrow { fill: var(--fk-arrow); }
#fig-browser .found { fill: none; stroke: #1c1c1c; stroke-width: 0.8; }
#fig-browser .v { fill: #a61e4d; fill-opacity: 0.22; stroke: #a61e4d; stroke-width: 0.8; }
#fig-browser .h { fill: #1864ab; fill-opacity: 0.22; stroke: #1864ab; stroke-width: 0.8; }
#fig-browser .l { fill: #1e7a36; fill-opacity: 0.22; stroke: #1e7a36; stroke-width: 0.8; }
#fig-browser .o { fill: none; stroke: #6b6b6b; stroke-width: 0.8; stroke-dasharray: 3 2; }
#fig-browser .tv { fill: #a61e4d; }
#fig-browser .th { fill: #1864ab; }
#fig-browser .tl { fill: #1e7a36; }
#fig-browser .w { fill: #ffffff; font-size: 17px; font-weight: 700; }
#fig-browser .screen { fill: #d9d9d9; stroke: #3c3c3c; stroke-width: 2; }
#fig-browser .node { fill: var(--fk-ours); }
#fig-browser .edge { stroke: var(--fk-ours); stroke-width: 1.3; stroke-opacity: 0.7; }
#fig-browser .chip { fill: var(--global-bg-color); stroke: var(--fk-ours); stroke-width: 2; }
#fig-browser .s1 { fill: #0b72c4; }
#fig-browser .s2 { fill: #8a4fa8; }
#fig-browser .s3 { fill: #b35400; }
#fig-browser .file { fill: var(--fk-ours); }
#fig-browser .s2, .s3 { stroke: none; }
</style>
<rect class="panel" x="0" y="15" width="760" height="200" rx="12" />
<rect class="tag" x="16" y="0" width="270.9" height="30" rx="9" /><text class="tagt" x="151.5" y="21" text-anchor="middle">What you see on the page</text>
<rect class="paper" x="17.5" y="42.5" width="187" height="154.8" /><svg x="18" y="43" width="186" height="153.8" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /></svg>
<rect class="paper" x="555.5" y="42.5" width="187" height="154.8" /><svg x="556" y="43" width="186" height="153.8" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="v" x="58.9" y="112.9" width="109.2" height="911.2" vector-effect="non-scaling-stroke" /><rect class="h" x="136.9" y="1015.9" width="1013.2" height="35.2" vector-effect="non-scaling-stroke" /><rect class="l" x="1156.6" y="89.7" width="188.4" height="128.7" vector-effect="non-scaling-stroke" /></svg>
<text class="b" x="218" y="63" text-anchor="start">You press</text><text class="b" x="218" y="84" text-anchor="start">"Detect</text><text class="b" x="218" y="105" text-anchor="start">automatically"</text>
<text class="b" x="542" y="149" text-anchor="end">The boxes appear,</text><text class="b" x="542" y="170" text-anchor="end">0.8 seconds later</text>
<rect class="panel" x="0" y="255" width="760" height="342" rx="12" />
<path class="lead" d="M19,198.77843866171003 V287" />
<path class="lead" d="M704.8,287 V198.77843866171003" />
<rect class="ours" x="232.2" y="240" width="295.5" height="30" rx="9" /><text class="tagt" x="380" y="261" text-anchor="middle">What runs in the background</text>
<rect class="s1" x="19" y="287" width="514.8" height="44" rx="4" />
<rect class="s2" x="535.8" y="287" width="103.9" height="44" rx="4" />
<rect class="s3" x="641.6" y="287" width="63.2" height="44" rx="4" />
<line class="lead" x1="18" y1="338" x2="18" y2="345" /><text class="t" x="18" y="363" text-anchor="start">0 s</text>
<line class="lead" x1="199" y1="338" x2="199" y2="345" /><text class="t" x="199" y="363" text-anchor="middle">0.2 s</text>
<line class="lead" x1="380" y1="338" x2="380" y2="345" /><text class="t" x="380" y="363" text-anchor="middle">0.4 s</text>
<line class="lead" x1="561" y1="338" x2="561" y2="345" /><text class="t" x="561" y="363" text-anchor="middle">0.6 s</text>
<line class="lead" x1="742" y1="338" x2="742" y2="345" /><text class="t" x="742" y="363" text-anchor="end">0.8 s</text>
<text class="w" x="276.4" y="316" text-anchor="middle">Finding the text, 0.57 s</text>
<path class="lead" d="M56.8,331 V455.6" />
<rect class="s1" x="27.1" y="457.6" width="35.4" height="35.4" rx="4" /><text class="b" x="72.5" y="447" text-anchor="start">Find the text</text><text class="t" x="72.5" y="469" text-anchor="start">Text detector</text><text class="t" x="72.5" y="490" text-anchor="start">1.6 MB</text>
<text class="w" x="587.7" y="316" text-anchor="middle">0.12 s</text>
<path class="lead" d="M587.7,331 V371 q0,8 -8,8 H246.6 q-8,0 -8,8 V441.7" />
<rect class="s2" x="214" y="443.7" width="49.3" height="49.3" rx="4" /><text class="b" x="273.3" y="447" text-anchor="start">Choose the roles</text><text class="t" x="273.3" y="469" text-anchor="start">Small model</text><text class="t" x="273.3" y="490" text-anchor="start">3.1 MB</text>
<text class="w" x="673.2" y="316" text-anchor="middle">0.07 s</text>
<path class="lead" d="M673.2,331 V385 q0,8 -8,8 H498.3 q-8,0 -8,8 V434.3" />
<rect class="s3" x="462" y="436.3" width="56.7" height="56.7" rx="4" /><text class="b" x="528.7" y="447" text-anchor="start">Read the axis names</text><text class="t" x="528.7" y="469" text-anchor="start">Text reader</text><text class="t" x="528.7" y="490" text-anchor="start">4.1 MB</text>
<path class="lead" d="M18,502 H742" />
<rect class="tag" x="27.1" y="512.7" width="55.3" height="55.3" rx="4" />
<text class="b" x="92.3" y="536" text-anchor="start">ONNX Runtime Web</text><text class="t" x="92.3" y="558" text-anchor="start">runs the three models as WebAssembly, 3.9 MB</text>
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-browser-m" viewBox="0 0 340 1023.5" role="img" aria-labelledby="fig-browser-m-title fig-browser-m-desc" focusable="false">
<title id="fig-browser-m-title">What happens in the browser when you press Detect automatically.</title>
<desc id="fig-browser-m-desc">A timeline of 0.8 seconds, drawn to scale. On the page, you press Detect automatically, and 0.8 seconds later the three boxes appear on the chart. In the background, finding the text takes 0.57 seconds with a text detector of 1.6 megabytes. Measuring the boxes and choosing their roles takes 0.12 seconds with the small model of 3.1 megabytes. Reading the axis names takes 0.07 seconds with a text reader of 4.1 megabytes. ONNX Runtime Web, 3.9 megabytes, runs the three models as WebAssembly. The sizes are those of the compressed downloads.</desc>
<rect class="panel" x="0" y="15" width="340" height="181.2" rx="12" />
<rect class="paper" x="13.5" y="42.5" width="167" height="138.2" /><svg x="14" y="43" width="166" height="137.2" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /></svg>
<text class="b" x="192" y="65" text-anchor="start">You press</text><text class="b" x="192" y="86" text-anchor="start">"Detect</text><text class="b" x="192" y="107" text-anchor="start">automatically"</text>
<rect class="tag" x="12" y="0" width="270.9" height="30" rx="9" /><text class="tagt" x="147.5" y="21" text-anchor="middle">What you see on the page</text>
<rect class="panel" x="0" y="236.2" width="340" height="562" rx="12" />
<rect class="ours" x="12" y="221.2" width="295.5" height="30" rx="9" /><text class="tagt" x="159.8" y="242.2" text-anchor="middle">What runs in the background</text>
<rect class="s1" x="14" y="271.2" width="40" height="283.5" rx="4" />
<path class="lead" d="M54,413 H66 V415 H76" /><rect class="s1" x="76" y="401.1" width="27.8" height="27.8" rx="4" /><text class="b" x="113.8" y="399" text-anchor="start">Find the text</text><text class="t" x="113.8" y="420" text-anchor="start">0.57 seconds</text><text class="t" x="113.8" y="441" text-anchor="start">Text detector, 1.6 MB</text>
<rect class="s2" x="14" y="556.7" width="40" height="56.5" rx="4" />
<path class="lead" d="M54,585 H66 V573.7 H76" /><rect class="s2" x="76" y="554.4" width="38.7" height="38.7" rx="4" /><text class="b" x="124.7" y="557.7" text-anchor="start">Choose the roles</text><text class="t" x="124.7" y="578.7" text-anchor="start">0.12 seconds</text><text class="t" x="124.7" y="599.7" text-anchor="start">Small model, 3.1 MB</text>
<rect class="s3" x="14" y="615.2" width="40" height="34" rx="4" />
<path class="lead" d="M54,632.2 H66 V690.2 H76" /><rect class="s3" x="76" y="668" width="44.5" height="44.5" rx="4" /><text class="b" x="130.5" y="674.2" text-anchor="start">Read the axis names</text><text class="t" x="130.5" y="695.2" text-anchor="start">0.07 seconds</text><text class="t" x="130.5" y="716.2" text-anchor="start">Text reader, 4.1 MB</text>
<path class="lead" d="M14,722.2 H326" />
<rect class="tag" x="14" y="736.8" width="43.4" height="43.4" rx="4" />
<text class="b" x="67.4" y="754.2" text-anchor="start">ONNX Runtime Web</text><text class="t" x="67.4" y="775.2" text-anchor="start">runs all three, 3.9 MB</text>
<text class="t" x="62" y="284.2" text-anchor="start">0 s</text>
<text class="t" x="14" y="670.2" text-anchor="start">0.8 s</text>
<rect class="panel" x="0" y="838.2" width="340" height="181.2" rx="12" />
<rect class="paper" x="13.5" y="865.7" width="167" height="138.2" /><svg x="14" y="866.2" width="166" height="137.2" viewBox="0 0 1345 1112"><image href="{{ '/assets/img/posts/chart-analysis-in-the-browser-pipe-chart.png' | relative_url }}" width="1345" height="1112" preserveAspectRatio="none" /><rect class="v" x="58.9" y="112.9" width="109.2" height="911.2" vector-effect="non-scaling-stroke" /><rect class="h" x="136.9" y="1015.9" width="1013.2" height="35.2" vector-effect="non-scaling-stroke" /><rect class="l" x="1156.6" y="89.7" width="188.4" height="128.7" vector-effect="non-scaling-stroke" /></svg>
<text class="b" x="192" y="888.2" text-anchor="start">The boxes</text><text class="b" x="192" y="909.2" text-anchor="start">appear, 0.8</text><text class="b" x="192" y="930.2" text-anchor="start">seconds later</text>
<rect class="tag" x="12" y="823.2" width="189.3" height="30" rx="9" /><text class="tagt" x="106.6" y="844.2" text-anchor="middle">Back on the page</text>
</svg>
<figcaption>One run of "Accurate", with the times drawn to scale. Each square is something that the browser downloads at the first use and then keeps, and its area shows the size of the compressed download. "Choose the roles" includes measuring the boxes. The times are medians from my desktop computer, without using its graphics card, on the app's 12 example charts once the models are loaded. The median of the whole run is 0.78 seconds.</figcaption>
</figure>

- **Running the models.** [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) runs them as WebAssembly, a format for programs that run in the browser at close to normal speed. Using several processor threads would need special headers that GitHub Pages can't send, so each model runs on one.
- **Keeping the page responsive.** The analysis runs in a worker, a background thread of the browser, so the page keeps responding in the meantime.
- **Downloading the files.** "Accurate" downloads about 13 MB, and "Fast", the version with rules only, about 10 MB. This happens only when you first press the button, and the browser keeps the files for the next visit.
- **Waiting.** On my desktop computer, the first chart takes 2 to 3 seconds, because the models have to be loaded, and the following ones 0.7 to 0.8 seconds. I haven't measured a laptop or a phone.

Two common ways to make a model smaller worked only in part.
Storing its numbers in 8 bits made one detector I tried less than a third of the size, but it took 2.3 seconds instead of 0.4.
Storing them in 16 bits works well for the small model, and that is how the app stores it.
When I did the same to a text detector, however, it found only about half of the labels on a graphics card.
I still don't know why.
Since then I check whether a smaller file gives the same answers, and not only whether it runs.

Even small things needed their own fix.
The text reader kept putting spaces into vertical axis names, such as "Inhabitants in m illions".
No threshold on the gaps solved it, because some real spaces were narrower than the false ones.
What worked was a list of English words: if the pieces form a word together and one of them isn't a word by itself, the app joins them.

## How well it works

For the test I set aside 338 real charts, in two groups that I chose before I had any result.

- **256 charts give the main result.** They come from five sources: [Statista](https://www.statista.com/), [Our World in Data](https://ourworldindata.org/), the [OECD](https://www.oecd.org/), the [Pew Research Center](https://www.pewresearch.org/), and the [VisAnatomy](https://visanatomy.github.io/) collection {% cite chen2024visanatomy --file external_refs %}. I took the charts of the first four from the [ChartQA](https://github.com/vis-nlp/ChartQA) dataset {% cite masry2022chartqa --file external_refs %}.
- **The other 82 are reported separately, further down.** They come from scientific papers and Excel files. One of the methods I compare with, a large detector from NVIDIA, names both of these sources as training data, so a comparison on them could favour it.

No method was trained or adjusted on any of the 338 charts, and each method was scored on them once.
I had AI mark the correct boxes, and kept this apart from the work on the methods.

The five sources differ in size, from 30 charts to 103.
I therefore calculated the percentage of right charts for each source and took the average of the five, so that each source counts equally.

<figure class="post-figure" id="fig-results">
<svg class="fig-desktop" xmlns="http://www.w3.org/2000/svg" id="fig-results-d" viewBox="0 0 760 338" role="img" aria-labelledby="fig-results-d-title fig-results-d-desc" focusable="false">
<title id="fig-results-d-title">Results on the sealed test.</title>
<desc id="fig-results-d-desc">Percentage of charts displayed right, with 95 percent intervals. Rules, first version: 75.0, from 69.2 to 80.4. Rules, now “Fast”: 82.2, from 77.5 to 86.6. Small model, first version: 78.1, from 73.0 to 82.8. Small model, now “Accurate”: 90.0, from 86.2 to 93.5. Large detector, graphics card: 89.0, from 85.3 to 92.5. Large detector, processor only: 83.7, from 78.9 to 88.3.</desc>
<style>
#fig-results { --global-theme-color: #0b72c4; --global-bg-color-accent: #ececec; --c-v: #a61e4d; --c-h: #1864ab; --c-l: #1e7a36; }
html[data-theme="dark"] #fig-results { --global-theme-color: #6bb8f5; --global-bg-color-accent: #2f2f31; --c-v: #f58ab0; --c-h: #7cbcf5; --c-l: #7ed492; }
#fig-results .bg { fill: var(--global-bg-color); }
#fig-results .grid { stroke: var(--global-divider-color); stroke-opacity: 0.4; stroke-width: 1; }
#fig-results .t { fill: var(--global-text-color); font-size: 17px; }
#fig-results .b { fill: var(--global-text-color); font-size: 17px; font-weight: 700; }
#fig-results .halo { paint-order: stroke; stroke: var(--global-bg-color); stroke-width: 6px; stroke-linejoin: round; }
#fig-results .ci { stroke: var(--global-theme-color); stroke-width: 3; }
#fig-results .on { fill: var(--global-theme-color); stroke: var(--global-theme-color); stroke-width: 3; }
#fig-results .off { fill: var(--global-bg-color); stroke: var(--global-theme-color); stroke-width: 3; }
</style>
<rect class="bg" x="0" y="0" width="760" height="338" />
<line class="grid" x1="300" y1="8" x2="300" y2="276" /><text class="t" x="300" y="298" text-anchor="middle">60</text>
<line class="grid" x1="396.5" y1="8" x2="396.5" y2="276" /><text class="t" x="396.5" y="298" text-anchor="middle">70</text>
<line class="grid" x1="493" y1="8" x2="493" y2="276" /><text class="t" x="493" y="298" text-anchor="middle">80</text>
<line class="grid" x1="589.5" y1="8" x2="589.5" y2="276" /><text class="t" x="589.5" y="298" text-anchor="middle">90</text>
<line class="grid" x1="686" y1="8" x2="686" y2="276" /><text class="t" x="686" y="298" text-anchor="middle">100</text>
<text class="t" x="493" y="324" text-anchor="middle">Charts with all parts displayed right, mean of five sources (%)</text>
<text class="t" x="280" y="36" text-anchor="end">Rules, first version</text><text class="b" x="756" y="36" text-anchor="end">75.0</text>
<line class="ci" x1="388.8" y1="30" x2="496.9" y2="30" /><circle class="off" cx="444.8" cy="30" r="7" />
<text class="b" x="280" y="80" text-anchor="end">Rules, now “Fast”</text><text class="b" x="756" y="80" text-anchor="end">82.2</text>
<line class="ci" x1="468.9" y1="74" x2="556.7" y2="74" /><circle class="on" cx="514.2" cy="74" r="7" />
<text class="t" x="280" y="124" text-anchor="end">Small model, first version</text><text class="b" x="756" y="124" text-anchor="end">78.1</text>
<line class="ci" x1="425.4" y1="118" x2="520" y2="118" /><circle class="off" cx="474.7" cy="118" r="7" />
<text class="b" x="280" y="168" text-anchor="end">Small model, now “Accurate”</text><text class="b" x="756" y="168" text-anchor="end">90.0</text>
<line class="ci" x1="552.8" y1="162" x2="623.3" y2="162" /><circle class="on" cx="589.5" cy="162" r="7" />
<text class="t" x="280" y="212" text-anchor="end">Large detector, graphics card</text><text class="b" x="756" y="212" text-anchor="end">89.0</text>
<line class="ci" x1="544.1" y1="206" x2="613.6" y2="206" /><circle class="off" cx="579.8" cy="206" r="7" />
<text class="t" x="280" y="256" text-anchor="end">Large detector, processor only</text><text class="b" x="756" y="256" text-anchor="end">83.7</text>
<line class="ci" x1="482.4" y1="250" x2="573.1" y2="250" /><circle class="off" cx="528.7" cy="250" r="7" />
</svg>
<svg class="fig-mobile" xmlns="http://www.w3.org/2000/svg" id="fig-results-m" viewBox="0 0 340 470" role="img" aria-labelledby="fig-results-m-title fig-results-m-desc" focusable="false">
<title id="fig-results-m-title">Results on the sealed test.</title>
<desc id="fig-results-m-desc">Percentage of charts displayed right, with 95 percent intervals. Rules, first version: 75.0, from 69.2 to 80.4. Rules, now “Fast”: 82.2, from 77.5 to 86.6. Small model, first version: 78.1, from 73.0 to 82.8. Small model, now “Accurate”: 90.0, from 86.2 to 93.5. Large detector, graphics card: 89.0, from 85.3 to 92.5. Large detector, processor only: 83.7, from 78.9 to 88.3.</desc>
<rect class="bg" x="0" y="0" width="340" height="470" />
<line class="grid" x1="20" y1="8" x2="20" y2="408" /><text class="t" x="20" y="430" text-anchor="middle">60</text>
<line class="grid" x1="95" y1="8" x2="95" y2="408" /><text class="t" x="95" y="430" text-anchor="middle">70</text>
<line class="grid" x1="170" y1="8" x2="170" y2="408" /><text class="t" x="170" y="430" text-anchor="middle">80</text>
<line class="grid" x1="245" y1="8" x2="245" y2="408" /><text class="t" x="245" y="430" text-anchor="middle">90</text>
<line class="grid" x1="320" y1="8" x2="320" y2="408" /><text class="t" x="320" y="430" text-anchor="middle">100</text>
<text class="t" x="170" y="456" text-anchor="middle">Charts right, mean of five sources (%)</text>
<text class="t halo" x="4" y="34">Rules, first version</text><text class="b halo" x="336" y="34" text-anchor="end">75.0</text>
<line class="ci" x1="89" y1="54" x2="173" y2="54" /><circle class="off" cx="132.5" cy="54" r="7" />
<text class="b halo" x="4" y="100">Rules, now “Fast”</text><text class="b halo" x="336" y="100" text-anchor="end">82.2</text>
<line class="ci" x1="151.2" y1="120" x2="219.5" y2="120" /><circle class="on" cx="186.5" cy="120" r="7" />
<text class="t halo" x="4" y="166">Small model, first version</text><text class="b halo" x="336" y="166" text-anchor="end">78.1</text>
<line class="ci" x1="117.5" y1="186" x2="191" y2="186" /><circle class="off" cx="155.7" cy="186" r="7" />
<text class="b halo" x="4" y="232">Small model, now “Accurate”</text><text class="b halo" x="336" y="232" text-anchor="end">90.0</text>
<line class="ci" x1="216.5" y1="252" x2="271.2" y2="252" /><circle class="on" cx="245" cy="252" r="7" />
<text class="t halo" x="4" y="298">Large detector, graphics card</text><text class="b halo" x="336" y="298" text-anchor="end">89.0</text>
<line class="ci" x1="209.7" y1="318" x2="263.8" y2="318" /><circle class="off" cx="237.5" cy="318" r="7" />
<text class="t halo" x="4" y="364">Large detector, processor only</text><text class="b halo" x="336" y="364" text-anchor="end">83.7</text>
<line class="ci" x1="161.8" y1="384" x2="232.2" y2="384" /><circle class="off" cx="197.8" cy="384" r="7" />
</svg>
<figcaption>Results on 256 real charts from five sources, with 95% intervals. Each dot is the average of the five sources' percentages. Filled dots and bold names are methods in the app.</figcaption>
</figure>

| Method                         | Five-source mean | 95% interval | In the app |
| ------------------------------ | ---------------- | ------------ | ---------- |
| Rules, first version           | 75.0%            | 69.2 to 80.4 | no         |
| Rules, now "Fast"              | 82.2%            | 77.5 to 86.6 | yes        |
| Small model, first version     | 78.1%            | 73.0 to 82.8 | no         |
| Small model, now "Accurate"    | 90.0%            | 86.2 to 93.5 | yes        |
| Large detector, graphics card  | 89.0%            | 85.3 to 92.5 | no         |
| Large detector, processor only | 83.7%            | 78.9 to 88.3 | no         |

For the intervals, I drew the charts of each source again at random 10,000 times, and took the middle 95% of the averages.

The large detector is NVIDIA's [Nemotron Graphic Elements](https://huggingface.co/nvidia/nemotron-graphic-elements-v1), with my own rules to group what it finds.
It is a very good model, but visitors would have to download about 57 MB, and without a graphics card it took 10 seconds or more per chart.

There are two things to keep in mind when reading these numbers.

- **"Accurate" against "Fast" was not a comparison I had planned before the test.** On the 150 real validation charts, "Accurate" got 135 right and "Fast" got 137. These are plain counts and not averages over sources. The gap in the table describes this test and doesn't prove that one is better everywhere.
- **The charts from Excel files were harder.** Of the 82 charts in the second group, "Accurate" got 90.0% of the 40 from papers right, but only 76.2% of the 42 from Excel files.

## Where it still fails, and why

Most of what is left is about legends.
On the five test sources, "Accurate" was right on 95.9% of the horizontal axes and 98.0% of the vertical axes, but on 90.9% of the legends, again as averages over the sources.
It also showed a legend on 9 of the 141 charts that have none.
An axis is a regular thing, while a legend can be anywhere and can look like almost anything.

To see why it fails, I ran it on 260 generated charts that it hadn't been trained on, and on the app's 12 example charts.
From the misses I picked six by hand, because each one shows a different kind of mistake, and followed them through each step.
They show how the method can fail, but not how often.
The box in each picture is what the app marked as the legend, except in the last one.

<div class="row mt-3">
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-title.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A legend with three circles for 3.5, 3.0 and 2.5. The box holds the circles and numbers, but not the title above them, Ridership (bn per year)." %}
    <div class="caption"><strong>1. The title is left out.</strong></div>
  </div>
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-sample.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A legend reading Display ads, blue dot, Direct, green dot. The box ends just before the green dot." %}
    <div class="caption"><strong>2. The last colour is cut off.</strong></div>
  </div>
</div>
<div class="row mt-3">
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-colorbar.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A heatmap with a rainbow colour bar above it. The box holds the numbers under the bar, but not the bar itself." %}
    <div class="caption"><strong>3. The numbers without the colours.</strong></div>
  </div>
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-caption.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The lower part of a scatter plot without a legend. The box is around the figure caption, Fig. 4. Rainfall vs. training steps measured in 2023." %}
    <div class="caption"><strong>4. A caption taken for a legend.</strong></div>
  </div>
</div>
<div class="row mt-3">
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-pie.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A pie chart with a row of five legend entries below it. The box holds the entries, and also the lower half of the pie." %}
    <div class="caption"><strong>5. Half a pie in the legend.</strong></div>
  </div>
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-crowded.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A bar chart with its horizontal axis labels at the top, close together. There are boxes around the vertical axis and the legend, but none around the labels at the top." %}
    <div class="caption"><strong>6. No horizontal axis at all.</strong></div>
  </div>
</div>

1. **The title is left out.** This is one of the app's own example charts. The model gave the title the role "other". Without the title, you can't tell what the circle sizes mean. "Fast" gets this chart right, which is one reason it is still in the app.
2. **The last colour is cut off.** Here the colour samples come after the names. "Direct" has a sample on both sides, and my code always takes the left one, which belongs to "Display ads". This is a mistake in my code, not in the model.
3. **The numbers without the colours.** The model correctly took the numbers for part of a colour bar. The bar itself has no text, so a separate piece of code looks for it, and that code didn't recognise this one.
4. **A caption taken for a legend.** The code that looks for colour samples took the small word "vs." for one. The caption then looked like two entries with a sample between them. The model can't correct this, because it doesn't know what the words say.
5. **Half a pie in the legend.** The text detector took a piece of the pie for text. The model gave it the role of a legend entry with a probability of 0.55, just above the limit of 0.5, and one wrong piece was enough to stretch the box.
6. **No horizontal axis at all.** The labels stand so close together that they were read as one long line. The app doesn't accept a single label as an axis, so it dropped the axis.

Several of these mistakes start outside the model, in the code that finds the text, looks for colours and puts the boxes together.

"Fast" fails in its own ways.
It needs a colour sample beside each name, so it finds no legend when the lines differ only in the shape of their markers.
On 60 generated charts of this kind it found none of the legends, while "Accurate" found all 60.
It is also easier to fool with links and icons.

<div class="row justify-content-center mt-3">
  <div class="col-sm-8">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-miss-links.png" class="img-fluid rounded z-depth-1" zoomable=true alt="A bar chart without a legend. A box is drawn around four links with icons in the corner of the page: Copy link, Save image, Embed and Download data." %}
    <div class="caption">"Fast" takes four links with icons for a legend. "Accurate" correctly finds none in this chart.</div>
  </div>
</div>

Some charts are a question of design more than of detection.
When the names are written at the ends of the lines, is that a legend?
Someone who has zoomed in on the other end of the chart can't see them, so I lean towards yes, but I haven't tested this with anyone.

### Figures with several charts

Figures in research papers often hold several charts side by side or on top of each other.
"Accurate" and "Fast" return only one box for each axis, so on such a figure they have to pick one chart's axis, or join several into one.

<div class="row mt-3">
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-panels-one.png" class="img-fluid rounded z-depth-1" zoomable=true alt="Two bar charts side by side, Actual and Target, each with its own vertical axis. Only the axis of the left chart has a box." %}
    <div class="caption">"Accurate" finds the vertical axis of the left chart only.</div>
  </div>
  <div class="col-sm-6">
    {% include figure.liquid path="assets/img/posts/chart-analysis-in-the-browser-panels-all.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The same two bar charts. The vertical axis of each chart now has its own box." %}
    <div class="caption">"Several charts" finds both.</div>
  </div>
</div>

For these figures, the app has a third choice called "Several charts".
It is the same kind of small model, trained on the same generated charts, but it learned to mark the axis labels of every chart in the figure.
While you move the cursor, the app picks the axis that belongs to that place.

I tested it on 60 figures from research papers that it had never been tried on, and asked at how many cursor positions the app would show the correct axis.
I had AI mark the correct axes twice, independently, and checked the result myself before the test.
Some of the marked chart areas were slightly off, but moving their edges by up to 10% barely changed the results.

| At the cursor                   | "Accurate" | "Several charts" |
| ------------------------------- | ---------- | ---------------- |
| Correct vertical axis           | 54.0%      | 88.7%            |
| Correct horizontal axis         | 57.1%      | 87.3%            |
| Another chart's vertical axis   | 41.4%      | 3.7%             |
| Another chart's horizontal axis | 36.8%      | 5.4%             |

<div class="caption">Averages over the figures. The rest are positions where the app would show no labels or no axis. Legends were not part of this test.</div>

Showing another chart's axis is the most harmful of these mistakes, because the numbers look plausible, so I'm happy that it became much rarer.

I also ran both on 100 figures with a single chart, and there "Several charts" failed the limit I had set.
I had decided beforehand that at most 3 of them may get worse, but 6 did, while 2 got better.
For this, I had AI compare pairs of pictures in random order, without telling it which method had drawn which boxes.
Three of the six were tables or text that had been drawn like a chart, and neither method was correct on them.
In the others, "Several charts" lost a part of an axis or drew one that isn't there.

"Accurate" is therefore still the method the app starts with.
If you choose "Several charts", it applies to that picture only, and the next one starts with your usual method again.

### Checking the answer

Because the app can be wrong in many ways, **it shows you what it found before using it.**
It draws the boxes, and you can move, resize or redraw any of them.
I know that checking a box is also visual work, and for some people with low vision it can be tiring.
Still, I'd rather show an uncertain answer as something to check than present it as a fact.

## If you want to go deeper

These are the works I would start with.

- **Poco and Heer** {% cite poco2017reverse --file external_refs %} for the idea of giving each piece of text a role. If you read only one, read this one.
- **FigureSeer** {% cite siegel2016figureseer --file external_refs %} for reading axes and legends in research figures, and **ReVision** {% cite savva2011revision --file external_refs %} for where much of this started.
- **Liao and colleagues** {% cite liao2020db --file external_refs %} for the kind of text detector the app uses.
- **The code** of the app, including the models, is [on GitHub](https://github.com/tomfluff/oncursor).

## Conclusion

I started out thinking that I needed a better model.
Most of the progress came from other places: from asking a smaller question, from scoring what a person would see, and from looking at the charts that failed.

If you have a chart that is hard to read, [try it in the app](https://visual-context.github.io/app/).
Open the Chart Library, choose "Upload your own", and press "Detect automatically".
If it gets your chart wrong, I'd love to [hear about it](https://github.com/tomfluff/oncursor/issues).

<!-- prettier-ignore-start -->
> The example charts in the app and in this post are based on VLAT {% cite lee2017vlat --file external_refs %} and Mini-VLAT {% cite pandey2023minivlat --file external_refs %}. We recreated them by hand. This project was done with help from AI (Claude). For example, it wrote the programs that drew the training charts, and it ran many of the tests.
{: .block-tip }
<!-- prettier-ignore-end -->

## References

<div class="publications no_toc_section">
{% bibliography --file papers --cited --group_by none %}
{% bibliography --file external_refs --cited --group_by none %}
</div>

<script src="/assets/js/posts/chart-analysis-in-the-browser.js" defer></script>
