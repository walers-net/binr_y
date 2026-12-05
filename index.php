<?php
date_default_timezone_set('Europe/Luxembourg');

$published = 1787738676;
$modified = filemtime(__FILE__) ?: $published;

$datePublished = date(DATE_ATOM, $published);
$dateModified = date(DATE_ATOM, $modified);
$version = date('y.md', $modified);

$siteName = 'alto_6';
$authorName = 'Pascal Walers';
$authorUrl = 'https://pascal.walers.net/';
$authorId = $authorUrl . '#person';
$pageTitle = $siteName . ' - Private Network and Infrastructure';
$pageDescription = "$siteName is a private network and infrastructure project maintained by $authorName.";
$canonicalUrl = 'https://alto-6.net/';
$pageLanguage = 'en';
$timePageUrl = $canonicalUrl . 'time/';
$fullLogoPath = 'images/alto_6.png';
$fullLogoUrl = $canonicalUrl . $fullLogoPath;
$brandLogoPath = 'images/a_6.png';
$socialImagePath = 'images/banner.jpg';
$socialImageUrl = $canonicalUrl . $socialImagePath;
$socialImageAlt = 'alto_6 — Private Network and Infrastructure on a binary-pattern background';
$socialImageFile = __DIR__ . '/' . $socialImagePath;
$socialImageInfo = is_file($socialImageFile) ? getimagesize($socialImageFile) : false;
$socialImageDimensions = $socialImageInfo === false ? [] : [
	'width' => $socialImageInfo[0],
	'height' => $socialImageInfo[1],
];
$escape = static function (string $value): string {
	return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};
?>

<!DOCTYPE html>
<!-- -

                                   ###
     #### #     #####  ###        #
    #   # #       #   #   #       ####
    #   # #       #   #   #       #   #
     ## #  ####   #    ###  #####  ###

                      - by Pascal Walers -->

