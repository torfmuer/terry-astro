import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

// Every project photo lives in src/images and is referenced from src/data/projects.ts
// by its "/src/images/<file>" path. Resolving through this helper means a typo in the
// data file fails the build with a clear message instead of shipping a broken image.
const modules = import.meta.glob<{ default: ImageMetadata }>("/src/images/*.{JPG,jpg,jpeg,JPEG,png}", {
	eager: true,
});

export function projectImage(path: string): ImageMetadata {
	const mod = modules[path];
	if (!mod) {
		throw new Error(`Project image not found: "${path}". Check the gallery paths in src/data/projects.ts.`);
	}
	return mod.default;
}

/**
 * Photos are straight off a phone (4032×3024, ~4 MB each). Never render one without a
 * width list: a page that shows many full-size photos at once exhausts the memory of
 * mobile Safari and the tab crashes. These ladders keep each photo to a few hundred KB.
 *
 * Pass the largest value as `width` too, so Astro doesn't also generate an unused
 * full-resolution fallback file.
 */
export const WIDTHS: Record<"strip" | "thumb" | "card" | "slide", number[]> = {
	/** Gallery thumbnail strip (64×48 on screen). */
	strip: [128, 192],
	/** Small cards, e.g. the home page carousel. */
	thumb: [480, 800],
	/** Half-width photos and portfolio cards. */
	card: [480, 800, 1280],
	/** Project gallery slideshow and its enlarged view. */
	slide: [640, 960, 1280, 1920],
};

export const maxWidth = (ladder: number[]) => ladder[ladder.length - 1];

/** `sizes` for photos that fill half the content width on desktop and all of it on phones. */
export const HALF_WIDTH_SIZES = "(max-width: 980px) 100vw, 640px";

/**
 * The src/srcset Astro's <Image> would produce, for an <img> the page loads on demand
 * (slides that aren't showing yet keep these in data- attributes until needed).
 */
export async function responsiveSources(meta: ImageMetadata, widths: number[]) {
	const img = await getImage({ src: meta, width: maxWidth(widths), widths });
	return {
		src: img.src,
		srcset: img.srcSet.attribute,
		width: Number(img.attributes.width),
		height: Number(img.attributes.height),
	};
}
