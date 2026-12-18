/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_ReadInputs */

const en_inner_sky_read = /** @type {(inputs: Inner_Sky_ReadInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`View gist`)
};

const ko_inner_sky_read = /** @type {(inputs: Inner_Sky_ReadInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`요지 보기`)
};

/**
* | output |
* | --- |
* | "View gist" |
*
* @param {Inner_Sky_ReadInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_read = /** @type {((inputs?: Inner_Sky_ReadInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_ReadInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_read(inputs)
	return ko_inner_sky_read(inputs)
});