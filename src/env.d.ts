/// <reference types="astro/client" />

declare module "*.JPEG" {
	const src: import("astro").ImageMetadata;
	export default src;
}
