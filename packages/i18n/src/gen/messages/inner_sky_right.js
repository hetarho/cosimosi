/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_RightInputs */

const en_inner_sky_right = /** @type {(inputs: Inner_Sky_RightInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Right`)
};

const ko_inner_sky_right = /** @type {(inputs: Inner_Sky_RightInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`오른쪽`)
};

/**
* | output |
* | --- |
* | "Right" |
*
* @param {Inner_Sky_RightInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_right = /** @type {((inputs?: Inner_Sky_RightInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_RightInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_right(inputs)
	return ko_inner_sky_right(inputs)
});