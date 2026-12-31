# Complete Guide to Writing Posts

This comprehensive guide covers all available features and formatting options for writing posts in this Jekyll-based academic website. Each feature includes examples and implementation details.

## Table of Contents

- [Front Matter Configuration](#front-matter-configuration)
- [Basic Formatting](#basic-formatting)
- [Images and Media](#images-and-media)
- [Code and Syntax Highlighting](#code-and-syntax-highlighting)
- [Mathematical Content](#mathematical-content)
- [Interactive Elements](#interactive-elements)
- [Layouts and Organization](#layouts-and-organization)
- [Advanced Features](#advanced-features)
- [Bootstrap Classes Reference](#bootstrap-classes-reference)

## Front Matter Configuration

Every post starts with YAML front matter containing metadata and configuration options:

### Essential Front Matter

```yaml
---
layout: post # Layout type: post or page
title: "Your Post Title" # Post title
date: 2024-01-15 10:30:00 # Publication date (YYYY-MM-DD HH:MM:SS)
description: "Brief post description" # Meta description for SEO
tags: tag1 tag2 tag3 # Space-separated tags
categories: sample-posts # Post categories
---
```

### Optional Front Matter

```yaml
---
# Visual settings
thumbnail: assets/img/thumbnail.jpg # Post thumbnail image
featured: true # Feature this post

# Comment systems
giscus_comments: true # Enable Giscus comments
disqus_comments: true # Enable Disqus comments

# Related content
related_posts: true # Show related posts
related_publications: true # Show related publications

# Table of contents
toc:
  beginning: true # Outline at the top of the post
  sidebar: left # Optional, for long posts: outline beside the text on wide screens

# Feature toggles
pretty_table: true # Enable Bootstrap tables
tabs: true # Enable tab functionality
pseudocode: true # Enable pseudocode rendering
tikzjax: true # Enable TikZ diagrams
code_diff: true # Enable code diff highlighting
map: true # Enable map functionality

# Media galleries
images:
  compare: true # Enable image comparison
  slider: true # Enable image slider
  lightbox2: true # Enable Lightbox2 gallery
  photoswipe: true # Enable PhotoSwipe gallery
  spotlight: true # Enable Spotlight gallery
  venobox: true # Enable Venobox gallery

# Charts and visualizations
mermaid:
  enabled: true # Enable Mermaid diagrams
  zoomable: true # Make diagrams zoomable

chart:
  chartjs: true # Enable Chart.js
  echarts: true # Enable ECharts
  vega_lite: true # Enable Vega-Lite

# References
bibliography: filename.bib # Bibliography file
---
```

### Scheduling a post

To publish a post later, give it a future `date` and push it as usual. Jekyll skips posts dated in the future, so it stays off the site, the blog list, the feed, and the pinned posts until then. The deploy workflow rebuilds the site every day at 00:20 UTC (09:20 in Tokyo), though GitHub often starts it several hours late. The post goes live at the first rebuild after its date and time, so use `09:00:00+0900` to have it appear that same day in Japan. Future-dated news items wait in the same way (`_plugins/scheduled_news.rb`). Name the file after the new date too, for example `_posts/2026-11-01-uist-2026-doctoral-symposium.md`. The URL comes from the year and the slug, so it doesn't change.

Anything that links to a scheduled post breaks until the post is live, and the link check on GitHub will fail. Make such links conditional, as in `_news/2026-08-08-uist-2026-doctoral-symposium-accepted.md`:

```liquid
{% assign ds_post = site.posts | where: 'slug', 'uist-2026-doctoral-symposium' | first %}
{% if ds_post %} I wrote more about it [on the blog]({{ ds_post.url | relative_url }}).{% endif %}
```

To preview a scheduled post locally, add `--future` to the build command.

## Basic Formatting

### Text Formatting

```markdown
**Bold text** or **bold text**
_Italic text_ or _italic text_
~~Strikethrough text~~
`Inline code`

> Blockquotes for important text
> Multi-line blockquotes work too

## Headers

### Sub-headers

#### Sub-sub-headers
```

### Lists

```markdown
# Unordered lists

- Item 1
- Item 2
  - Nested item
  - Another nested item

# Ordered lists

1. First item
2. Second item
   1. Nested numbered item
   2. Another nested item

# Task lists

- [x] Completed task
- [ ] Incomplete task
  - [x] Nested completed task
  - [ ] Nested incomplete task
```

### Links

```markdown
[Link text](https://example.com)
<https://example.com>
[Link with title](https://example.com "Title text")
<a href="https://example.com">HTML link</a>
```

### Custom Blockquotes (Callouts)

Add custom styled blockquotes with special classes. **Important:** Wrap callouts with `<!-- prettier-ignore-start -->` and `<!-- prettier-ignore-end -->` comments to preserve formatting:

```markdown
<!-- prettier-ignore-start -->
> ##### TIP
>
> This is a helpful tip for readers
{: .block-tip }
<!-- prettier-ignore-end -->

<!-- prettier-ignore-start -->
> ##### WARNING
>
> This is an important warning
{: .block-warning }
<!-- prettier-ignore-end -->

<!-- prettier-ignore-start -->
> ##### DANGER
>
> This indicates dangerous operations
{: .block-danger }
<!-- prettier-ignore-end -->
```

**Example:**

```markdown
<!-- prettier-ignore-start -->
> **Fun fact:** the station name roughly translates to Plum Hill.
{: .block-note }
<!-- prettier-ignore-end -->
```

## Images and Media

### Basic Images

```liquid
{%
  include figure.liquid
  path="assets/img/image.jpg"
  class="img-fluid rounded z-depth-1"
  zoomable=true
  loading="eager"
%}
```

### Image Galleries with Bootstrap Grid

```html
<div class="row mt-3">
  <div class="col-sm mt-3 mt-md-0">
    {% include figure.liquid loading="eager" path="assets/img/1.jpg" class="img-fluid rounded z-depth-1" zoomable=true %}
  </div>
  <div class="col-sm mt-3 mt-md-0">
    {% include figure.liquid loading="eager" path="assets/img/2.jpg" class="img-fluid rounded z-depth-1" zoomable=true %}
  </div>
  <div class="col-sm mt-3 mt-md-0">
    {% include figure.liquid loading="eager" path="assets/img/3.jpg" class="img-fluid rounded z-depth-1" zoomable=true %}
  </div>
</div>
<div class="caption">Caption text for the image gallery</div>
```

### Advanced Image Features

#### Image Slider (Swiper)

```html
<swiper-container keyboard="true" navigation="true" pagination="true" pagination-clickable="true" pagination-dynamic-bullets="true" rewind="true">
  <swiper-slide>{% include figure.liquid loading="eager" path="assets/img/1.jpg" class="img-fluid rounded z-depth-1" %}</swiper-slide>
  <swiper-slide>{% include figure.liquid loading="eager" path="assets/img/2.jpg" class="img-fluid rounded z-depth-1" %}</swiper-slide>
</swiper-container>
```

#### Image Comparison Slider

```html
<img-comparison-slider>
  {% include figure.liquid path="assets/img/before.jpg" class="img-fluid rounded z-depth-1" slot="first" %} {% include figure.liquid
  path="assets/img/after.jpg" class="img-fluid rounded z-depth-1" slot="second" %}
</img-comparison-slider>
```

#### Photo Gallery Libraries

**Lightbox2:**

```html
<a href="path/to/large-image.jpg" data-lightbox="gallery-name">
  <img src="path/to/thumbnail.jpg" />
</a>
<a href="path/to/large-image2.jpg" data-lightbox="gallery-name">
  <img src="path/to/thumbnail2.jpg" />
</a>
```

**PhotoSwipe:**

```html
<div class="pswp-gallery pswp-gallery--single-column" id="gallery--example">
  <a href="path/to/large-image.jpg" data-pswp-width="1669" data-pswp-height="2500" target="_blank">
    <img src="path/to/thumbnail.jpg" alt="" />
  </a>
</div>
```

### Videos

> Recommended responsive wrapper

```liquid
<div class="row justify-content-center mt-3">
  <div class="col-12 col-md-8">
    <div class="video-wrapper-16x9">
      {%
        include video.liquid
        path="https://www.youtube.com/embed/VIDEO_ID"         class="responsive-iframe"
      %}
    </div>
    <div class="caption">Caption to the video.</div>
  </div>
</div>
```

```liquid
# Local video
{%
  include video.liquid
  path="assets/video/video.mp4"
  class="img-fluid rounded z-depth-1"
  controls=true
  autoplay=true
%}

# YouTube embed
{%
  include video.liquid
  path="https://www.youtube.com/embed/VIDEO_ID"
  class="img-fluid rounded z-depth-1"
%}

# Vimeo embed
{%
  include video.liquid
  path="https://player.vimeo.com/video/VIDEO_ID?h=HASH&title=0&byline=0&portrait=0"
  class="img-fluid rounded z-depth-1"
%}
```

### Audio

```liquid
# Local audio
{%
  include audio.liquid
  path="assets/audio/audio.mp3"
  controls=true
%}

# Remote audio
{%
  include audio.liquid
  path="https://example.com/audio.mp3"
  controls=true
%}
```

### Audio narration

A post can offer a "Listen to this article" player between the header and the body. Set `audio` in the front matter to turn it on. Posts without `audio` render as before and load none of the player's CSS or JS.

```yaml
audio: /assets/audio/posts/2026-11-01-uist-2026-doctoral-symposium.mp3 # required: turns the player on
audio_note: "Narrated with a synthetic voice" # optional: short credit line under "Listen to this article"
audio_peaks: /assets/audio/posts/other-name.peaks.json # optional: only if not at the default path; false turns the waveform off
audio_chapters: /assets/audio/posts/other-name.chapters.json # optional: only if not at the default path; false turns chapters off
```

Keep the narration and its sidecar files together in `assets/audio/posts/`, named after the post file without `.md`:

| File                   | What it is                                  |
| ---------------------- | ------------------------------------------- |
| `<slug>.mp3`           | the narration                               |
| `<slug>.peaks.json`    | waveform peaks (optional)                   |
| `<slug>.chapters.json` | chapter markers and chapter list (optional) |

The build picks up sidecars at the default paths automatically, so usually only `audio` (and `audio_note`) go in the front matter. Without a peaks file the player shows a plain progress bar; without a chapters file there is no chapter list. If the `audio` file itself is missing at build time, no player renders.

**Waveform peaks.** Generate them with the script in `bin/` (needs `python3` and `ffmpeg`, nothing else):

```bash
bin/audio_peaks.py assets/audio/posts/<slug>.mp3   # writes <slug>.peaks.json next to it
bin/audio_peaks.py assets/audio/posts/*.mp3        # all narrations at once
```

The output is `{"version": 1, "duration": 483.2, "peaks": [0.41, 0.87, ...]}`: the duration in seconds and 800 levels between 0 and 1 (`--count` changes the number). The browser draws the waveform from this file, so it never downloads the whole MP3 just to show it.

**Chapters.** A JSON list of start times in seconds and plain-text titles. The order doesn't matter; the player sorts it:

```json
[
  { "t": 0, "title": "Introduction" },
  { "t": 95.5, "title": "Why magnification hides context" },
  { "t": 212, "title": "Being in control of what I see" }
]
```

Chapters show as markers on the waveform, as a "Chapters" list that jumps to each section, and as previous/next track on lock screens and headphones.

**Making the narration.** Narrations are rendered locally with Kokoro: one voice reads Yotam's text, and a second narrator voice reads titles, descriptions and other people's words. The scripts, the pronunciation lexicon and the step-by-step workflow are in `_narration/` (start with `_narration/README.md`).

**Behaviour.** The player remembers the chosen speed across posts and the listening position per post (in `localStorage`). With the timeline focused, the arrow keys move 5 seconds, Page Up/Down 30 seconds, Home/End jump to the start/end, and Space plays or pauses. Nothing is bound at page level, so screen reader keys are untouched.

## Code and Syntax Highlighting

### Basic Code Blocks

````markdown
```python
def hello_world():
    print("Hello, World!")
    return True
```
````

### Code with Line Numbers

<!-- prettier-ignore -->
```liquid
{% highlight python linenos %}
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)
{% endhighlight %}
```

### Code in Lists

For code blocks in lists, indent by **(3 × bullet_indent_level)** spaces:

````markdown
1. First item with code:

   ```python
   print("Hello from list!")
   ```
````

2. Nested list with code:
   1. Nested item:

      ```python
      print("Nested code block")
      ```

`````

### Code Diff Visualization

Add `code_diff: true` to front matter, then use:

````markdown
```diff2html
diff --git a/file.js b/file.js
index 0000001..0ddf2ba
--- a/file.js
+++ b/file.js
@@ -1 +1 @@
-console.log("Hello World!")
+console.log("Hello from Diff2Html!")
`````

`````

### Pseudocode

Add `pseudocode: true` to front matter:

````markdown
```pseudocode
\begin{algorithm}
\caption{Algorithm Name}
\begin{algorithmic}
\PROCEDURE{ProcedureName}{$$parameter1, parameter2$$}
    \IF{$$condition$$}
        \STATE $$variable = value$$
        \RETURN $$result$$
    \ENDIF
\ENDPROCEDURE
\end{algorithmic}
\end{algorithm}
```
`````

### Tabs for Code Examples

Add `tabs: true` to front matter:

````liquid
{% tabs example-name %}

{% tab example-name python %}
```python print("Python example")
````

{% endtab %}

{% tab example-name javascript %}

```javascript
console.log("JavaScript example");
```

{% endtab %}

{% endtabs %}

````

## Mathematical Content

### Inline Math

```markdown
Use single dollars for inline math: $ E = mc^2 $
Or double dollars: $$ E = mc^2 $$
````

### Display Math

```markdown
$$
\sum_{k=1}^\infty |\langle x, e_k \rangle|^2 \leq \|x\|^2
$$
```

### Numbered Equations

```latex
\begin{equation}
\label{eq:important-equation}
\left( \sum_{k=1}^n a_k b_k \right)^2 \leq \left( \sum_{k=1}^n a_k^2 \right) \left( \sum_{k=1}^n b_k^2 \right)
\end{equation}
```

Reference equations with: `\eqref{eq:important-equation}`

### TikZ Diagrams

Add `tikzjax: true` to front matter:

```html
<script type="text/tikz">
  \begin{tikzpicture}
      \draw[red,fill=black!60!red] (0,0) circle [radius=1.5];
      \draw[green,fill=black!60!green] (0,0) circle [x radius=1.5cm, y radius=10mm];
      \draw[blue,fill=black!60!blue] (0,0) circle [x radius=1cm, y radius=5mm, rotate=30];
  \end{tikzpicture}
</script>
```

## Interactive Elements

### Charts and Visualizations

#### Chart.js

Add `chart: { chartjs: true }` to front matter:

````markdown
```chartjs
{
  "type": "line",
  "data": {
    "labels": ["Jan", "Feb", "Mar", "Apr", "May"],
    "datasets": [{
      "label": "Dataset",
      "data": [65, 59, 80, 81, 56],
      "borderColor": "rgba(75,192,192,1)",
      "backgroundColor": "rgba(75,192,192,0.4)"
    }]
  },
  "options": {}
}
```
````

#### Mermaid Diagrams

Add `mermaid: { enabled: true, zoomable: true }` to front matter:

````markdown
```mermaid
sequenceDiagram
    participant A as Alice
    participant B as Bob
    A->>B: Hello Bob!
    B-->>A: Hello Alice!
```
````

#### Interactive Plots with Plotly

```html
<div class="l-page">
  <iframe
    src="{{ '/assets/plotly/demo.html' | relative_url }}"
    frameborder="0"
    scrolling="no"
    height="500px"
    width="100%"
    style="border: 1px dashed grey;"
  ></iframe>
</div>
```

### Details/Collapsible Boxes

```liquid
{% details Click here for more details %}
Hidden content that can include **markdown**, math $$ x^2 $$, and `code`.
{% enddetails %}
```

### Social Media Embeds

#### Twitter

```liquid
# Single tweet
{% twitter https://twitter.com/username/status/123456789 %}

# Timeline
{% twitter https://twitter.com/username maxwidth=500 limit=3 %}
```

## Layouts and Organization

### Tables

#### Simple Markdown Tables

Add `pretty_table: true` to front matter:

```markdown
| Left aligned | Center aligned | Right aligned |
| :----------- | :------------: | ------------: |
| Left 1       |    center 1    |       right 1 |
| Left 2       |    center 2    |       right 2 |
```

#### Bootstrap Tables with Data

```html
<table data-toggle="table" data-url="{{ '/assets/json/data.json' | relative_url }}">
  <thead>
    <tr>
      <th data-field="id">ID</th>
      <th data-field="name">Name</th>
      <th data-field="price">Price</th>
    </tr>
  </thead>
</table>
```

#### Advanced Bootstrap Tables

```html
<table
  data-click-to-select="true"
  data-height="460"
  data-pagination="true"
  data-search="true"
  data-toggle="table"
  data-url="{{ '/assets/json/data.json' | relative_url }}"
>
  <thead>
    <tr>
      <th data-checkbox="true"></th>
      <th data-field="id" data-halign="left" data-align="center" data-sortable="true">ID</th>
      <th data-field="name" data-halign="center" data-align="right" data-sortable="true">Name</th>
    </tr>
  </thead>
</table>
```

### Jupyter Notebooks

```liquid
{::nomarkdown}
{% assign jupyter_path = 'assets/jupyter/notebook.ipynb' | relative_url %}
{% capture notebook_exists %}{% file_exists assets/jupyter/notebook.ipynb %}{% endcapture %}
{% if notebook_exists == 'true' %}
  {% jupyter_notebook jupyter_path %}
{% else %}
  <p>Notebook not found.</p>
{% endif %}
{:/nomarkdown}
```

## Advanced Features

### Bibliography and Citations

Add `related_publications: true` and `bibliography: filename.bib` to front matter:

```liquid
# Simple citation
{% cite author2024paper %}

# Multiple citations
{% cite author2024paper smith2023study %}

# Long reference
{% reference author2024paper %}

# Quote from paper
{% quote author2024paper %}
Your quoted text here.
{% endquote %}
```

Selecting a citation in a post opens a small box with the paper's title, authors, venue and link. The box is filled from the post's list of references, so the paper has to be in that list: use `related_publications: true`, or `{% bibliography %}` in the text. One `{% cite %}` with several papers shows all of them. The script is in `assets/js/site.js`, the styles are at the end of `_sass/_site.scss`.

### Outline Beside the Text

For long posts, add both lines to the front matter of a normal post:

```yaml
toc:
  beginning: true
  sidebar: left
```

On wide screens the outline sits in the margin to the left of the text, stays in view and highlights the current section. Where the margin is too narrow (phones, small windows, zoomed pages, larger text from the Display menu), the outline at the top of the post shows instead, so keep `beginning: true` as well. The styles are at the end of `_sass/_site.scss`.

The Distill layout is switched off in `_config.yml` (December 2026), because it leaves out the summary, the audio player, the author note, the related posts and the comments.

### Custom Styles

Add custom CSS in front matter:

```yaml
_styles: >
  .custom-class {
    background: #f0f0f0;
    padding: 20px;
    border-radius: 5px;
  }
```

## Bootstrap Classes Reference

> **Since the al-folio v1 migration (October 2026) the site does not load Bootstrap.** al_folio_core's Tailwind build keeps the common grid, spacing, image and flex classes below, and `_sass/_site.scss` adds `row-cols-sm-*` and `col-md-7`. These classes from the examples below no longer exist and render unstyled: `alert*`, `bg-dark`, `bg-light`, `bg-primary`, `border-top`, `border-bottom`, `border-primary`, `btn-lg`, `btn-primary`, `btn-success`, `card-header`, `card-footer`, `col-lg-*`, `d-inline`, `font-italic`, `img-thumbnail`, `text-primary`, `text-secondary`, `z-depth-2`. Check a class against the built `assets/css/tailwind.css` before relying on it.

### Grid System

```html
<div class="container">
  <div class="row">
    <div class="col-12 col-md-6 col-lg-4">Column</div>
    <div class="col-12 col-md-6 col-lg-8">Column</div>
  </div>
</div>
```

### Spacing Classes

```html
<!-- Margins -->
<div class="m-3">Margin all sides</div>
<div class="mt-3 mb-2">Margin top and bottom</div>
<div class="mx-auto">Center horizontally</div>

<!-- Padding -->
<div class="p-4">Padding all sides</div>
<div class="px-3 py-2">Padding horizontal and vertical</div>
```

### Image Classes

```html
<img class="img-fluid" />
<!-- Responsive image -->
<img class="img-thumbnail" />
<!-- Bordered image -->
<img class="rounded" />
<!-- Rounded corners -->
<img class="rounded-circle" />
<!-- Circular image -->
<img class="z-depth-1" />
<!-- Shadow depth 1 -->
<img class="z-depth-2" />
<!-- Shadow depth 2 -->
```

### Text Utilities

```html
<p class="text-left">Left aligned</p>
<p class="text-center">Center aligned</p>
<p class="text-right">Right aligned</p>
<p class="text-justify">Justified</p>

<p class="text-primary">Primary color</p>
<p class="text-secondary">Secondary color</p>
<p class="text-success">Success color</p>
<p class="text-warning">Warning color</p>
<p class="text-danger">Danger color</p>

<p class="font-weight-bold">Bold text</p>
<p class="font-weight-light">Light text</p>
<p class="font-italic">Italic text</p>
```

### Display and Visibility

```html
<div class="d-none">Hidden</div>
<div class="d-block">Block display</div>
<div class="d-inline">Inline display</div>
<div class="d-flex">Flex container</div>

<div class="d-none d-md-block">Hidden on small, visible on medium+</div>
<div class="d-block d-md-none">Visible on small, hidden on medium+</div>
```

### Flexbox Utilities

```html
<div class="d-flex justify-content-center">Centered content</div>
<div class="d-flex justify-content-between">Space between</div>
<div class="d-flex align-items-center">Vertically centered</div>
<div class="d-flex flex-column">Column direction</div>
<div class="d-flex flex-wrap">Wrap items</div>
```

### Button Classes

```html
<button class="btn btn-primary">Primary button</button>
<button class="btn btn-secondary">Secondary button</button>
<button class="btn btn-success">Success button</button>
<button class="btn btn-outline-primary">Outline button</button>
<button class="btn btn-sm">Small button</button>
<button class="btn btn-lg">Large button</button>
```

### Alert Classes

```html
<div class="alert alert-primary">Primary alert</div>
<div class="alert alert-success">Success alert</div>
<div class="alert alert-warning">Warning alert</div>
<div class="alert alert-danger">Danger alert</div>
<div class="alert alert-info">Info alert</div>
```

Or with markdown

```text
> ### TITLE TEXT
>
> Text and details.
{: .block-tip}

> ### TITLE TEXT
>
> Text and details.
{: .block-note}

> ### TITLE TEXT
>
> Text and details.
{: .block-warning}

> ### TITLE TEXT
>
> Text and details.
{: .block-danger}
```

### Card Components

```html
<div class="card">
  <div class="card-header">Card Header</div>
  <div class="card-body">
    <h5 class="card-title">Card Title</h5>
    <p class="card-text">Card content</p>
    <a href="#" class="btn btn-primary">Action</a>
  </div>
  <div class="card-footer">Card Footer</div>
</div>
```

### Border and Background

```html
<div class="border border-primary">Primary border</div>
<div class="border-top border-bottom">Top and bottom borders</div>
<div class="rounded-lg">Large rounded corners</div>

<div class="bg-primary text-white">Primary background</div>
<div class="bg-light">Light background</div>
<div class="bg-dark text-white">Dark background</div>
```

## Best Practices

1. **File Naming**: Use the format `YYYY-MM-DD-title-with-hyphens.md`
2. **Images**: Store in `assets/img/` and optimize for web
3. **Performance**: Use `loading="eager"` for above-the-fold images, `loading="lazy"` for others
4. **Accessibility**: Always include alt text for images
5. **SEO**: Write descriptive titles and meta descriptions
6. **Mobile**: Test responsive layouts with Bootstrap grid classes
7. **Content**: Use headers hierarchically (H1 → H2 → H3)

This guide covers all available features. Mix and match components based on your content needs, and always test the final output to ensure proper rendering.
