/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_LeftInputs */

const en_inner_sky_left = /** @type {(inputs: Inner_Sky_LeftInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Left`)
};

const ko_inner_sky_left = /** @type {(inputs: Inner_Sky_LeftInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`왼쪽`)
};

/**
* | output |
* | --- |
* | "Left" |
*
* @param {Inner_Sky_LeftInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_left = /** @type {((inputs?: Inner_Sky_LeftInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_LeftInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_left(inputs)
	return ko_inner_sky_left(inputs)
});