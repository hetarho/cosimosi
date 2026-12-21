/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Star_Meta_GistInputs */

const en_star_meta_gist = /** @type {(inputs: Star_Meta_GistInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Gist`)
};

const ko_star_meta_gist = /** @type {(inputs: Star_Meta_GistInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`요지`)
};

/**
* | output |
* | --- |
* | "Gist" |
*
* @param {Star_Meta_GistInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const star_meta_gist = /** @type {((inputs?: Star_Meta_GistInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Star_Meta_GistInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_star_meta_gist(inputs)
	return ko_star_meta_gist(inputs)
});