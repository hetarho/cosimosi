/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_SpiralInputs */

const en_inner_sky_spiral = /** @type {(inputs: Inner_Sky_SpiralInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Spiral tour`)
};

const ko_inner_sky_spiral = /** @type {(inputs: Inner_Sky_SpiralInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`나선 여행`)
};

/**
* | output |
* | --- |
* | "Spiral tour" |
*
* @param {Inner_Sky_SpiralInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_spiral = /** @type {((inputs?: Inner_Sky_SpiralInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_SpiralInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_spiral(inputs)
	return ko_inner_sky_spiral(inputs)
});