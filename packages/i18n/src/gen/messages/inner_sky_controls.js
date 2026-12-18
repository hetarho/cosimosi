/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_ControlsInputs */

const en_inner_sky_controls = /** @type {(inputs: Inner_Sky_ControlsInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Drag to look · Scroll to fly · WASD to move · Q/E for height · Shift to boost`)
};

const ko_inner_sky_controls = /** @type {(inputs: Inner_Sky_ControlsInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`드래그로 둘러보기 · 휠로 앞뒤 이동 · WASD 이동 · Q/E 높이 · Shift 가속`)
};

/**
* | output |
* | --- |
* | "Drag to look · Scroll to fly · WASD to move · Q/E for height · Shift to boost" |
*
* @param {Inner_Sky_ControlsInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_controls = /** @type {((inputs?: Inner_Sky_ControlsInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_ControlsInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_controls(inputs)
	return ko_inner_sky_controls(inputs)
});