/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_TouchInputs */

const en_inner_sky_touch = /** @type {(inputs: Inner_Sky_TouchInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Drag to look around and pinch to fly`)
};

const ko_inner_sky_touch = /** @type {(inputs: Inner_Sky_TouchInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`드래그로 둘러보고 두 손가락으로 거리를 조절하세요`)
};

/**
* | output |
* | --- |
* | "Drag to look around and pinch to fly" |
*
* @param {Inner_Sky_TouchInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_touch = /** @type {((inputs?: Inner_Sky_TouchInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_TouchInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_touch(inputs)
	return ko_inner_sky_touch(inputs)
});