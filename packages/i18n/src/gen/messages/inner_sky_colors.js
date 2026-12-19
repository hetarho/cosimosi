/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_ColorsInputs */

const en_inner_sky_colors = /** @type {(inputs: Inner_Sky_ColorsInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Travel by star colour`)
};

const ko_inner_sky_colors = /** @type {(inputs: Inner_Sky_ColorsInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`별빛 색으로 이동`)
};

/**
* | output |
* | --- |
* | "Travel by star colour" |
*
* @param {Inner_Sky_ColorsInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_colors = /** @type {((inputs?: Inner_Sky_ColorsInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_ColorsInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_colors(inputs)
	return ko_inner_sky_colors(inputs)
});