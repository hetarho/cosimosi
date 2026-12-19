/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_Spiral_PreviousInputs */

const en_inner_sky_spiral_previous = /** @type {(inputs: Inner_Sky_Spiral_PreviousInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Previous star on the spiral`)
};

const ko_inner_sky_spiral_previous = /** @type {(inputs: Inner_Sky_Spiral_PreviousInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`나선을 따라 이전 별로`)
};

/**
* | output |
* | --- |
* | "Previous star on the spiral" |
*
* @param {Inner_Sky_Spiral_PreviousInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_spiral_previous = /** @type {((inputs?: Inner_Sky_Spiral_PreviousInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_Spiral_PreviousInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_spiral_previous(inputs)
	return ko_inner_sky_spiral_previous(inputs)
});