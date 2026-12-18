/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_NextInputs */

const en_inner_sky_next = /** @type {(inputs: Inner_Sky_NextInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Next star`)
};

const ko_inner_sky_next = /** @type {(inputs: Inner_Sky_NextInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`다음 별`)
};

/**
* | output |
* | --- |
* | "Next star" |
*
* @param {Inner_Sky_NextInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_next = /** @type {((inputs?: Inner_Sky_NextInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_NextInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_next(inputs)
	return ko_inner_sky_next(inputs)
});