<html lang="<?= $escape($pageLanguage) ?>" prefix="og: https://ogp.me/ns#">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">

	<title><?= $escape($pageTitle) ?></title>
	<meta name="description" content="<?= $escape($pageDescription) ?>">
	<link rel="canonical" href="<?= $escape($canonicalUrl) ?>">

	<link rel="me" title="pakal" href="https://pakal.org/">
	<link rel="me" title="alto_6" href="https://alto-6.net/">
	<link rel="me" title="Github" href="https://github.com/walers-net">
	<link rel="me" title="LinkedIn" href="https://www.linkedin.com/in/pascal-walers/">

	<meta name="format-detection" content="telephone=no, date=no">

	<link rel="icon" href="/favicon.ico" sizes="48x48">
	<link rel="icon" type="image/svg+xml" href="/favicon/favicon.svg">
	<link rel="apple-touch-icon" href="/favicon/apple-touch-icon.png">

	<!-- Open Graph and Cards -->
	<meta property="og:type" content="website">
	<meta property="og:title" content="<?= $escape($pageTitle) ?>">
	<meta property="og:description" content="<?= $escape($pageDescription) ?>">
	<meta property="og:url" content="<?= $escape($canonicalUrl) ?>">
	<meta property="og:site_name" content="<?= $escape($siteName) ?>">
	<meta property="og:image" content="<?= $escape($socialImageUrl) ?>">
	<?php if ($socialImageInfo !== false): ?>
	<meta property="og:image:type" content="<?= $escape($socialImageInfo['mime']) ?>">
	<meta property="og:image:width" content="<?= $socialImageDimensions['width'] ?>">
	<meta property="og:image:height" content="<?= $socialImageDimensions['height'] ?>">
	<?php endif; ?>
	<meta property="og:image:alt" content="<?= $escape($socialImageAlt) ?>">

	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="<?= $escape($pageTitle) ?>">
	<meta name="twitter:description" content="<?= $escape($pageDescription) ?>">
	<meta name="twitter:image" content="<?= $escape($socialImageUrl) ?>">
	<meta name="twitter:image:alt" content="<?= $escape($socialImageAlt) ?>">

	<!-- a_6 v<?= $version ?> -->
	<meta name="generator" content="a_6 v<?= $version ?>">

	<link rel="stylesheet" href="/css/binr_y.css">
	<link rel="stylesheet" href="/css/alto_6.css">

	<script type="module">
		import { startBinry } from '/js/binr_y.js';

		const canvas = document.getElementById('binr_y');
		if (canvas) {
			startBinry(canvas, {
				mode: 'sized',
				width: '100%',
				height: '90%',
				message: 'alto_6 - Private Network and Infrastructure by Pascal Walers - Luxembourg',
				cellSize: 17,
				edgeRows: 15,
			});
		}
	</script>

	<script type="application/ld+json">
	<?= json_encode([
		'@context' => 'https://schema.org',
		'@graph' => [
			[
				'@type' => 'WebSite',
				'@id' => $canonicalUrl . '#website',
				'url' => $canonicalUrl,
				'name' => $siteName,
				'description' => $pageDescription,
				'hasPart' => ['@id' => $timePageUrl . '#webpage'],
				'inLanguage' => $pageLanguage,
				'about' => ['@id' => $canonicalUrl . '#brand'],
				'creator' => ['@id' => $authorId],
				'publisher' => ['@id' => $authorId],
			],
			[
				'@type' => 'WebPage',
				'@id' => $canonicalUrl . '#webpage',
				'url' => $canonicalUrl,
				'name' => $pageTitle,
				'headline' => $pageTitle,
				'description' => $pageDescription,
				'isPartOf' => ['@id' => $canonicalUrl . '#website'],
				'mainEntity' => ['@id' => $canonicalUrl . '#brand'],
				'about' => ['@id' => $canonicalUrl . '#brand'],
				'primaryImageOfPage' => ['@id' => $canonicalUrl . '#logofull'],
				'inLanguage' => $pageLanguage,
				'datePublished' => $datePublished,
				'dateModified' => $dateModified,
				'significantLink' => [$timePageUrl],
			],
			[
				'@type' => 'Brand',
				'@id' => $canonicalUrl . '#brand',
				'name' => $siteName,
				'alternateName' => 'alto-6',
				'url' => $canonicalUrl,
				'description' => $pageDescription,
				'logo' => ['@id' => $canonicalUrl . '#logo'],
				'owner' => ['@id' => $authorId],
			],
			[
				'@type' => 'WebPage',
				'@id' => $timePageUrl . '#webpage',
				'url' => $timePageUrl,
				'name' => 'a Stratum 2 Time server | a_S2Ts',
				'description' => 'Public IPv6-only Stratum 2 NTP server in Luxembourg.',
				'inLanguage' => 'en',
				'mainEntity' => ['@id' => $timePageUrl . '#service'],
				'isPartOf' => ['@id' => $canonicalUrl . '#website'],
			],
			[
				'@type' => 'Service',
				'@id' => $timePageUrl . '#service',
				'url' => $timePageUrl,
				'name' => 'a_S2Ts',
				'description' => 'A public IPv6-only Stratum 2 Network Time Protocol (NTP) service operated by alto_6 and maintained by Pascal Walers.',
				'serviceType' => 'Network Time Protocol (NTP) Service',
				'mainEntityOfPage' => ['@id' => $timePageUrl . '#webpage'],
				'provider' => ['@id' => $authorId],
				'owner' => ['@id' => $authorId],
				'areaServed' => [
					'@type' => 'Country',
					'name' => 'Luxembourg',
				],
			],
			[
				'@type' => 'ImageObject',
				'@id' => $canonicalUrl . '#logofull',
				'url' => $fullLogoUrl,
				'contentUrl' => $fullLogoUrl,
				'width' => 1122,
				'height' => 165,
				'caption' => 'Full alto_6 logo',
				'representativeOfPage' => true,
			],
			[
				'@type' => 'ImageObject',
				'@id' => $canonicalUrl . '#logo',
				'url' => $canonicalUrl . $brandLogoPath,
				'contentUrl' => $canonicalUrl . $brandLogoPath,
				'width' => 533,
				'height' => 533,
				'caption' => 'Square alto_6 Logo',
			],
			[
				'@type' => 'Person',
				'@id' => $authorId,
				'name' => $authorName,
				'alternateName' => [
					'P. Walers',
					'Walers Pascal',
				],
				'jobTitle' => [
					'System Administrator',
					'Network Administrator',
					'Time Service Operator',
				],
				'url' => $authorUrl,
				'brand' => ['@id' => $canonicalUrl . '#brand'],
				'sameAs' => [
					'https://www.linkedin.com/in/pascal-walers/',
					'https://github.com/walers-net',
				],
			],
		],
	], JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) ?>
	</script>

	<script
		defer
		src="https://umami.alto-6.net/script.js"
		data-website-id="fc291b63-46c6-42c7-8185-a7b033c3305d"
		data-performance="true"
	></script>
</head>
<body>
	<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden></canvas>
	<main class="alto_6-banner">
		<img src="/<?= $escape($fullLogoPath) ?>" width="1122" height="165" alt="alto_6">
		<h1>Private Network and Infrastructure</h1>
	</main>

	<footer>
		<a href="/time/">a Stratum 2</a>
		<span class="site-version">[<u>a6</u> v<?= $version ?>]</span>
	</footer>

</body>
</html>
