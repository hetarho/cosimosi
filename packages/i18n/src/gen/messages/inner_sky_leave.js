/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_LeaveInputs */

const en_inner_sky_leave = /** @type {(inputs: Inner_Sky_LeaveInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Return to my universe`)
};

const ko_inner_sky_leave = /** @type {(inputs: Inner_Sky_LeaveInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`내 우주로 돌아가기`)
};

/**
* | output |
* | --- |
* | "Return to my universe" |
*
* @param {Inner_Sky_LeaveInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_leave = /** @type {((inputs?: Inner_Sky_LeaveInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_LeaveInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_leave(inputs)
	return ko_inner_sky_leave(inputs)
});