/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_Spiral_NextInputs */

const en_inner_sky_spiral_next = /** @type {(inputs: Inner_Sky_Spiral_NextInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Next star on the spiral`)
};

const ko_inner_sky_spiral_next = /** @type {(inputs: Inner_Sky_Spiral_NextInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`나선을 따라 다음 별로`)
};

/**
* | output |
* | --- |
* | "Next star on the spiral" |
*
* @param {Inner_Sky_Spiral_NextInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_spiral_next = /** @type {((inputs?: Inner_Sky_Spiral_NextInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_Spiral_NextInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_spiral_next(inputs)
	return ko_inner_sky_spiral_next(inputs)
});