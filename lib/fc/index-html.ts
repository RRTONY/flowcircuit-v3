// The single page shell (build 8 public/index.html). __BASE__ is replaced with the base path when served.
export const INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f4f6f8" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0d1726" media="(prefers-color-scheme: dark)">
<title>FlowCircuit</title>
<meta name="description" content="See where work flows through you and your team, and where it gets stuck. A research instrument for development use only.">
<base href="__BASE__/">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="favicon.svg">
<link rel="preload" href="fonts/cormorant-garamond-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="fonts/jost-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="styles.css">
<script type="module" src="js/main.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top" role="banner">
  <div class="top-in">
    <a class="brand" href="__BASE__/">
      <svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><path class="brand-wire" d="M10 10H30V30H10Z"/><path class="brand-wire" d="M10 10L20 20L30 10M10 30L20 20L30 30"/><circle cx="10" cy="10" r="4.5" class="f-spark"/><circle cx="30" cy="10" r="4.5" class="f-amplifier"/><circle cx="30" cy="30" r="4.5" class="f-filter"/><circle cx="10" cy="30" r="4.5" class="f-ground"/><circle cx="20" cy="20" r="5" class="f-conductor"/></svg>
      <span>FlowCircuit</span>
    </a>
    <nav class="nav" id="nav" aria-label="Main"></nav>
  </div>
</header>
<main id="main" tabindex="-1"><div class="sk sk-title"></div><div class="sk sk-block"></div></main>
<div id="toasts" class="toasts" role="status" aria-live="polite"></div>
<footer class="foot">
  <div class="foot-in">
    <p class="status-label">Research instrument. Development use only. Not a hiring, firing or promotion tool.</p>
    <p><a href="__BASE__/how-scoring-works">How scores are computed</a><span aria-hidden="true"> / </span><a href="__BASE__/privacy">Your data</a></p>
  </div>
</footer>
</body>
</html>
`;

export const indexHtml = (basePath: string) => INDEX_HTML.replaceAll('__BASE__', basePath);
