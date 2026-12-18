/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_PreviousInputs */

const en_inner_sky_previous = /** @type {(inputs: Inner_Sky_PreviousInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Previous star`)
};

const ko_inner_sky_previous = /** @type {(inputs: Inner_Sky_PreviousInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이전 별`)
};

/**
* | output |
* | --- |
* | "Previous star" |
*
* @param {Inner_Sky_PreviousInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_previous = /** @type {((inputs?: Inner_Sky_PreviousInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_PreviousInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_previous(inputs)
	return ko_inner_sky_previous(inputs)
});