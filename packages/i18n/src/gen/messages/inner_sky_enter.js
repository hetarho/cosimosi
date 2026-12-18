/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_EnterInputs */

const en_inner_sky_enter = /** @type {(inputs: Inner_Sky_EnterInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Enter the memory galaxy`)
};

const ko_inner_sky_enter = /** @type {(inputs: Inner_Sky_EnterInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`기억의 은하로 들어가기`)
};

/**
* | output |
* | --- |
* | "Enter the memory galaxy" |
*
* @param {Inner_Sky_EnterInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_enter = /** @type {((inputs?: Inner_Sky_EnterInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_EnterInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_enter(inputs)
	return ko_inner_sky_enter(inputs)
});